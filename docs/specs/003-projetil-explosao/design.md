# Design: Projétil e explosão

**Spec:** 003-projetil-explosao
**Status:** Aprovado
**Requisitos:** ./requirements.md
**ADRs relacionados:** ADR-003 (matemática determinística), ADR-004 (passos fixos com intenções),
ADR-005 (passo único do mundo com terreno mutável, aceito nesta spec)

## Visão geral

A spec junta personagens, projétil e explosões num **passo único do mundo**:
`stepSimulation(estado, intenções, mundo) → { estado, eventos }`, chamado uma vez por passo de
1/60 s (ADR-005).

**Estado:**
- **Lutadores:** cada um é um `CharacterState` da spec 002 mais o estado da arma: ângulo da mira,
  carga do tiro e uma trava que espera soltar o botão. O `CharacterState` não muda; por isso os
  hashes congelados da spec 002 continuam valendo.
- **Projétil:** no máximo um em voo. É um ponto com posição, velocidade, dono e vento do disparo.
- O terreno continua no `World` e é alterado no lugar pelas explosões, como na spec 001.

**Ângulos sem trigonometria inexata:** a mira é um **inteiro** em quartos de grau. A direção do tiro
vem de `sinDeg` e `cosDeg` próprios do `shared/`, calculados só com `+ - * /` (ADR-003).

**Explosão:** abre a cratera com o `carveCircle` da spec 001. Dano e empurrão caem linearmente com a
distância até o ponto do corpo mais próximo do centro. O empurrão sempre tem uma componente mínima
para cima, e o personagem cai no estado "no ar" da spec 002, que já aplica dano de queda, água e
bordas.

**Cliente:** converte setas e Espaço em intenções e desenha lutadores, mira, carga, projétil e
explosões. Também ganha teclas para criar alvos e sortear o vento.

## Arquitetura

```
shared/src/
├── math/
│   ├── trig.ts              # sinDeg, cosDeg determinísticos (ADR-003)
│   └── trig.test.ts
├── combat/
│   ├── constants.ts         # mira, carga, vento, gravidade do projétil, empurrão mínimo (RNF)
│   ├── weapons.ts           # WeaponParams, BAZOOKA, WEAPONS (R9)
│   ├── aim.ts               # aimDirection: mira + facing → vetor unitário
│   ├── fighter.ts           # Fighter, createFighter, stepFighterWeapon (mira, carga, disparo)
│   ├── projectile.ts        # ProjectileState, spawnProjectile, stepProjectile (voo e impacto)
│   ├── explosion.ts         # explosionEffect, explode (cratera, dano, empurrão)
│   └── *.test.ts
├── simulation/
│   ├── simulation.ts        # SimulationState, PlayerIntent, stepSimulation, simulationHash
│   ├── reference.ts         # cenário de referência do tiro (R10.3)
│   ├── simulation.test.ts
│   ├── reference.test.ts    # hashes congelados
│   └── simulation.bench.ts  # 8 lutadores + projétil; passo com explosão (RNF)
└── character/character.ts   # DeathCause ganha 'explosion'
client/src/
├── character/keyboardIntent.ts  # + setas ↑↓ (aim) e Espaço (fire)
├── combat/
│   ├── AimView.ts           # mira do lutador controlado
│   ├── PowerBarView.ts      # barra de força durante a carga
│   ├── ProjectileView.ts    # projétil em voo
│   └── ExplosionView.ts     # clarão da explosão (só apresentação)
└── scenes/TerrainTestScene.ts   # SimulationState no lugar do personagem único; teclas T e W
docs/decisoes/ADR-005-passo-do-mundo.md
```

- **`shared/`:** toda a regra do tiro. Não conhece teclado nem tempo real.
- **`client/`:**
  - converte teclas em `PlayerIntent`;
  - roda `stepSimulation` no `FixedStepLoop` da spec 002;
  - redesenha o terreno a partir dos eventos de explosão;
  - sorteia o vento da cena de teste com aleatoriedade do navegador (R11.4).
- **`server/`, na spec 005:** recebe `PlayerIntent` pela rede e chama a mesma `stepSimulation`.

## Módulos e interfaces

### `shared/src/math/trig.ts` (ADR-003)

```ts
/** Seno de um ângulo em graus, só com + - * / (resultado idêntico em qualquer motor). */
export function sinDeg(degrees: number): number;
export function cosDeg(degrees: number): number;
```

