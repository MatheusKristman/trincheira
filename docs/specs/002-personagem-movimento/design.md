# Design: Personagem e movimento

**Spec:** 002-personagem-movimento
**Status:** Aprovado
**Requisitos:** ./requirements.md
**ADRs relacionados:** ADR-002 (shared como fonte), ADR-003 (matemática determinística), ADR-004 (simulação em passos fixos com intenções, aceito nesta spec)

## Visão geral

O personagem é um dado simples em `shared/`. A simulação é uma função pura,
`stepCharacter(state, intent, world) → novoEstado`, chamada uma vez por passo fixo de 1/60 s.

**Unidades e colisão:**
- Velocidades em **px por passo** e gravidade em **px por passo²**, sem multiplicar por `dt`. Ver
  ADR-004.
- O corpo é uma caixa de 12x20 px. A colisão é feita pixel a pixel contra o terreno da spec 001, com
  o movimento quebrado em **subpassos de no máximo 1 px por eixo**. Assim, nenhuma velocidade
  atravessa o terreno.

**Movimento:**
- **No chão:** anda subindo degraus de até 5 px e descendo rampas.
- **No ar:** só física (gravidade e colisão), sem controle.

**Água e fora do mapa:** a água é uma linha horizontal (`waterY`) e mata no primeiro subpasso em que
o corpo a toca. Sair inteiramente pela esquerda ou pela direita também mata.

**Cliente:** converte teclas em intenções, roda os passos com um acumulador de tempo e desenha o
personagem e a água na cena de teste.

## Arquitetura

```
shared/src/
├── character/
│   ├── constants.ts        # todos os números de balanceamento do movimento (RNF)
│   ├── character.ts        # tipos, createCharacter, placeCharacter, characterHash
│   ├── collision.ts        # boxCollides, isSupported (caixa x terreno)
│   ├── step.ts             # stepCharacter: intenções, andar, pular, física, morte
│   ├── reference.ts        # cenário de referência (mapa + roteiro de intenções)
│   ├── character.test.ts
│   ├── collision.test.ts
│   ├── step.test.ts        # andar, pular, gravidade, dano, água, bordas (terrenos desenhados)
│   ├── reference.test.ts   # hashes congelados (R9.3)
│   └── step.bench.ts       # 8 personagens (RNF < 1 ms por passo)
├── world.ts                # World { terrain, waterLevel }, waterY, DEFAULT_WATER_LEVEL
├── testing/asciiTerrain.ts # helper de teste: terreno a partir de desenho em texto
└── terrain/generate.ts     # DEFAULT_MIN_THICKNESS exportado (garantia da R7.4)
client/src/
├── sim/FixedStepLoop.ts    # acumulador: tempo real → passos fixos (máx. 5 por quadro)
├── character/
│   ├── CharacterView.ts    # corpo + indicador de direção (desenho provisório)
│   └── keyboardIntent.ts   # teclas → CharacterIntent
├── terrain/WaterView.ts    # faixa de água no nível configurado (R7.3)
└── scenes/TerrainTestScene.ts  # + personagem, água, HUD, tecla F (centralizar)
docs/decisoes/ADR-004-simulacao-passo-fixo-intencoes.md
```

- **`shared/`:** toda a regra do movimento. Não conhece teclado, tempo real nem Phaser.
- **`client/`:** captura teclas, acumula tempo real e chama `stepCharacter` em passos fixos. Só
  desenha o estado resultante.
- **`server/`, na spec 005:** vai receber `CharacterIntent` pela rede e chamar a mesma
  `stepCharacter`.

O helper `asciiTerrain` fica em `shared/src/testing/`. Ele é usado só pelos testes, não é exportado
pelo `index.ts` e segue as mesmas regras de determinismo.

## Módulos e interfaces

### `shared/src/world.ts`

```ts
/** Nível de água padrão, em px a partir do fundo do mapa. (R7.1) */
export const DEFAULT_WATER_LEVEL = 100;

/** Contexto da simulação: o terreno e o nível de água da partida. */
export interface World {
  readonly terrain: Terrain;
  /** Altura da água a partir do fundo, em px. */
  readonly waterLevel: number;
}

/** Linha da água em coordenadas do mapa: y >= waterY é água. */
export function waterY(world: World): number; // terrain.height - waterLevel
```

