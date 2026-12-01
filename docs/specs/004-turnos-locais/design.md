# Design: Turnos locais

**Spec:** 004-turnos-locais
**Status:** Aprovado
**Requisitos:** ./requirements.md
**ADRs relacionados:** ADR-003 (matemática determinística), ADR-004 (passos fixos com intenções),
ADR-005 (passo único do mundo), ADR-006 (partida = seed + intenções do jogador da vez, aceito nesta
spec)

## Visão geral

A partida é uma camada fina **em volta** do passo do mundo da spec 003:
`stepMatch(estado, intenção, terreno) → { estado, eventos }`. Ela é chamada uma vez por passo de
1/60 s e, em cada passo, chama `stepSimulation` exatamente uma vez (ADR-005).

**O que a partida acrescenta:**
- **Fases:** turno, espera e fim.
- **Contadores em passos:** relógio do turno, recuo, espera e número do turno.
- **Rodízio:** o personagem ativo de cada time, com Tab até a primeira ação.
- **Uma só intenção por passo:** a do jogador da vez, aplicada só ao personagem ativo.
- **Morte súbita:** o nível da água passa a fazer parte do estado.

**Seed e RNG:** tudo que é sorteado vem da seed da partida (ADR-006).
- O mapa usa a seed direto (`generateTerrain`, spec 001).
- Um RNG próprio da partida, derivado da seed e guardado no estado, sorteia nesta ordem: as posições
  iniciais, o time que começa e o vento de cada turno.

**Cliente:**
- **Telas:** inicial (`MenuScene`), partida (`MatchScene`) e resultado (`ResultScene`).
- **Reaproveitamento:** a `MatchScene` usa as views das specs 001 a 003, com cor por time, vida
  sobre cada personagem e um HUD de partida.
- A cena de teste continua no modo de desenvolvimento.

## Arquitetura

```
shared/src/
├── match/
│   ├── constants.ts        # tempos, morte súbita, nascimento (RNF: números centralizados)
│   ├── spawn.ts            # spawnColumns: posições iniciais pela seed (R2)
│   ├── match.ts            # MatchState, MatchIntent, createMatch, stepMatch, matchHash
│   ├── water.ts            # drownTouched: água subindo mata quem ela alcança (R9.2)
│   ├── reference.ts        # partida de referência (R13.3)
│   ├── spawn.test.ts
│   ├── match.test.ts       # turnos, relógio, Tab, tiro único, espera, vento, fim
│   ├── water.test.ts
│   ├── reference.test.ts   # hashes congelados + partida inteira até o fim
│   └── match.bench.ts      # passo da partida com 8 personagens
client/src/
├── scenes/
│   ├── BootScene.ts        # vai para a MenuScene (ou ?scene=terrain no dev)
│   ├── MenuScene.ts        # "Enter: nova partida" (seed da URL ou aleatória) (R11.1)
│   ├── MatchScene.ts       # partida local: loop fixo, teclado do jogador da vez, views, HUD
│   └── ResultScene.ts      # vencedor ou empate; Enter: jogar de novo; Esc: menu (R11.2)
├── character/
│   ├── CharacterView.ts    # + cor do time e destaque do ativo (R1.4, R12.2)
│   ├── HealthLabelView.ts  # vida sobre o personagem (R12.3)
│   └── keyboardIntent.ts   # + Tab (cycle), consumido no passo seguinte
└── match/
    └── MatchHud.ts         # time da vez, relógio, turno, vento, vidas, morte súbita (R12)
docs/decisoes/ADR-006-partida-seed-e-intencoes.md
```

- **`shared/`:** todas as regras da partida.
- **`client/`:**
  - converte o teclado na intenção do jogador da vez;
  - roda o `stepMatch` no `FixedStepLoop`;
  - redesenha o terreno e a água a partir dos eventos;
  - troca de tela no fim.
- **`server/`, na spec 005:** cria a partida com a mesma seed, recebe pela rede só a intenção do
  jogador da vez e roda o mesmo `stepMatch`.

## Módulos e interfaces