**Cálculo:**
1. **Redução de faixa:** leva o ângulo para `[0°, 360°)` com `%`.
2. **Simetria:** reduz para `[0°, 45°]`, trocando seno e cosseno e o sinal conforme o octante.
3. **Polinômio:** converte para radianos (`× PI / 180`, com `PI` como literal) e aplica a série de
   Taylor até o termo de grau 15, avaliada pelo método de Horner.

No intervalo `[0, π/4]`, o erro fica abaixo de 1e-15. Os valores exatos (`sin 0 = 0`, `sin 90 = 1`,
`cos 90 = 0`, `sin 30 = 0,5`) são forçados pela simetria e conferidos nos testes.

O `trig.test.ts` compara com `Math.sin` e `Math.cos` em todos os quartos de grau. Para isso, ganha
uma exceção declarada em `sharedDeterminismExceptions` (`no-restricted-properties`, com o motivo: só
mede a precisão, não decide resultado). Ele também congela o hash da tabela de saída, para detectar
mudança de comportamento.

### `shared/src/combat/constants.ts` (RNF: números centralizados)

| Constante | Valor | Equivalente | Por quê |
|---|---|---|---|
| `AIM_UNITS_PER_DEGREE` | 4 | 0,25° por unidade | Mira inteira (exata na rede e no hash), com resolução fina |
| `AIM_MIN` / `AIM_MAX` | −360 / 360 | −90° / +90° | De reto para baixo a reto para cima (R1.1) |
| `AIM_SPEED` | 4 unidades/passo | 60°/s | Meia volta em 3 s, como no Worms |
| `DEFAULT_AIM` | 0 | horizontal | — |
| `CHARGE_STEPS` | 90 passos | 1,5 s | Carga cheia rápida o bastante para não travar o turno (R2.1) |
| `PROJECTILE_GRAVITY` | 0,2 px/passo² | igual aos personagens | Um só "peso" no mundo |
| `WIND_MAX` | 100 | — | O vento é um inteiro em `[−100, 100]` (R4.2) |
| `WIND_MAX_ACCEL` | 0,04 px/passo² | 20% da gravidade | Com vento máximo, um tiro de 45° em força máxima desvia ~320 px |
| `KNOCKBACK_MIN_UP` | 0,3 | — | Fração mínima para cima na direção do empurrão |

### `shared/src/combat/weapons.ts` (R9)

```ts
export type WeaponId = 'bazooka';

/** Parâmetros de uma arma de projétil. A spec 006 acrescenta armas aqui. (R9.1) */
export interface WeaponParams {
  readonly explosionRadius: number;   // px
  readonly maxDamage: number;         // no centro
  readonly maxKnockback: number;      // px/passo, no centro
  readonly maxSpeed: number;          // px/passo, com força máxima
  readonly windSensitivity: number;   // 0 = ignora o vento, 1 = vento cheio
}

export const BAZOOKA: WeaponParams = {
  explosionRadius: 40,  // o mesmo raio do clique da spec 001
  maxDamage: 50,        // como a bazuca do Worms
  maxKnockback: 8,      // no centro, joga ~160 px para cima
  maxSpeed: 18,         // alcance ~1600 px a 45°, sem vento (mapa tem 2560)
  windSensitivity: 1,
};

export const WEAPONS: Readonly<Record<WeaponId, WeaponParams>> = { bazooka: BAZOOKA };
```

Todos os passos (disparo, voo, dano e empurrão) leem a arma de `WEAPONS[projectile.weapon]`. Nada da
arma fica espalhado na simulação (R9.2). Nesta spec, todo disparo usa a bazuca.

### `shared/src/combat/aim.ts`

```ts
/** Vetor unitário da mira: aim em unidades, relativo ao facing; y negativo = para cima. (R1.3) */
export function aimDirection(aim: number, facing: Facing): { x: number; y: number };
// x = cosDeg(aim / AIM_UNITS_PER_DEGREE) * facing; y = -sinDeg(aim / AIM_UNITS_PER_DEGREE)
```

Como a mira é relativa ao `facing`, virar o personagem espelha o tiro sem mudar `aim` (R1.3). O
cliente usa a mesma função para desenhar a mira.

### `shared/src/combat/fighter.ts`