**Garantia da R7.4:** `DEFAULT_MIN_THICKNESS` (160) passa a ser exportado por `generate.ts`. Um
teste garante que `DEFAULT_MIN_THICKNESS > DEFAULT_WATER_LEVEL`. Com isso, a superfície gerada fica
no máximo na linha 1280, e a água padrão começa na 1340. Outro teste confere isso em 50 seeds.

### `shared/src/character/constants.ts` (RNF: números centralizados)

| Constante | Valor | Equivalente | Por quê |
|---|---|---|---|
| `CHARACTER_WIDTH` × `CHARACTER_HEIGHT` | 12 × 20 px | — | Cratera de raio 40 engole um personagem; 8 cabem com folga no mapa |
| `WALK_SPEED` | 1 px/passo | 60 px/s | Atravessar o mapa leva ~43 s, perto de um turno de 45 s |
| `STEP_HEIGHT` | 5 px | — | Maior que a inclinação máxima gerada (3 px/coluna): todo mapa gerado é andável |
| `GRAVITY` | 0,2 px/passo² | 720 px/s² | — |
| `MAX_FALL_SPEED` | 10 px/passo | 600 px/s | Limita o custo dos subpassos |
| `JUMP_FORWARD` | vx 2, vy −3,5 | — | Sobe ~29 px (1,5 corpo), alcança ~69 px |
| `JUMP_BACKWARD` | vx −0,8, vy −5,5 | — | Sobe ~73 px (3,6 corpos), alcança ~43 px para trás |
| `FALL_DAMAGE_SPEED` | 6,5 px/passo | — | Quedas de até ~105 px não machucam; os dois pulos nunca machucam no mesmo nível |
| `FALL_DAMAGE_PER_SPEED` | 10 | — | Dano de queda máximo de 35, na velocidade máxima |
| `DEFAULT_MAX_HEALTH` | 100 | — | — |

Os valores são o ponto de partida e serão ajustados na cena de teste. O sentido horizontal dos pulos é
relativo à direção do personagem.

### `shared/src/character/character.ts`

```ts
export type Facing = -1 | 1;
export type DeathCause = 'fall' | 'water' | 'out-of-map';

/** Parâmetros por personagem: a spec 006 aplica os atributos dos clãs aqui. (R1.3) */
export interface CharacterParams {
  readonly maxHealth: number;          // padrão DEFAULT_MAX_HEALTH
  readonly walkSpeedMultiplier: number; // padrão 1
}

/** Estado do personagem: dado simples, serializável em JSON. (R1.1, R1.4) */
export interface CharacterState {
  readonly x: number;        // centro do corpo
  readonly y: number;        // base do corpo (pés); o corpo ocupa [y - 20, y)
  readonly vx: number;       // px por passo
  readonly vy: number;       // px por passo; positivo = para baixo
  readonly facing: Facing;
  readonly health: number;   // inteiro, 0..maxHealth
  readonly params: CharacterParams;
  readonly alive: boolean;
  readonly grounded: boolean;
  readonly deathCause: DeathCause | null;
}

/**
 * Posiciona sobre a superfície mais alta da coluna (floor(x)) em que o corpo cabe e fica apoiado,
 * acima da água. RangeError se não houver lugar. (R2)
 */
export function placeCharacter(
  world: World,
  x: number,
  params?: Partial<CharacterParams>,
  facing?: Facing,
): CharacterState;

/** Hash FNV-1a (8 dígitos hex) sobre os bits IEEE-754 de cada campo, em ordem fixa. (R9) */
export function characterHash(state: CharacterState): string;
```

**Detalhes:**
- O `placeCharacter` varre a coluna de cima para baixo, do topo até `waterY`. Ele para no primeiro
  `y` em que a caixa está livre e a linha logo abaixo dos pés colide.
- O `characterHash` lê os números com `Float64Array` e `Uint8Array` sobre o mesmo buffer, ou seja,
  os bits exatos de cada valor. Funciona igual em qualquer motor.

### `shared/src/character/collision.ts`

```ts
/** A caixa do personagem com pés em (x, y) toca algum pixel sólido? */
export function boxCollides(terrain: Terrain, x: number, y: number): boolean;

/** Há chão logo abaixo dos pés (a caixa colidiria se descesse 1 px)? */
export function isSupported(terrain: Terrain, x: number, y: number): boolean;
```