### `shared/src/match/constants.ts` (RNF)

| Constante | Valor | Equivalente | Por quê |
|---|---|---|---|
| `TEAM_COUNT` × `TEAM_SIZE` | 2 × 4 | — | Partida 1x1 da visão (R1.1) |
| `TURN_STEPS` | 2700 | 45 s | Tempo de turno da visão (R5.1) |
| `RETREAT_STEPS` | 180 | 3 s | Recuo depois do tiro (R5.3) |
| `SETTLE_MAX_STEPS` | 600 | 10 s | Limite da espera; uma queda do topo ao fundo leva ~3 s (R7.4) |
| `SUDDEN_DEATH_AFTER_TURN` | 15 | — | Visão (R9.1) |
| `WATER_RISE_PER_ROUND` | 40 px | — | Em ~12 rodadas, a água cobre quase todo o relevo gerado (R9.1) |
| `SPAWN_MIN_DISTANCE` | 180 px | — | 8 personagens em 2560 px com folga (R2.2) |
| `SPAWN_MIN_DISTANCE_FLOOR` | 30 px | — | Abaixo disso, a seed é recusada (R2.3) |
| `SPAWN_EDGE_MARGIN` | 80 px | — | Longe das bordas, onde sair do mapa mata (R2.2) |
| `SPAWN_ATTEMPTS` | 200 por personagem | — | Antes de reduzir a distância (R2.3) |
| `MATCH_RNG_SALT` | `0x9e3779b9` | — | Separa o RNG da partida do RNG do mapa, que usa a mesma seed (ADR-006) |

### `shared/src/match/spawn.ts` (R2)

```ts
/**
 * Sorteia TEAM_COUNT × TEAM_SIZE colunas válidas para placeCharacter, com distância mínima entre
 * si e margem das bordas. Consome o rng numa ordem fixa. RangeError se nem com
 * SPAWN_MIN_DISTANCE_FLOOR couber.
 */
export function spawnColumns(world: World, rng: Rng): number[];
```

**Algoritmo:**
1. Começa com `distância = SPAWN_MIN_DISTANCE`.
2. Para cada um dos 8 personagens, tenta até `SPAWN_ATTEMPTS` colunas
   `rng.int(margem, largura − 1 − margem)`. Aceita a primeira em que o `placeCharacter` funciona
   (terreno acima da água, espaço para o corpo) e que fica a pelo menos `distância` de todas as já
   aceitas.
3. Se algum personagem não couber, refaz tudo com `distância × 3/4`, arredondada para baixo (R2.3).
   O RNG continua de onde parou, então o resultado segue determinístico.
4. Abaixo de `SPAWN_MIN_DISTANCE_FLOOR`, dá `RangeError` (R2.3).

**Ordem dos lutadores:** a coluna sorteada na posição `k` vira o lutador de índice `k`. O time do
lutador `i` é `i % 2` e o membro é `floor(i / 2)`. Assim, os times alternam na ordem do sorteio
(R2.1), e a ordem de processamento da simulação (R7.5 da spec 003) também alterna.

### `shared/src/match/match.ts`