```ts
/** Lutador: o personagem da spec 002 mais o estado da arma. Dado simples, JSON. (R1.1, R3.3) */
export interface Fighter {
  readonly character: CharacterState;
  readonly aim: number;          // inteiro em [AIM_MIN, AIM_MAX]
  readonly charge: number;       // 0 = sem carga; 1..CHARGE_STEPS = passos carregados
  readonly fireLocked: boolean;  // true = esperando soltar o botão antes de carregar de novo
}

export function createFighter(character: CharacterState, aim?: number): Fighter;

/** Intenção da arma num passo. O botão de tiro é um estado (segurado ou não), não um evento. */
export interface WeaponIntent {
  readonly aim: -1 | 0 | 1;
  readonly fire: boolean;
}

/**
 * Mira e carga de um passo. Devolve o lutador atualizado e, se disparou, a força em (0, 1].
 * `canFire` é false quando já há projétil em voo.
 */
export function stepFighterWeapon(
  fighter: Fighter,
  intent: WeaponIntent,
  canFire: boolean,
): { fighter: Fighter; shotPower: number | null };
```

**Regras de `stepFighterWeapon`:**
1. **Morto ou no ar (R1.4, R2.5):**
   - a mira não muda;
   - se estava carregando, a carga é cancelada (`charge = 0`);
   - `fireLocked = intent.fire`, para não disparar ao soltar um botão segurado durante a queda.
2. **Mira (R1.2):** `aim = clamp(aim + intent.aim × AIM_SPEED, AIM_MIN, AIM_MAX)`. Também vale
   durante a carga.
3. **Trava:** se `fireLocked` e `!intent.fire`, a trava se solta. Enquanto estiver travado, não há
   carga.
4. **Carga (R2.1):** com `intent.fire`, sem trava e com `canFire`, `charge += 1`. Sem `canFire`, não
   começa a carregar (R3.2).
5. **Disparo:**
   - ao soltar o botão (`!intent.fire` e `charge > 0`), dispara com força `charge / CHARGE_STEPS`
     (R2.2);
   - ao chegar em `CHARGE_STEPS`, dispara sozinho com força 1 e liga `fireLocked` (R2.3);
   - nos dois casos, `charge` volta a 0;
   - se `canFire` ficou falso durante a carga, o disparo é descartado (R3.2).

**Força como contagem de passos:** a força é a contagem inteira de passos. Assim, ela é exata e o
cliente envia só o estado do botão, nunca um número calculado. Isso fecha a porta para um cliente
alterado mandar força ou ângulo impossíveis (ADR-001).

### `shared/src/combat/projectile.ts`

```ts
export interface ProjectileState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;              // px/passo
  readonly vy: number;              // px/passo; positivo = para baixo
  readonly weapon: WeaponId;
  readonly wind: number;            // vento no disparo, constante no voo (R4.2)
  readonly owner: number;           // índice do lutador que atirou
  readonly leftOwner: boolean;      // já saiu do corpo do atirador (R5.3)
}

/** Cria o projétil no centro do corpo do atirador, na direção da mira. (R3.1) */
export function spawnProjectile(
  shooter: Fighter, owner: number, power: number, weapon: WeaponId, wind: number,
): ProjectileState;

export type ProjectileOutcome =
  | { readonly kind: 'flying'; readonly projectile: ProjectileState }
  | { readonly kind: 'impact'; readonly x: number; readonly y: number }       // explode aqui
  | { readonly kind: 'lost'; readonly reason: 'water' | 'out-of-map' };      // some sem explodir

export function stepProjectile(
  projectile: ProjectileState,
  characters: readonly CharacterState[],
  world: World,
): ProjectileOutcome;
```

- **Disparo:** o projétil nasce no centro do corpo do atirador, `(x, y − 10)`, com velocidade
  `aimDirection × power × maxSpeed` (R3.1). Como nasce dentro do atirador, `leftOwner` começa
  `false` e o atirador é ignorado até o ponto sair do corpo dele (R5.3). Mirar reto para o chão
  explode aos pés do atirador, como no Worms.
- **Voo:** primeiro aplica as acelerações, `vx += wind / WIND_MAX × WIND_MAX_ACCEL ×
  windSensitivity` e `vy += PROJECTILE_GRAVITY` (R4.1, R4.3). Depois anda em
  `N = ceil(max(|vx|, |vy|))` subpassos iguais, de no máximo 1 px, como a física no ar da spec 002
  (R4.4). Não há velocidade máxima: os subpassos acompanham a velocidade.