A caixa ocupa as colunas `floor(x - 6)` até `floor(x - 6) + 11` e as linhas `floor(y) - 20` até
`floor(y) - 1`. Pixels fora do mapa são vazios, como na spec 001.

### `shared/src/character/step.ts`

```ts
/** Intenção de um passo: o que o jogador quer, não o resultado. (ADR-004) */
export interface CharacterIntent {
  readonly walk: -1 | 0 | 1;
  readonly jump: 'forward' | 'backward' | null;
  readonly face: Facing | null; // virar sem andar (R3.6)
}

export const NO_INTENT: CharacterIntent;

/** Avança um passo fixo. Função pura: devolve um novo estado. */
export function stepCharacter(
  state: CharacterState,
  intent: CharacterIntent,
  world: World,
): CharacterState;
```

**Ordem de um passo:**
1. **Morto:** devolve o mesmo estado (R8.3).
2. **Chão destruído:** se está `grounded` e `!isSupported`, passa a estar no ar com `vy = 0` (R5.2).
3. **No chão:**
   - **Virar (R3.6):** `face`, se houver, muda `facing`.
   - **Pular (R4.1, R4.2):** `vx = ±jump.vx` relativo a `facing`, `vy = jump.vy` e `grounded = false`.
     O pulo para trás não muda o `facing`.
   - **Andar (R3.1):** se `walk ≠ 0`, `facing = walk` e roda o algoritmo de andar.
4. **No ar (R4.3, R5.1):** intenções ignoradas. Aplica `vy = min(vy + GRAVITY, MAX_FALL_SPEED)` e
   move em subpassos (abaixo).
5. **Checagens de morte:** feitas a cada subpasso, nesta ordem:
   - **água:** `y > waterY`, quando o corpo toca a linha (R7.2);
   - **fora do mapa:** `x + 6 <= 0` ou `x - 6 >= width` (R8.1).

   Acima do topo do mapa não há checagem (R8.2).

**Andar:** a distância do passo é `WALK_SPEED × walkSpeedMultiplier`, percorrida em pedaços de no
máximo 1 px. Para cada pedaço:
1. **Livre adiante:** se a caixa cabe em `(x + d, y)`, move. Se ficar sem apoio, procura chão até
   `STEP_HEIGHT` px abaixo:
   - achou → encaixa nele (descer rampa, R3.2);
   - não achou → cai com `vx = 0` e `vy = 0` (R3.4).
2. **Bloqueado:** tenta `(x + d, y - k)` para `k = 1 … STEP_HEIGHT`:
   - a primeira posição livre sobe o degrau (R3.2);
   - nenhuma livre → para, como numa parede (R3.3).

**Física no ar:** o movimento do passo vira uma diagonal em **subpassos intercalados**. Com
`N = ceil(max(|vx|, |vy|))`, cada subpasso move `dx = vx / N` e `dy = vy / N`, ou seja, no máximo
1 px por eixo. Subindo (`vy < 0`), o y anda antes do x no subpasso, para o corpo desgrudar do chão
antes de avançar sobre a rampa; caindo, o x anda antes. Depois de cada movimento, roda as checagens
de morte.
- **x bloqueado:** `vx = 0` e `dx = 0`, ou seja, bateu de lado (R4.5). O y continua;
- **y para cima bloqueado:** `vy = 0` e `dy = 0`, ou seja, bateu a cabeça (R4.4). O x continua;
- **y para baixo bloqueado:** pousa (R4.6). Guarda `impacto = vy`, zera `vx` e `vy`, marca
  `grounded = true` e aplica o dano de queda. O passo termina.

Mover todo o x antes do y travava os pulos morro acima: no primeiro passo do voo, o personagem
ainda está na altura do chão, e 1 px de lado já bate na rampa. Com a diagonal, o pulo para frente
avança morro acima em rampas de até ~1,6 px por coluna, e o pulo para trás, até na inclinação máxima
do mapa gerado (3 px por coluna).

**Dano de queda (R6):**
- `dano = Math.round((impacto - FALL_DAMAGE_SPEED) × FALL_DAMAGE_PER_SPEED)`, só quando
  `impacto > FALL_DAMAGE_SPEED`.
- `health = max(0, health - dano)`. Se chegar a 0, o personagem morre com a causa `fall`.

### `shared/src/character/reference.ts` (R9.3)