```ts
export type Team = 0 | 1;

export type MatchPhase =
  | {
      readonly kind: 'turn';
      readonly team: Team;
      readonly active: number;        // índice do lutador ativo
      readonly locked: boolean;       // já agiu: Tab ignorado (R4.3)
      readonly clock: number;         // passos restantes do turno ou do recuo
      readonly fired: boolean;        // já atirou: o clock é o do recuo (R5.3, R6)
    }
  | { readonly kind: 'settle'; readonly steps: number }       // espera entre turnos (R7)
  | { readonly kind: 'over'; readonly winner: Team | null };  // null = empate (R10)

/** Estado da partida: dado simples, JSON, com hash. O terreno fica fora (ADR-005). (R1.3) */
export interface MatchState {
  readonly seed: number;
  readonly rng: RngState;                     // RNG da partida (ADR-006)
  readonly sim: SimulationState;              // lutadores, projétil, vento (spec 003)
  readonly waterLevel: number;                // sobe na morte súbita (R9)
  readonly turn: number;                      // turno atual, a partir de 1
  readonly lastMember: readonly [number, number];  // último membro usado por time (R4.1)
  readonly phase: MatchPhase;
}

/** Intenção do jogador da vez num passo: a da spec 003 + Tab. */
export type MatchIntent = PlayerIntent & { readonly cycle: boolean };
export const IDLE_MATCH_INTENT: MatchIntent;

export type MatchEvent =
  | SimulationEvent
  | { readonly type: 'turn-start'; readonly team: Team; readonly active: number;
      readonly wind: number; readonly turn: number }
  | { readonly type: 'active-changed'; readonly active: number }      // Tab
  | { readonly type: 'turn-end' }
  | { readonly type: 'water-rise'; readonly waterLevel: number }
  | { readonly type: 'match-over'; readonly winner: Team | null };

/** Gera o mapa, posiciona os 8 lutadores e abre o primeiro turno. RangeError se a seed não servir. */
export function createMatch(seed: number): { state: MatchState; terrain: Terrain; events: MatchEvent[] };

/** Um passo fixo da partida: chama stepSimulation uma vez. O terreno muda no lugar (ADR-005). */
export function stepMatch(
  state: MatchState, intent: MatchIntent, terrain: Terrain,
): { state: MatchState; events: MatchEvent[] };

export function matchHash(state: MatchState): string;
export function teamOf(fighter: number): Team;   // i % 2
```

**`createMatch(seed)`:**
1. `terrain = generateTerrain({ seed })`, com água em `DEFAULT_WATER_LEVEL`.
2. `rng = createRng((seed ^ MATCH_RNG_SALT) >>> 0)`.
3. `spawnColumns` (R2), depois `placeCharacter` + `createFighter`. O lutador de índice ímpar começa
   virado para a esquerda, os outros para a direita.
4. O time que começa é `rng.int(0, 1)` (R3.1).
5. `startTurn`: o vento é `rng.int(−WIND_MAX, WIND_MAX)` (R8.1), o ativo é o primeiro vivo do time
   em rodízio, o relógio vai para `TURN_STEPS` e é emitido o evento `turn-start`.

**Ordem de `stepMatch`:**
1. **`over`:** devolve o mesmo estado (R10.3).
2. **`turn`:**
   1. **Tab (R4.2):** se `cycle` e `!locked`, ativa o próximo vivo do mesmo time, na ordem fixa do
      time, e emite `active-changed`.
   2. **Trava (R4.3):** `locked` liga se a intenção tem `walk ≠ 0`, `jump`, `aim ≠ 0` ou `fire`.
   3. **Tiro único (R6):** se `fired`, a intenção vai com `fire = false`.
   4. **Simulação:** `stepSimulation(sim, [intenção só no índice ativo], { terrain, waterLevel })`
      (R4.4).
   5. **Evento `fired`:** `fired = true` e `clock = RETREAT_STEPS` (R5.3).
   6. **Relógio:** com projétil em voo, não anda (R5.2); senão, `clock − 1`. O recuo só começa a
      contar quando o projétil some, porque ele também pausa o relógio.
   7. **Fim do turno:** quando `clock ≤ 0` ou o ativo morre (R5.4, R5.5):
      - todos os lutadores ficam com `charge = 0`; senão, o primeiro passo sem intenção soltaria o
        botão e dispararia;
      - `lastMember[time]` passa a ser o membro do ativo;
      - a fase vira `settle`, e é emitido `turn-end`.
3. **`settle` (R7):**
   1. `stepSimulation` sem intenções (R7.1), e `steps + 1`.
   2. A espera acaba quando não há projétil e todo vivo está `grounded` (R7.3), ou quando
      `steps ≥ SETTLE_MAX_STEPS` (R7.4). Ao acabar:
      1. **Morte súbita (R9):** se o próximo turno abre uma rodada (turno ímpar) e é maior que
         `SUDDEN_DEATH_AFTER_TURN`, então `waterLevel += WATER_RISE_PER_ROUND`. Em seguida,
         `drownTouched` mata quem a água alcançou e é emitido `water-rise`.
      2. **Vencedor (R10):** time sem vivos perde; os dois sem vivos é empate. Nesses casos, a fase
         vira `over` e é emitido `match-over`.
      3. **Senão:** `turn + 1` e `startTurn` do outro time (R3.2), com vento novo (R8).