- **Checagens em cada subpasso, nesta ordem:**
  1. **Lateral:** `x < 0` ou `x ≥ largura` → `lost: out-of-map` (R4.6);
  2. **Água:** `y ≥ waterY` → `lost: water` (R4.6);
  3. **Terreno:** `isSolid(terrain, x, y)` → `impact` (R5.1);
  4. **Personagens:** o pixel `(floor(x), floor(y))` dentro da caixa de algum personagem vivo →
     `impact` (R5.2). O atirador conta só depois de `leftOwner`, que vira `true` no primeiro
     subpasso fora do corpo dele.

  Acima do topo do mapa não há checagem: `isSolid` já é vazio fora do mapa (R4.5).

### `shared/src/combat/explosion.ts`

```ts
/** Efeito de uma explosão num personagem: dano inteiro e empurrão (px/passo). Zero fora do raio. */
export function explosionEffect(
  character: CharacterState, cx: number, cy: number, weapon: WeaponParams,
): { damage: number; kickX: number; kickY: number };

/**
 * Explosão completa: abre a cratera no terreno (no lugar) e devolve os personagens atualizados,
 * na mesma ordem. (R6, R7, R8)
 */
export function explode(
  characters: readonly CharacterState[], world: World, cx: number, cy: number, weapon: WeaponParams,
): { characters: CharacterState[]; rect: Rect | null };
```

**Distância e intensidade:**
- **Distância (R7.2):** do centro `(cx, cy)` até o ponto mais próximo da caixa do personagem
  (`clamp` de `cx` e `cy` nos limites da caixa), com `Math.sqrt`. Um acerto no pé conta como acerto
  em cheio; um centro dentro do corpo dá distância 0.
- **Intensidade:** `f = 1 − d / raio` para `d < raio`, senão 0.

**Dano (R7):** `round(maxDamage × f)`, com `health = max(0, health − dano)`. Na vida 0, o personagem
morre com a causa `explosion`, nova no `DeathCause` (R7.3, R7.4). Os personagens são processados na
ordem do array (R7.5). Os mortos são ignorados.

**Empurrão (R8):**
- **Direção:** do centro da explosão até o centro do corpo, `(x, y − 10)`, normalizada com
  `Math.sqrt`.
- **Componente para cima:** se a componente vertical da direção for maior que `−KNOCKBACK_MIN_UP`,
  ela passa a valer `−KNOCKBACK_MIN_UP` e a direção é normalizada de novo. Assim:
  - quem é atingido de cima não é jogado contra o chão, o que daria um dano de queda imediato e
    estranho;
  - com os centros coincidindo, a direção vira reto para cima (R8.5).
- **Intensidade:** `maxKnockback × f`.
- **Aplicação:** soma `(kickX, kickY)` a `vx` e `vy`, marca `grounded = false` e não zera mais nada
  (R8.1, R8.2). O pouso, a água e as bordas são tratados pelo `stepCharacter` da spec 002 a partir do
  passo seguinte (R8.3, R8.4).
- Um personagem que morre pelo dano não é empurrado: o corpo fica onde estava.

**Cratera (R6):** `carveCircle(world.terrain, cx, cy, raio)`. Quem perde o chão cai no passo seguinte
pela regra da spec 002 (R6.2). O `rect` devolvido vai no evento, para o cliente redesenhar só a área
alterada.

A explosão do clique na cena de teste chama o mesmo `explode` com a `BAZOOKA` (R11.7).

### `shared/src/simulation/simulation.ts` (ADR-005)

```ts
export interface SimulationState {
  readonly tick: number;
  readonly wind: number;                        // inteiro em [−WIND_MAX, WIND_MAX]
  readonly fighters: readonly Fighter[];        // a ordem é a ordem de processamento (R7.5)
  readonly projectile: ProjectileState | null;  // no máximo um em voo (R3.2)
}

/** Intenção de um jogador num passo: movimento (spec 002) + arma. */
export type PlayerIntent = CharacterIntent & WeaponIntent;
export const IDLE_INTENT: PlayerIntent;

/** O que aconteceu no passo, só para apresentação (desenho, som). Não faz parte do estado. */
export type SimulationEvent =
  | { readonly type: 'fired'; readonly fighter: number }
  | { readonly type: 'explosion'; readonly x: number; readonly y: number;
      readonly radius: number; readonly rect: Rect | null }
  | { readonly type: 'projectile-lost'; readonly reason: 'water' | 'out-of-map' };

export function createSimulation(fighters: readonly Fighter[], wind?: number): SimulationState;

/**
 * Um passo fixo do mundo. intents[i] é a intenção do lutador i (ausente = IDLE_INTENT).
 * Devolve um novo estado; o terreno do world é alterado no lugar pelas explosões.
 */
export function stepSimulation(
  state: SimulationState,
  intents: readonly (PlayerIntent | undefined)[],
  world: World,
): { state: SimulationState; events: SimulationEvent[] };

/** FNV-1a sobre tick, vento, lutadores e projétil, em ordem fixa. Não inclui o terreno. (R10) */
export function simulationHash(state: SimulationState): string;
```