```ts
/** Roteiro: [passo, intenção], mais explosões em passos fixos para forçar queda. */
export const REFERENCE_SCRIPT: ReadonlyArray<{ tick: number; intent?: CharacterIntent; explode?: { x: number; y: number; radius: number } }>;
/** Mapa REFERENCE_SEED, personagem em x = 1000; roda ~900 passos; devolve estados-chave. */
export function runCharacterReference(): { final: CharacterState; checkpoints: CharacterState[] };
```

O roteiro cobre andar nos dois sentidos, subir e descer rampas, os dois pulos, uma explosão sob o
personagem e uma queda longa com dano.

### Cliente

```ts
// client/src/sim/FixedStepLoop.ts
/** Converte tempo real em passos fixos de FIXED_DT; no máximo 5 passos por quadro (evita espiral). */
export class FixedStepLoop {
  constructor(step: () => void, maxStepsPerFrame?: number);
  advance(deltaMs: number): number; // devolve quantos passos rodou
}

// client/src/character/keyboardIntent.ts
/** Setas seguradas → walk; Enter/Backspace (borda de descida) → jump, consumido no passo seguinte. */
export function createKeyboardIntent(scene: Phaser.Scene): { next(): CharacterIntent };

// client/src/character/CharacterView.ts
export class CharacterView {
  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container);
  update(state: CharacterState): void; // corpo 12x20 + "olho" do lado do facing; cinza quando morto
}

// client/src/terrain/WaterView.ts
export class WaterView {
  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, world: World);
  // retângulo azul semitransparente de waterY até o fundo, por cima do terreno
}
```

**Na `TerrainTestScene`:**
- O `World` usa o terreno atual e `DEFAULT_WATER_LEVEL`.
- **Tecla C (R10.1):** `placeCharacter(world, floor(cursorX))`, com o cursor convertido para
  coordenadas do mundo. Se der erro, o HUD mostra a mensagem.
- **Passos:** em `update(time, delta)`, o `loop.advance(delta)` chama
  `stepCharacter(state, keyboard.next(), world)` uma vez por passo (R10.2, R10.3).
- **Tecla F (pergunta em aberto):** centraliza a câmera no personagem. A câmera continua livre, com
  arrasto.
- **Explosões (R10.6):** continuam iguais. No passo seguinte, o `stepCharacter` percebe que o chão
  sumiu.
- **HUD (R10.5):** vida, estado (`no chão`, `no ar` ou `morto (água)`) e `characterHash`.
- **Troca de mapa (N, I, V):** recria a água e remove o personagem.
- **Referência do personagem na tecla V (R9.1 nos navegadores):** além do cenário de terreno da spec
  001, a V roda `runCharacterReference()` e mostra no HUD o hash do estado final (`ref. personagem
  <hash>`). Ele deve ser igual ao congelado em `reference.test.ts`, no Chrome e no Firefox.

## Fluxo de dados

```mermaid
sequenceDiagram
  participant K as Teclado (client)
  participant L as FixedStepLoop (client)
  participant S as shared/character
  participant T as shared/terrain
  participant V as CharacterView (client)
  K->>L: update(delta) a cada quadro
  loop para cada passo fixo acumulado
    L->>K: keyboard.next() → CharacterIntent
    L->>S: stepCharacter(state, intent, world)
    S->>T: boxCollides / isSupported (subpassos de 1 px)
    S-->>L: novo CharacterState
  end
  L->>V: view.update(state); HUD(vida, estado, hash)
```

Na spec 005, o servidor ocupa o lugar do `FixedStepLoop` e o teclado vira mensagem de rede. O
`stepCharacter` continua igual.