**Rodízio (R4.1):** o próximo membro vivo depois de `lastMember[time]`, em ordem circular. Tab
segue a mesma ordem, a partir do ativo atual.

**Turnos e rodadas (R3.3):** a rodada é `ceil(turn / 2)`. Uma rodada abre em todo turno ímpar.

### `shared/src/match/water.ts` (R9.2)

```ts
/** Mata, com a causa 'water', todo personagem vivo cujo corpo toca a água (y > waterY). */
export function drownTouched(fighters: readonly Fighter[], world: World): Fighter[];
```

A regra é a mesma da spec 002 (`y > waterY`). Ela é aplicada fora do passo do personagem porque
quem morre aqui é a água que sobe, com o personagem parado.

### `shared/src/match/reference.ts` (R13.3)

```ts
/** Seed fixa, ~3 turnos roteirizados (andar, Tab, mirar, atirar, deixar o tempo acabar). */
export function runMatchReference(
  onStep?: (state: MatchState, events: readonly MatchEvent[]) => void,
): { final: MatchState; terrain: Terrain; checkpoints: MatchState[] };
```

O roteiro dá uma intenção por passo, a do jogador da vez. Ele cobre:
- Tab antes da primeira ação, e Tab ignorado depois dela;
- um tiro com recuo;
- um turno que acaba por tempo, com uma carga em andamento;
- a espera depois de um arremesso.

### Cliente

```ts
// client/src/character/keyboardIntent.ts — next() devolve MatchIntent; Tab registrado na
// descida da tecla e consumido no próximo passo, como o pulo.

// client/src/character/CharacterView.ts
constructor(scene, parent, color?: number);   // cor do time (R1.4); padrão: a da cena de teste
setActive(active: boolean): void;              // seta sobre a cabeça (R12.2)

// client/src/character/HealthLabelView.ts — texto com a vida, na cor do time, acima do corpo (R12.3)

// client/src/match/MatchHud.ts — linhas fixas no canto: time da vez (cor), relógio em segundos
// (ceil(clock / 60)), "recuo" depois do tiro, turno, vento, vida total por time, "MORTE SÚBITA" (R12.1, R9.3)
```

**`MatchScene`:**
- Recebe a seed, chama `createMatch` e monta as views: terreno, água, lutadores, vidas, mira,
  barra, projétil e clarão. A mira e a barra são do lutador ativo.
- A cada passo do `FixedStepLoop`, roda `stepMatch(estado, keyboard.next(), terreno)` e trata os
  eventos:
  - `explosion` → `redrawRect` e clarão;
  - `water-rise` → `WaterView.reset`;
  - `turn-start` → a câmera centraliza no ativo (R12.4);
  - `match-over` → `ResultScene`.
- A câmera tem os mesmos limites, arrasto, zoom e tecla F da cena de teste.

**Telas:**
- **`MenuScene`:** "Enter: nova partida"; a seed vem de `?seed=N` ou é sorteada no cliente (R11.1).
- **`ResultScene`:** "Time Vermelho venceu" ou "Empate". Enter joga de novo com uma seed nova;
  Esc volta ao menu (R11.2).
- **`BootScene`:** vai para a `MenuScene`. No modo de desenvolvimento, `?scene=terrain` continua
  abrindo a cena de teste (R11.3).

## Fluxo de dados

```mermaid
stateDiagram-v2
  [*] --> turno: createMatch (mapa, nascimento, time inicial, vento)
  turno --> turno: passo (intenção do jogador da vez → stepSimulation)
  turno --> espera: tempo/recuo esgotado ou ativo morto (carga cancelada)
  espera --> espera: passo (stepSimulation sem intenções)
  espera --> turno: tudo parado (ou limite) → morte súbita? → próximo time, vento novo
  espera --> fim: um time (ou os dois) sem vivos
  fim --> [*]
```