**Ordem de um passo (R10.2):**
1. **Lutadores, em ordem de índice:** para cada um, roda `stepFighterWeapon`. `canFire` vale
   `projectile === null` e nenhum disparo anterior neste passo.
   - **Se disparou:** cria o projétil com o vento atual e o evento `fired`. O projétil começa a voar
     no passo seguinte, como o pulo.
   - **Movimento:** depois, roda `stepCharacter`. Enquanto `charge > 0`, andar, pular e virar são
     ignorados: o lutador recebe `NO_INTENT` (R2.4).
2. **Projétil**, se já existia no início do passo: `stepProjectile`.
   - `lost` → remove o projétil e cria o evento `projectile-lost`;
   - `impact` → remove o projétil e roda `explode` na hora, com o evento `explosion`.
3. `tick + 1`.

Um personagem empurrado só se move no passo seguinte. O hash não inclui o terreno porque o
`terrainHash` custa milissegundos. Os testes e a cena comparam os dois hashes separados.

### `shared/src/simulation/reference.ts` (R10.3)

```ts
/** Mapa REFERENCE_SEED, atirador em x = 1000, dois alvos, vento fixo; roteiro de ~600 passos. */
export function runShotReference(
  onStep?: (state: SimulationState, events: readonly SimulationEvent[]) => void,
): { final: SimulationState; terrain: Terrain; checkpoints: SimulationState[] };
```

**O roteiro:**
- mira para cima e carrega pela metade: o tiro acerta perto de um alvo, com dano e empurrão;
- vira, mira para baixo e carrega até disparar sozinho: o tiro atinge o próprio atirador (dano
  próprio);
- um terceiro tiro sai pela lateral ou cai na água, sem explosão.

Os hashes do estado final, dos checkpoints e do terreno ficam congelados.

### Cliente

```ts
// client/src/character/keyboardIntent.ts
/** + ↑/↓ seguradas → aim; Espaço segurado → fire (o shared detecta a soltura). */
export function createKeyboardIntent(scene: Phaser.Scene): { next(): PlayerIntent };

// client/src/combat/AimView.ts — mira a 40 px do centro do corpo, via aimDirection (do shared)
export class AimView { update(fighter: Fighter | null): void; }

// client/src/combat/PowerBarView.ts — barra acima do lutador, proporcional a charge / CHARGE_STEPS
export class PowerBarView { update(fighter: Fighter | null): void; }

// client/src/combat/ProjectileView.ts — círculo de 3 px na posição do projétil
export class ProjectileView { update(projectile: ProjectileState | null): void; }

// client/src/combat/ExplosionView.ts — clarão de raio = explosionRadius, some em ~0,3 s (tempo real)
export class ExplosionView { play(x: number, y: number, radius: number): void; }
```

**Na `TerrainTestScene`:**
- O personagem único da spec 002 vira um `SimulationState`. O lutador controlado tem o índice
  guardado na cena.
- **Teclas:**
  - **C (R11.1–R11.2):** cria ou reposiciona o lutador controlado;
  - **T (R11.3):** cria um alvo sem controle sob o cursor, até 8 lutadores;
  - **W (R11.4):** sorteia o vento com `Math.random` do cliente. Ele vale para os próximos
    disparos; o projétil em voo mantém o vento que tinha;
  - **F:** centraliza a câmera no lutador controlado;
  - **N, I, V:** trocam o mapa e removem os lutadores e o projétil.
- **Passos:** em cada passo do `FixedStepLoop`, os intents são `[controlado: teclado, demais:
  IDLE_INTENT]`. Os eventos `explosion` disparam o `TerrainView.redrawRect(rect)` e o
  `ExplosionView`.
- **Clique (R11.7):** `explode(...)` com a `BAZOOKA` no ponto sob o cursor.
- **HUD (R11.6):**
  - vento (`vento ← 37` ou `vento → 80`);
  - mira em graus;
  - uma linha por lutador (vida e estado);
  - o `simulationHash`;
  - o hash do terreno, recalculado só depois de explosões;
  - V mostra também o hash da referência do tiro.

## Fluxo de dados