## Decisões e alternativas

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| Velocidades em px/passo, sem `dt` (ADR-004) | px/s × `FIXED_DT` | Menos multiplicações com `1/60`, que não é exato em binário; números de balanceamento mais legíveis |
| Subpassos de ≤ 1 px por eixo | Varredura contínua (*swept AABB*); passo inteiro + correção | Garante a R5.3 em qualquer velocidade com código simples; custo baixo (velocidade máxima 10) |
| No ar, subpassos intercalados (diagonal), com o y primeiro ao subir | Todo o x e depois todo o y; eixos separados com o y inteiro primeiro ao subir; degrau no ar | Eixos separados zeravam o `vx` de qualquer pulo morro acima. A diagonal é uniforme no voo todo; o degrau no ar faria o personagem escalar paredes baixas no meio do pulo |
| Caixa fixa 12x20 contra pixels | Colisão por pontos (pés, cabeça); forma arredondada | Simples, previsível e suficiente para andar e pular; a forma pode ficar mais fina depois |
| Subida automática de degraus (5 px) | Limite por ângulo da rampa | Escolhido nos requisitos; 5 > 3 (inclinação gerada) torna todo mapa gerado andável |
| Cair da borda com `vx = 0` | Manter a velocidade de andar | Queda previsível e reta, como no Worms; evita "pular" sem querer |
| `stepCharacter` puro (devolve novo estado) | Mutar o estado no lugar | Segue o `CLAUDE.md`; facilita testes, replay e comparar cliente e servidor. 8 objetos por passo é custo desprezível |
| `characterHash` sobre bits IEEE-754 | Hash do `JSON.stringify` | Exato e independente de formatação de números |
| Água como linha horizontal (`waterY`) | Água como máscara de pixels | A água é plana e só sobe (spec 004); uma linha basta e é O(1) |
| Câmera livre + tecla F para centralizar | Câmera seguindo sempre | Responde à pergunta em aberto: mantém o arrasto e o zoom da 001 para inspecionar o terreno |
| Acumulador com no máximo 5 passos por quadro | Um passo por quadro | A simulação não depende do FPS (R9.2); o limite evita travar em quadros muito longos |

## Estratégia de testes

**Unidade (Vitest, `shared/src/character/`):** os terrenos são pequenos, desenhados em texto
(`asciiTerrain`), com explosões aplicadas onde o teste precisar.

- `character.test.ts`:
  - `placeCharacter` em chão plano, em degrau e em ilha;
  - recusa em coluna alagada, coluna vazia ou sem espaço para o corpo (R2);
  - JSON ida e volta sem perda (R1.4);
  - parâmetros aplicados (R1.3);
  - o hash muda com qualquer campo.
- `collision.test.ts`: caixa nas bordas, fora do mapa e com coordenadas fracionárias.
- `step.test.ts`:
  - **Andar:** anda a velocidade certa, também com multiplicador 1,4 (R3.1); vira; sobe um degrau de
    5 px e para num de 6 (R3.2, R3.3); desce uma rampa sem sair do chão (R3.2); cai da borda (R3.4);
    ignora o andar no ar (R3.5); vira sem andar (R3.6).
  - **Pular:** trajetórias dos dois pulos em chão plano, com altura e alcance esperados (R4.1, R4.2);
    sem controle no ar (R4.3); cabeça no teto (R4.4); lateral na parede (R4.5); pouso (R4.6).
  - **Gravidade:** queda livre até a velocidade máxima (R5.1); explosão sob o personagem faz cair no
    passo seguinte (R5.2); queda na velocidade máxima sobre um chão de 1 px de espessura não
    atravessa (R5.3).
  - **Dano de queda:** sem dano até o limite, dano exato acima dele, morte com causa `fall` e vida
    nunca negativa (R6).
  - **Água e bordas:** morre ao tocar a água, inclusive andando rampa abaixo, mesmo com vida cheia
    (R7.2); sai pela esquerda ou pela direita e morre (R8.1); sobe acima do topo e volta (R8.2);
    morto ignora intenções (R8.3).
- `world.test.ts`: `waterY`; `DEFAULT_MIN_THICKNESS > DEFAULT_WATER_LEVEL`; superfície acima da água
  em 50 seeds (R7.4).
- `reference.test.ts` (R9.1, R9.3): hashes congelados do estado final e dos checkpoints de
  `runCharacterReference()`.
- `step.bench.ts`: 8 personagens andando e pulando no mapa completo. Com `npm run bench`, a média por
  passo, somando os 8, deve ficar abaixo de 1 ms.

**Manual (cena de teste e CDP no Chromium):**
- **Movimento:** com C sobre o mapa, as setas andam, subindo e descendo morros, e Enter e Backspace
  pulam.
- **Crateras:** explodir sob o personagem o faz cair; cair num buraco fundo causa dano no HUD; cavar
  até a água e cair nela mata.
- **Bordas:** sair pela lateral mata.
- **Determinismo:** a tecla V mostra o hash da referência do personagem igual ao do
  `reference.test.ts`, no Chrome e no Firefox (R9.1).
- **Câmera:** F centraliza no personagem.
- **Desempenho:** 60 FPS com o personagem em movimento (na máquina do usuário).

## Notas da implementação