```mermaid
sequenceDiagram
  participant K as Teclado (client)
  participant L as FixedStepLoop (client)
  participant M as stepMatch (shared)
  participant S as stepSimulation (shared)
  participant V as Views + HUD (client)
  loop para cada passo fixo acumulado
    L->>K: keyboard.next() → MatchIntent (jogador da vez)
    L->>M: stepMatch(estado, intenção, terreno)
    M->>S: stepSimulation(sim, [intenção no ativo], world)
    S-->>M: sim + eventos
    M-->>L: estado + eventos (turno, água, fim)
  end
  L->>V: desenha; eventos → terreno, água, câmera, tela de resultado
```

## Decisões e alternativas

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| `stepMatch` envolve o `stepSimulation`, uma chamada por passo | Pôr turnos dentro do `SimulationState` | A simulação continua reutilizável (cena de teste, 2x2, armas) e o turno é só uma camada de regras; o passo continua único e com ordem fixa (ADR-005) |
| RNG da partida derivado da seed com um sal, guardado no estado (ADR-006) | Reusar o RNG do mapa; RNG global fora do estado | O mapa não muda se a partida passar a sortear mais coisas; guardado no estado, o RNG sobrevive a JSON e replay |
| Uma intenção por passo, a do jogador da vez (ADR-006) | Intenções dos dois jogadores sempre | No local, um teclado só; online, o servidor ignora quem não é da vez, e o cliente não tem como agir fora do turno |
| Times alternados por índice (`i % 2`) | Times em blocos (0–3, 4–7) | O nascimento já sai alternado, e a ordem de processamento das explosões não favorece um time |
| Fim do turno zera a carga de todos | Disparar a carga ao acabar o tempo | Com o botão "solto" na espera, a regra da spec 003 dispararia sozinha; o requisito pede cancelar (R5.4) |
| Espera com limite de 10 s | Esperar indefinidamente | Garante que a partida sempre anda, mesmo num caso não previsto (R7.4) |
| Água subindo mata por `drownTouched` fora do passo do personagem | Deixar o `stepCharacter` detectar | O personagem parado não se move, então a checagem por subpasso não roda; a regra (`y > waterY`) é a mesma |
| Vencedor avaliado só no fim da espera | Avaliar a cada passo | Mortes em cadeia (explosão, queda, água) terminam juntas; evita declarar vitória com um personagem ainda caindo e permite empate (R10.2) |
| Seed pela URL na tela inicial | Campo de texto para digitar a seed | Menos interface agora; o campo pode vir com a spec 009 (pós-partida) |

## Estratégia de testes

**Unidade (Vitest), com mapas pequenos ou o mapa da seed de referência:**
- `spawn.test.ts`:
  - 8 colunas, todas válidas para `placeCharacter`, a pelo menos `SPAWN_MIN_DISTANCE` umas das
    outras e dentro da margem, em 50 seeds (R2.1, R2.2);
  - a mesma seed dá as mesmas colunas;
  - num mapa estreito, a distância é reduzida até caber;
  - num mapa sem terreno acima da água, `RangeError` (R2.3).
- `match.test.ts`:
  - **criação:** 4 lutadores por time, alternados, com o nível de água padrão; o time inicial e o
    vento vêm da seed; JSON ida e volta; o hash muda com cada campo (R1, R3.1);
  - **Tab:** passa pelos vivos do time e pula os mortos; depois da primeira ação (andar, pular,
    mirar, carregar) é ignorado (R4.2, R4.3);
  - **só o ativo recebe a intenção (R4.4);**
  - **relógio:**
    - anda 1 por passo e pausa com projétil (R5.1, R5.2);
    - depois do tiro, vira o recuo, que só conta quando o projétil some (R5.3);
    - o tempo acaba com carga em andamento → sem disparo (R5.4);
    - o ativo morre (tiro aos próprios pés na água) → o turno acaba (R5.5);
  - **tiro único:** depois do tiro, segurar Espaço não carrega; andar e pular continuam (R6);
  - **espera:** sem intenções; continua com alguém no ar; acaba com tudo parado; acaba no limite
    (R7);
  - **turnos:** os times alternam; o rodízio começa do membro seguinte ao último usado; vento novo
    a cada turno, fixo no turno (R3.2, R3.3, R4.1, R8);
  - **morte súbita:** a água sobe só a partir do turno 17, em turnos ímpares, e mata quem ela alcança
    (R9.1, R9.2);
  - **fim:** vitória, empate e intenções ignoradas depois do fim (R10).