```mermaid
sequenceDiagram
  participant K as Teclado (client)
  participant L as FixedStepLoop (client)
  participant S as stepSimulation (shared)
  participant F as fighter / character (shared)
  participant P as projectile / explosion (shared)
  participant V as Views (client)
  K->>L: update(delta) a cada quadro
  loop para cada passo fixo acumulado
    L->>K: keyboard.next() → PlayerIntent
    L->>S: stepSimulation(estado, intents, world)
    S->>F: stepFighterWeapon → disparo? ; stepCharacter
    S->>P: stepProjectile → voando / impacto / perdido
    P->>P: impacto → explode: carveCircle + dano + empurrão
    S-->>L: { novo estado, eventos }
  end
  L->>V: desenha lutadores, mira, carga, projétil; eventos → redrawRect + clarão; HUD
```

Na spec 005, o servidor ocupa o lugar do `FixedStepLoop`, e as intenções chegam pela rede. Os eventos
podem ser recriados no cliente rodando o mesmo passo.

## Decisões e alternativas

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| Passo único do mundo, com ordem fixa e terreno mutável (ADR-005) | Cada entidade com seu passo, orquestrado pelo cliente; copiar o terreno a cada passo | A ordem entre lutadores, projétil e explosão faz parte da regra e precisa ser a mesma no servidor. Copiar 3,7 MB por passo é inviável |
| `Fighter` = `CharacterState` + estado da arma | Acrescentar mira e carga ao `CharacterState` | Mantém o movimento da 002 intacto, com os mesmos hashes congelados, e separa movimento de combate |
| Mira inteira em quartos de grau | Ângulo em ponto flutuante; vetor de direção no estado | Exata no hash e na rede; o servidor pode validar a faixa; resolução fina o bastante (0,25° ≈ 7 px a 1600 px) |
| `sinDeg`/`cosDeg` por série de Taylor com redução por octantes | Tabela de literais gerada por script; `Math.sin` | Determinístico (ADR-003), sem arquivo gerado, e reutilizável na 006 (laser, raio trator) |
| Botão de tiro como estado (segurado), a soltura detectada no `shared` | Evento "disparar com força X" vindo do cliente | O cliente não envia números de resultado (ADR-001); a força é contada em passos pelo próprio simulador |
| Projétil como ponto, em subpassos de ≤ 1 px | Círculo com raio; varredura contínua | Mesma colisão por pixel do personagem; simples e sem atravessar nada (R4.4) |
| Projétil nasce no centro do atirador e ignora o dono até sair | Nascer fora do corpo, a uma distância fixa | Funciona em qualquer ângulo, até rente ao chão, sem nascer dentro do terreno |
| Dano e empurrão pelo ponto mais próximo do corpo | Pelo centro do corpo | Acerto no pé conta como em cheio, como o jogador espera; responde à pergunta em aberto |
| Empurrão com componente mínima para cima | Direção pura do centro da explosão | Evita jogar o personagem contra o chão (dano de queda imediato) e resolve o caso dos centros coincidentes (R8.5) |
| Vento inteiro, guardado no projétil no disparo | Vento global lido durante o voo | Exato; trocar o vento na cena (ou no turno) não altera um tiro já em voo (R4.2) |
| Eventos separados do estado | Guardar "última explosão" no estado | O estado fica só com o que muda o jogo; os eventos servem à apresentação e podem ser recriados |
| `simulationHash` sem o terreno | Um hash único com o terreno | O `terrainHash` custa ms; a cena e os testes comparam os dois separados |

## Estratégia de testes

**Unidade (Vitest), com terrenos pequenos do `asciiTerrain`:**
- `trig.test.ts`:
  - erro menor que 1e-15 contra `Math.sin`/`Math.cos` em todos os quartos de grau de −360° a 360°;
  - valores exatos em 0°, 30°, 90°, 180° e 270°;
  - simetrias;
  - hash congelado da tabela de saída.
- `aim.test.ts`:
  - vetor unitário para várias miras;
  - espelhamento com o `facing` (R1.3);
  - horizontal em 0 e vertical nos limites.
- `fighter.test.ts`:
  - mira sobe e desce e para nos limites (R1.2);
  - ignorada no ar e morto (R1.4);
  - anda e mira no mesmo passo (R1.5, com a simulação);
  - a carga cresce 1 por passo (R2.1);
  - soltar dispara com `k / 90` (R2.2);
  - dispara sozinho em 90 e trava até soltar (R2.3);
  - cair ou morrer cancela a carga (R2.5);
  - `canFire = false` impede a carga e descarta o disparo (R3.2).