Detalhes decididos durante a implementação, que não mudam as interfaces acima:

- **Balanceamento:** nenhum valor da tabela de constantes mudou na cena de teste. Só as alturas e os
  alcances dos pulos foram recalculados depois da física no ar em diagonal (ver a tabela).
- **`characterHash`:** usa um `DataView` em little-endian, em vez de `Float64Array` com
  `Uint8Array`, para a ordem dos bytes não depender da plataforma. Trata `-0` como `0`, porque o
  JSON não guarda o sinal do zero (R1.4).
- **`placeCharacter`:** varre a coluna de `y = CHARACTER_HEIGHT` até `waterY`, com o corpo inteiro
  dentro do mapa, e também recusa parâmetros inválidos (vida máxima não inteira ou ≤ 0,
  multiplicador ≤ 0).
- **Pouso:** os pés vão para `floor(y)`. O corpo continua nos mesmos pixels, e o personagem no chão
  sempre tem `y` inteiro.
- **Ordem no passo:** depois de um pulo ou de sair de uma borda, a física do ar começa no passo
  seguinte. Com o chão destruído (R5.2), começa no mesmo passo em que a falta de apoio é detectada.
  O pulo tem prioridade sobre andar quando os dois chegam no mesmo passo.
- **Morte na água e fora do mapa:** não mexe na vida; o HUD mostra a vida que sobrou e a causa. Como
  o chão acaba na borda do mapa, andar para fora mata com `out-of-map` no mesmo pedaço de 1 px em que
  o personagem perde o apoio, sem chegar a ficar no ar.
- **Referência:** a intenção do roteiro vale até a próxima entrada, como uma tecla segurada, e o
  pulo vale só no seu passo. `runCharacterReference` aceita um `onStep` opcional, usado pelo teste
  que confere a cobertura do roteiro, e `createReferenceWorld` é exportado.
- **Cliente:** `FixedStepLoop.reset()`, `WaterView.reset(world)` e `CharacterView.destroy()` foram
  acrescentados para recriar o personagem e trocar de mapa. A tecla C usa a coluna sob o cursor
  (R2.1): com o cursor sobre a água de uma coluna que tem chão acima dela, o personagem vai para esse
  chão; o erro aparece numa coluna sem chão acima da água.

## Rastreabilidade

| Requisito | Onde é atendido |
|---|---|
| R1.1, R1.4 | `CharacterState` (dado simples, JSON) |
| R1.2 | `CHARACTER_WIDTH`/`HEIGHT` + `boxCollides` |
| R1.3 | `CharacterParams` (vida máxima, multiplicador) |
| R2.1, R2.2 | `placeCharacter` |
| R3.1–R3.6 | `stepCharacter`: virar, andar, degrau, parede, borda, intenções no ar |
| R4.1–R4.6 | `stepCharacter`: pulos, física no ar, colisões por eixo, pouso |
| R5.1–R5.3 | gravidade + `MAX_FALL_SPEED`, checagem de apoio no início do passo, subpassos de ≤ 1 px |
| R6.1–R6.4 | dano no pouso (`FALL_DAMAGE_*`), `Math.round`, `max(0, …)`, causa `fall` |
| R7.1 | `World.waterLevel`, `DEFAULT_WATER_LEVEL`, `waterY` |
| R7.2 | checagem de água por subpasso |
| R7.3 | `WaterView` |
| R7.4 | `DEFAULT_MIN_THICKNESS > DEFAULT_WATER_LEVEL` + teste em 50 seeds |
| R8.1–R8.3 | checagem de bordas por subpasso; sem checagem acima do topo; morto devolve o mesmo estado |
| R9.1, R9.2 | `stepCharacter` puro, só aritmética exata (ADR-003), passos fixos (ADR-004); hash da referência na tecla V (navegadores) |
| R9.3 | `character/reference.ts` + `reference.test.ts` |
| R10.1–R10.6 | `TerrainTestScene` + `keyboardIntent` + `FixedStepLoop` + `CharacterView` + `WaterView` |
| RNF lógica no shared, cliente não decide | `stepCharacter` em `shared/`; o cliente só gera intenções e desenha |
| RNF < 1 ms para 8 personagens | subpassos limitados; `step.bench.ts` |
| RNF 60 FPS | desenho com poucos objetos; verificação manual |
| RNF números centralizados | `character/constants.ts`, `world.ts` |