- `water.test.ts`: `drownTouched` mata só quem toca a água, com causa `water`; mortos e quem está
  acima não mudam.
- `reference.test.ts` (R13):
  - hashes congelados da partida de referência (estado e terreno);
  - rodar duas vezes dá o mesmo resultado;
  - **partida inteira sem intenções:** todos os turnos acabam por tempo, a água sobe a partir do
    turno 17 e a partida termina com `match-over`, com o mesmo vencedor e número de passos em duas
    execuções. Isso prova que a partida sempre termina.
- `match.bench.ts`: um passo de partida com 8 lutadores, que deve custar perto do
  `stepSimulation`.

**Manual (navegador e CDP no Chromium):**
- menu → partida → resultado → jogar de novo;
- `?seed=N` repete o mesmo mapa e as mesmas posições;
- Tab troca até a primeira ação;
- relógio, recuo e vento no HUD;
- a câmera vai ao personagem ativo no início do turno;
- vidas sobre os personagens e totais por time;
- a água sobe depois do turno 15 (com `?seed` e jogando rápido);
- 60 FPS (máquina do usuário).

## Rastreabilidade

| Requisito | Onde é atendido |
|---|---|
| R1.1, R1.2 | `createMatch`: `generateTerrain({ seed })`, RNG da partida derivado da seed, 8 lutadores |
| R1.3 | `MatchState` dado simples + `matchHash` |
| R1.4 | `CharacterView` com cor do time, `HealthLabelView`, `MatchHud` |
| R2.1–R2.3 | `spawnColumns`: sorteio, distância, margem, redução e `RangeError` |
| R3.1–R3.3 | `createMatch` (`rng.int(0, 1)`), `startTurn` alterna; `turn` e rodada = `ceil(turn / 2)` |
| R4.1–R4.4 | `lastMember` + rodízio; `cycle` + `locked`; intenção só no índice ativo |
| R5.1–R5.5 | `phase.clock` em passos; pausa com projétil; `fired` → `RETREAT_STEPS`; fim zera a carga; ativo morto encerra |
| R6.1, R6.2 | `fire = false` depois de `fired`; movimento livre no recuo |
| R7.1–R7.4 | fase `settle`: sem intenções, condição de repouso, `SETTLE_MAX_STEPS` |
| R8.1, R8.2 | `startTurn`: `rng.int(−WIND_MAX, WIND_MAX)` em `sim.wind` |
| R9.1–R9.3 | `WATER_RISE_PER_ROUND` em turnos ímpares > 15; `drownTouched`; `WaterView.reset` + HUD |
| R10.1–R10.3 | avaliação no fim da espera; `over` com `winner` ou `null`; `stepMatch` ignora intenções |
| R11.1–R11.3 | `MenuScene`, `ResultScene`, `BootScene` com `?scene=terrain` no dev |
| R12.1–R12.4 | `MatchHud`, `CharacterView.setActive`, `HealthLabelView`, câmera no evento `turn-start` |
| R13.1–R13.3 | `stepMatch` só com aritmética exata e RNG guardado; contadores em passos; `match/reference.ts` |
| RNF regras no shared, cliente não decide | `match/` em `shared/`; o cliente só envia `MatchIntent` e desenha |
| RNF 60 FPS | mesmas views da spec 003; textos refeitos só quando mudam |
| RNF números centralizados | `match/constants.ts` |