- `projectile.test.ts`:
  - nasce no centro com a velocidade esperada (R3.1);
  - trajetória sem vento igual à conta da gravidade;
  - o vento desloca o voo na proporção da sensibilidade e não afeta personagens (R4.1–R4.3);
  - não atravessa uma parede de 1 px nem um personagem na velocidade máxima (R4.4);
  - acima do topo, continua (R4.5);
  - lateral e água → `lost` (R4.6);
  - impacto no terreno e no personagem, inclusive do mesmo time (R5.1, R5.2);
  - o dono é ignorado até sair do corpo (R5.3);
  - JSON ida e volta (R3.3).
- `explosion.test.ts`:
  - cratera igual ao `carveCircle` (R6.1);
  - dano máximo com centro no corpo, metade a meio raio e zero na borda (R7.2);
  - arredondamento e vida nunca negativa (R7.3);
  - morte com causa `explosion` (R7.4);
  - ordem fixa com vários personagens (R7.5);
  - empurrão para longe e proporcional (R8.1);
  - personagem no ar depois do empurrão (R8.2);
  - centros coincidentes → para cima (R8.5);
  - componente mínima para cima;
  - morto pelo dano não é empurrado.
- `simulation.test.ts`:
  - ordem do passo;
  - um projétil por vez (R3.2);
  - carga ignora andar e pular (R2.4);
  - explosão sob um personagem o faz cair no passo seguinte (R6.2);
  - personagem arremessado pousa com dano de queda (R8.3);
  - personagem arremessado na água ou para fora do mapa morre (R8.4);
  - dano próprio (R7.1);
  - `stepSimulation` não altera o estado recebido.
- `reference.test.ts` (R10.1, R10.3):
  - hashes congelados do estado final, dos checkpoints e do terreno;
  - rodar duas vezes dá o mesmo resultado;
  - o roteiro passou por acerto em alvo, dano próprio e projétil perdido.
- `simulation.bench.ts`, com `npm run bench`:
  - 8 lutadores e um projétil em voo: menos de 1 ms por passo;
  - passo com explosão (cratera, dano e empurrão): menos de 2 ms.

**Manual (cena de teste e CDP no Chromium):**
- **Tiro:**
  - ↑ e ↓ mexem a mira;
  - segurar Espaço enche a barra, e soltar dispara;
  - com a barra cheia, dispara sozinho;
  - W muda o vento, e o tiro desvia.
- **Alvos:**
  - T cria alvos;
  - acertar perto tira vida e arremessa;
  - arremessar na água ou para fora do mapa mata;
  - mirar para baixo machuca o próprio atirador.
- **Determinismo:** V mostra os hashes da referência do tiro iguais aos congelados, no Chrome e no
  Firefox (R10.1).
- **Desempenho:** 60 FPS durante o voo e a explosão, na máquina do usuário.

## Notas da implementação

Detalhes decididos durante a implementação, que não mudam as interfaces acima:

- **Balanceamento:** nenhum valor de `combat/constants.ts` nem da `BAZOOKA` mudou na cena de teste.
- **Trigonometria:** os ângulos notáveis (0°, 30°, 45°, 60° e os múltiplos de 90°) saem de uma
  tabela de valores exatos, e não da simetria. Só com o polinômio, `sin 30°` dava
  0,49999999999999994 e `sin 45°` diferia de `cos 45°` por 1 ulp, o que deixaria a mira a 45°
  assimétrica. As saídas de `sinDeg`, `cosDeg` e `aimDirection` nunca são `−0`. O hash da tabela
  de saída é `81be7b98`.
- **Lutador:**
  - pousar com o botão de tiro segurado desde o ar não começa a carga; é preciso soltar e apertar
    de novo;
  - se `canFire` cai no meio da carga, o disparo é descartado, e o botão trava até ser solto.
- **Projétil:** o índice do dono pode não existir (projéteis criados à mão nos testes e no
  benchmark); nesse caso `leftOwner` liga no primeiro subpasso.
- **Explosão:** o efeito traz um campo `hit`, que separa "dentro do raio com dano arredondado
  para 0", em que o empurrão ainda vale, de "fora do raio". O ponto mais próximo usa a caixa
  contínua `[x − 6, x + 6) × [y − 20, y)` dos pixels que colidem.
- **Hash da simulação:** cada lutador entra pelo valor numérico do `characterHash`, seguido de
  mira, carga e trava.
- **Referência do tiro:** atirador em x = 1000 e alvos em 1180 e 1260, vento −35, 1000 passos e
  três tiros: um terço da carga a 30° acerta o alvo de 1260; reto para baixo com carga cheia dá dano
  próprio e queda na cratera; 70° à esquerda com carga cheia sai do mapa. Hashes: estado
  `456498b7`, terreno `9e386413`.
- **Desempenho:** as funções e constantes chamadas a cada passo foram copiadas para variáveis
  locais em `simulation.ts`, `projectile.ts` e `fighter.ts`, como no movimento da spec 002. No
  benchmark, o passo com 8 lutadores e projétil em voo leva ≈ 0,005 ms, e o passo com explosão,
  ≈ 0,024 ms. O Vitest ainda avisa sobre getters de exportação, um custo extra que só aumenta o
  tempo medido.
- **Cliente:**
  - a cena guarda o índice do lutador controlado e limita a cena a 8 lutadores, com aviso no HUD;
  - mira, barra, projétil e clarão ficam numa camada própria, acima dos lutadores;
  - o clique chama `explode` e atualiza os personagens do `SimulationState` direto, o que só é
    aceitável na cena de teste; numa partida, explosões vêm só do `stepSimulation`;
  - trocar de mapa mantém o vento.

## Rastreabilidade

| Requisito | Onde é atendido |
|---|---|
| R1.1 | `Fighter.aim` (inteiro, `AIM_MIN`..`AIM_MAX`) |
| R1.2 | `stepFighterWeapon`: `AIM_SPEED` e `clamp` |
| R1.3 | `aimDirection` relativo ao `facing` |
| R1.4 | `stepFighterWeapon`: morto ou no ar não muda a mira |
| R1.5 | `PlayerIntent` = movimento + arma, no mesmo passo |
| R2.1–R2.3 | `stepFighterWeapon`: `charge`, soltura, `CHARGE_STEPS`, `fireLocked` |
| R2.4 | `stepSimulation`: `NO_INTENT` para o movimento enquanto `charge > 0` |
| R2.5 | `stepFighterWeapon`: no ar ou morto cancela a carga |
| R3.1 | `spawnProjectile`: centro do corpo, `aimDirection × power × maxSpeed` |
| R3.2 | `canFire` (projétil em voo ou disparo no mesmo passo) |
| R3.3 | `ProjectileState` como dado simples |
| R4.1, R4.3 | `stepProjectile`: gravidade + vento × sensibilidade; personagens não leem o vento |
| R4.2 | `SimulationState.wind` inteiro; `ProjectileState.wind` fixo no disparo |
| R4.4 | subpassos de ≤ 1 px com checagem de terreno e personagens |
| R4.5, R4.6 | sem checagem acima do topo; `lost` na lateral e na água |
| R5.1–R5.3 | `stepProjectile`: `isSolid`, caixas dos personagens, `leftOwner` |
| R6.1, R6.2 | `explode`: `carveCircle`; queda pela checagem de apoio da 002 |
| R7.1–R7.5 | `explosionEffect` + `explode`: ponto mais próximo, queda linear, `round`, `max(0, …)`, causa `explosion`, ordem do array |
| R8.1–R8.5 | `explosionEffect`: direção, `KNOCKBACK_MIN_UP`, `grounded = false`; pouso, água e bordas pelo `stepCharacter` |
| R9.1, R9.2 | `WeaponParams`, `BAZOOKA`, `WEAPONS[projectile.weapon]` |
| R10.1, R10.2 | `stepSimulation` com ordem fixa; só aritmética exata + `sinDeg`/`cosDeg` (ADR-003, ADR-005) |
| R10.3 | `simulation/reference.ts` + `reference.test.ts` |
| R11.1, R11.2 | `keyboardIntent` (↑↓, Espaço) + `FixedStepLoop` |
| R11.3, R11.4 | teclas T e W na `TerrainTestScene` |
| R11.5 | `AimView`, `PowerBarView`, `ProjectileView`, `ExplosionView` |
| R11.6 | HUD: vento, mira, lutadores, `simulationHash`, hash do terreno |
| R11.7 | clique chama `explode` com a `BAZOOKA`; teclas das specs 001 e 002 mantidas |
| RNF lógica no shared, cliente não decide | tudo em `shared/`; o cliente só envia `PlayerIntent` e desenha |
| RNF < 1 ms / < 2 ms | subpassos limitados; `simulation.bench.ts` |
| RNF 60 FPS | poucos objetos de desenho; redesenho só do `rect` da explosão; verificação manual |
| RNF números centralizados | `combat/constants.ts`, `combat/weapons.ts` |
