# Design: Terreno destrutível

**Spec:** 001-terreno-destrutivel
**Status:** Aprovado
**Requisitos:** ./requirements.md
**ADRs relacionados:** ADR-001 (stack), ADR-002 (shared como fonte), ADR-003 (matemática determinística, aceito nesta spec)

## Visão geral

O terreno é um dado simples em `shared/`: largura, altura e um `Uint8Array` com 1 byte por pixel
(1 = sólido, 0 = vazio). A lógica são funções puras sobre esse dado:
- consultar um pixel;
- escavar um círculo (muta o terreno no lugar e devolve o retângulo alterado);
- gerar um mapa por seed;
- criar um mapa a partir de pixels RGBA;
- calcular um hash do estado.

A geração usa **value noise** em 1D: alturas sorteadas pelo `createRng` em pontos de controle,
interpoladas com *smoothstep* e somadas em oitavas. Tudo isso usa só `+ - * /`, que são exatas em
qualquer motor JavaScript (ADR-003).

O cliente desenha o terreno em blocos de 512x512, cada um com seu próprio `CanvasTexture`. Numa
explosão, só os blocos tocados pelo retângulo alterado são redesenhados e reenviados à GPU. Uma cena
de teste, só no modo de desenvolvimento, junta tudo: explosão por clique, câmera com arrasto e zoom,
troca de mapa e um HUD com seed, FPS e hash.

## Arquitetura

```
shared/src/
├── constants.ts              # + MAP_WIDTH = 2560, MAP_HEIGHT = 1440
├── index.ts                  # reexporta terrain/
└── terrain/
    ├── terrain.ts            # Terrain, Rect, createTerrain, isSolid, isSurface, terrainHash
    ├── carve.ts              # carveCircle
    ├── generate.ts           # generateTerrain, generateSurface
    ├── fromRgba.ts           # terrainFromRgba
    ├── reference.ts          # cenário de referência (seed + explosões) usado em testes e na cena
    ├── terrain.test.ts
    ├── carve.test.ts
    ├── generate.test.ts
    ├── fromRgba.test.ts
    ├── reference.test.ts     # hashes de referência (R5.3)
    └── carve.bench.ts        # medição de desempenho (npm run bench), fora da CI
client/
├── public/maps/sample-map.png   # mapa de exemplo 2560x1440 (gerado por tooling/make-sample-map.ts)
└── src/
    ├── main.ts               # registra TerrainTestScene só em import.meta.env.DEV
    ├── scenes/
    │   ├── BootScene.ts      # em DEV: ?scene=terrain abre a cena de teste; mostra a dica
    │   └── TerrainTestScene.ts
    └── terrain/
        ├── TerrainView.ts    # blocos de CanvasTexture, máscara de grama, redrawAll/redrawRect
        ├── palette.ts        # cores: preenchimento com padrão, grama, céu
        └── imagePixels.ts    # textura carregada → pixels RGBA (canvas 2D)
tooling/
├── make-sample-map.ts        # gera o sample-map.png (PNG sem dependências: node:zlib)
└── eslint-rules.test.ts      # + casos do ADR-003
```

**Por pacote:**
- **`shared/`:** toda a regra do terreno. Não conhece Phaser nem canvas: recebe e devolve números e
  arrays.
- **`client/`:** só desenha e captura input. A cena de teste chama as funções do shared e repassa o
  `Rect` devolvido para o `TerrainView`.
- **`server/`:** ainda não existe. Na spec 005 ele vai usar as mesmas funções (`generateTerrain`,
  `carveCircle`, `terrainHash`).

## Módulos e interfaces

### `shared/src/terrain/terrain.ts`

```ts
/** Terreno: dado simples. cells[y * width + x] = 1 (sólido) ou 0 (vazio). */
export interface Terrain {
  readonly width: number;
  readonly height: number;
  readonly cells: Uint8Array; // o conteúdo é mutável (carveCircle altera no lugar)
}

/** Retângulo de pixels, em coordenadas inteiras do mapa. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Terreno vazio. RangeError se as dimensões não forem inteiros positivos. */
export function createTerrain(width: number, height: number): Terrain;

/** Pixel que contém (x, y): floor(x), floor(y). Fora do mapa (ou não finito) = false. (R1.2–R1.4) */
export function isSolid(terrain: Terrain, x: number, y: number): boolean;

/** Sólido com vazio logo acima. O topo do mapa conta como vazio. (R1.5) */
export function isSurface(terrain: Terrain, x: number, y: number): boolean;

/** Hash FNV-1a de 32 bits sobre largura, altura e cells, em hex com 8 dígitos. (R5.2) */
export function terrainHash(terrain: Terrain): string;
```

### `shared/src/terrain/carve.ts`

```ts
/**
 * Esvazia os pixels cujo centro (x + 0.5, y + 0.5) está a distância <= radius de (cx, cy). (R4.1)
 * Muta o terreno. Devolve o menor Rect com os pixels alterados, ou null se nada mudou. (R4.5, R4.6)
 * RangeError se cx, cy não forem finitos ou se radius não for finito e > 0. (R4.4)
 */
export function carveCircle(terrain: Terrain, cx: number, cy: number, radius: number): Rect | null;
```

**Algoritmo:**
1. Limita a faixa de linhas e colunas ao mapa antes de qualquer laço (R4.3). Assim, um raio enorme
   custa no máximo o mapa inteiro.
2. Para cada pixel da faixa, testa `dx * dx + dy * dy <= radius * radius`, com
   `dx = x + 0.5 - cx` e `dy = y + 0.5 - cy`.
3. Só usa aritmética básica: sem `Math.sqrt` para achar os limites da linha. O custo é O(r²): um raio
   de 100 dá cerca de 40 mil testes, dentro do orçamento de 1 ms.
4. O `Rect` vai acumulando mín/máx só dos pixels que estavam sólidos e foram esvaziados.

### `shared/src/terrain/generate.ts`

```ts
export interface TerrainGenOptions {
  readonly seed: number;
  readonly width?: number;        // padrão MAP_WIDTH
  readonly height?: number;       // padrão MAP_HEIGHT
  readonly skyMargin?: number;    // faixa vazia no topo, em px; padrão 25% da altura (360) (R2.4)
  readonly minThickness?: number; // terreno mínimo a partir do fundo, em px; padrão 160 (R2.5)
  readonly maxSlope?: number;     // diferença máxima de altura entre colunas vizinhas; padrão 3 (R2.6)
}

/** Altura da superfície por coluna: surface[x] = primeira linha sólida. Exportada para os testes. */
export function generateSurface(options: TerrainGenOptions): Int32Array;

/** Terreno sólido de surface[x] até o fundo, em cada coluna. (R2.1) */
export function generateTerrain(options: TerrainGenOptions): Terrain;
```

**Algoritmo, que é parte do contrato coberto pelos hashes de referência:**
1. `rng = createRng(seed)`.
2. Oitavas fixas, em ordem:

   | Espaçamento (px) | Amplitude |
   |---|---|
   | 640 | 1 |
   | 320 | 0,5 |
   | 160 | 0,25 |
   | 80 | 0,125 |
   | 40 | 0,0625 |

   Em cada oitava, sorteia `rng.range(-1, 1)` para os pontos de controle `k = 0 … ceil(width / espaçamento) + 1`,
   nessa ordem.
3. Para cada coluna `x`, soma as oitavas. Em cada uma:
   - `i = floor(x / esp)` e `t = (x - i * esp) / esp`;
   - `s = t * t * (3 - 2 * t)`, o *smoothstep*;
   - `valor = a[i] + (a[i + 1] - a[i]) * s`, multiplicado pela amplitude.
4. Normaliza a soma, de `[-somaAmp, somaAmp]`, para `[skyMargin, height - minThickness]` e aplica
   `Math.floor`.
5. Limita a inclinação numa passada da esquerda para a direita:
   `surface[x] = clamp(surface[x], surface[x-1] - maxSlope, surface[x-1] + maxSlope)`.

   Isso já garante a diferença ≤ `maxSlope` entre todos os vizinhos. O design previa uma segunda
   passada da direita para a esquerda, mas ela nunca altera nada e foi removida na T4. O clamp só
   aproxima valores do vizinho, então a faixa `[skyMargin, height - minThickness]` continua
   respeitada.
6. Preenche `cells` de `surface[x]` até `height - 1`.

Os valores padrão (3 px de inclinação, 160 px de espessura) são provisórios. A spec 002 pode
ajustá-los quando definir a inclinação máxima que dá para andar e o nível da água. A pergunta em
aberto sobre a água fica resolvida assim: o design só expõe os parâmetros, e a 002 escolhe os valores.

### `shared/src/terrain/fromRgba.ts`

```ts
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array | Uint8ClampedArray; // RGBA, 4 bytes por pixel
}

/**
 * Sólido onde alfa >= 128. (R3.1, R3.3)
 * RangeError se o tamanho for diferente do esperado ou se data.length !== width * height * 4,
 * com mensagem "esperado 2560x1440, recebido WxH". (R3.2)
 */
export function terrainFromRgba(
  image: RgbaImage,
  expectedWidth?: number,  // padrão MAP_WIDTH
  expectedHeight?: number, // padrão MAP_HEIGHT
): Terrain;
```

### `shared/src/terrain/reference.ts`

```ts
/** Cenário de referência para determinismo: usado nos testes (R5.3) e na tecla V da cena (R5.1). */
export const REFERENCE_SEED: number;
export const REFERENCE_EXPLOSIONS: ReadonlyArray<{ x: number; y: number; radius: number }>;
// ~20 explosões com coordenadas e raios fracionários, incluindo bordas e fora do mapa.

export function runReferenceScenario(): Terrain; // gera com REFERENCE_SEED e aplica as explosões
```

### Cliente

```ts
// client/src/terrain/TerrainView.ts
export class TerrainView {
  constructor(scene: Phaser.Scene, terrain: Terrain);
  /** Recalcula a máscara de grama a partir do terreno atual e desenha todos os blocos. */
  reset(terrain: Terrain): void;
  /** Redesenha só os blocos que intersectam o rect e chama refresh() neles. (R6.2) */
  redrawRect(rect: Rect): void;
  destroy(): void;
}
```

- **Blocos:** 512x512, numa grade de 5x3; a última linha tem 416 px de altura. Cada bloco é um
  `CanvasTexture` com uma `Image` posicionada no mundo.
- **Desenho de um pixel:**
  - vazio → transparente, deixando ver o céu;
  - grama → cor da grama;
  - outro sólido → cor de `palette.fillColor(x, y)`, que tem um padrão leve gerado por um hash
    inteiro de `(x, y)`.
- **Grama (R6.1, R6.3):** a máscara de grama é calculada **uma vez**, no `reset`, a partir do terreno
  inicial. Cada pixel de superfície e os 5 sólidos logo abaixo dele viram grama. As explosões só
  esvaziam pixels e nunca recalculam a máscara, então as bordas expostas aparecem com a cor do
  preenchimento. A máscara (um `Uint8Array`) existe só no cliente, porque é um detalhe visual.
- **Céu (R6.4):** um gradiente vertical do tamanho do mapa, desenhado uma vez numa textura atrás dos
  blocos.
- **`imagePixels.ts`:** desenha a imagem de uma textura carregada num canvas 2D e devolve o
  `getImageData` como `RgbaImage`. O alfa de PNG é preservado exatamente.

### `client/src/scenes/TerrainTestScene.ts` (R7)

- **Registro (R7.1):** só em `import.meta.env.DEV`. A URL `?scene=terrain` abre a cena direto, e a
  `BootScene` mostra a dica "?scene=terrain: teste de terreno". Fora do modo de desenvolvimento, a
  cena nem é registrada.
- **Início:** seed vinda de `?seed=N` ou sorteada no cliente. `Math.random` é permitido no cliente,
  porque só escolhe a seed.
- **Clique esquerdo (R7.2):** `camera.getWorldPoint(pointer.x, pointer.y)`, depois
  `carveCircle(terrain, wx, wy, 40)` e, se o `Rect` voltar, `view.redrawRect`. Também atualiza o hash
  no HUD.
- **Arrasto com o botão direito (R7.3):** move o `scroll` da câmera pelo delta do ponteiro dividido
  pelo zoom. Os limites vêm de `camera.setBounds(0, 0, MAP_WIDTH, MAP_HEIGHT)`. O menu de contexto é
  desativado.
- **Roda do mouse (R7.4):** zoom com fator 1,1 por passo, limitado a `[0,5, 2]`. O 0,5 é o zoom que
  mostra o mapa inteiro, porque 1280/2560 = 720/1440. O `scroll` é ajustado para manter o ponto do
  mundo sob o cursor.
- **Teclas:**
  - **N** gera um novo mapa com seed sorteada (R7.5);
  - **I** carrega o `sample-map.png` (R7.6);
  - **V** roda o cenário de referência, para conferir o hash entre navegadores (R5.1).
- **HUD (R7.7):** texto fixo na tela (`setScrollFactor(0)`) com a origem (`seed 12345`,
  `imagem sample-map` ou `referência`), os FPS (`game.loop.actualFps`, atualizados duas vezes por
  segundo) e o hash. O hash só é recalculado quando o terreno muda, porque custa alguns milissegundos.

### Mapa de exemplo e `tooling/make-sample-map.ts`

- O script desenha uma máscara 2560x1440 com morros, **uma caverna e uma ilha flutuante** (para
  exercitar a R3.3) e grava um PNG RGBA em `client/public/maps/sample-map.png`. O PNG é codificado
  com `node:zlib` e CRC32 próprio, sem dependências.
- O PNG fica versionado, e o script é rodado manualmente com `npm run maps:sample`.
- **Por que PNG e não SVG:** a rasterização de SVG varia entre navegadores, e o PNG tem pixels exatos.
  Isso mantém o mapa por imagem igual no cliente e, no futuro, no servidor.

### ADR-003 e lint

- Fica aceito o [ADR-003](../../decisoes/ADR-003-matematica-deterministica.md): todo o `shared/`
  usa só operações exatas em IEEE-754. Isso responde à primeira pergunta em aberto dos requisitos.
- O bloco `shared-determinism` do `eslint.config.js` ganha:
  - `no-restricted-properties` para `Math.sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`,
    `sinh`, `cosh`, `tanh`, `asinh`, `acosh`, `atanh`, `exp`, `expm1`, `log`, `log1p`, `log2`,
    `log10`, `pow`, `cbrt` e `hypot`;
  - `no-restricted-syntax` para os operadores `**` e `**=`.

  A mensagem aponta para o ADR-003.
- O `tooling/eslint-rules.test.ts` ganha casos para essas regras e um caso que confirma que
  `Math.sqrt`, `Math.floor` e `Math.imul` continuam permitidos.
- O `shared/src/rng.ts` troca `2 ** 32` por `0x100000000`. O valor e o comportamento são os mesmos,
  e os testes de referência do RNG continuam passando.
- A exceção `shared/**/*.bench.ts` entra em `sharedDeterminismExceptions`, desligando
  `no-restricted-globals`, por um motivo documentado: arquivos de medição podem usar `performance`.

## Fluxo de dados

```mermaid
sequenceDiagram
  participant U as Desenvolvedor
  participant S as TerrainTestScene (client)
  participant T as shared/terrain
  participant V as TerrainView (client)
  S->>T: generateTerrain({ seed })
  T-->>S: Terrain
  S->>V: new TerrainView(scene, terrain) → máscara de grama + desenha 15 blocos
  S->>T: terrainHash(terrain) → HUD
  U->>S: clique esquerdo (x, y de tela)
  S->>S: camera.getWorldPoint → (wx, wy)
  S->>T: carveCircle(terrain, wx, wy, 40)
  T-->>S: Rect | null
  S->>V: redrawRect(rect) → blocos tocados: putImageData + refresh
  S->>T: terrainHash(terrain) → HUD
```

Mapa por imagem: a tecla I carrega o `sample-map.png` no loader do Phaser. Depois,
`imagePixels(texture)` devolve um `RgbaImage`, `terrainFromRgba(image)` cria o `Terrain` e
`view.reset(terrain)` o desenha.

## Decisões e alternativas

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| Terreno como dado simples + funções puras | Classe `TerrainMask` (design anterior) | Segue o `CLAUDE.md` (funções puras e dados simples); fácil de serializar e enviar na 005 |
| `Uint8Array`, 1 byte por pixel (3,7 MB) | Bitset (1 bit por pixel, 460 KB) | Mais simples e rápido de consultar; cabe no limite de 4 MB |
| Value noise 1D com smoothstep, em oitavas | Soma de senoides (design anterior); Perlin/Simplex | Senoides usam `Math.sin`, que não é determinístico entre motores. Value noise só usa aritmética básica e o RNG existente |
| Limite de inclinação por clamp numa passada | Rejeitar seeds com paredes; suavizar com média | Determinístico, O(n), e garante o limite para qualquer seed |
| Escavação por teste de distância ao quadrado em cada pixel da faixa | Limites da linha via `Math.sqrt` | Zero dependência de funções de ponto flutuante; O(r²) cabe no orçamento |
| Hash FNV-1a de 32 bits | SHA-256 (`crypto`) | Sem dependência de plataforma (`crypto` é bloqueado no shared), rápido e suficiente para detectar divergência |
| Blocos de 512x512 no cliente | Um único `CanvasTexture` de 2560x1440 | Uma explosão só reenvia os blocos tocados, em vez de 14 MB à GPU; escala para muitas explosões (ataque aéreo) |
| Grama calculada uma vez sobre o terreno inicial | Recalcular a superfície a cada explosão | A R6.3 exige que as bordas novas fiquem sem grama |
| Mapa de exemplo em PNG gerado por script | SVG desenhado à mão; PNG feito num editor | PNG tem pixels exatos em todo navegador; o script deixa o mapa reproduzível e revisável |
| Cena de teste registrada só em DEV, via `?scene=terrain` | Menu de debug; tecla na BootScene | Simples e fica fora do build de produção |
| `**` e funções aproximadas bloqueados no lint (ADR-003) | Só documentar | Mesmo motivo da R4 da 000: a regra precisa ser automática para valer nas specs 002 e 003 |

## Estratégia de testes

**Unidade (Vitest, `shared/src/terrain/`):**
- `terrain.test.ts`:
  - `createTerrain` valida as dimensões;
  - `isSolid` dentro e fora dos limites (R1.2, R1.3), com coordenadas fracionárias e negativas,
    `-0,5` caindo no pixel -1 (R1.4), e `NaN`;
  - `isSurface` no topo do mapa, no meio e abaixo de outro sólido (R1.5);
  - `terrainHash` igual para terrenos iguais e diferente após uma mudança de um pixel (R5.2).
- `carve.test.ts`:
  - em terreno cheio pequeno (por exemplo, 64x64), compara pixel a pixel com uma implementação de
    referência ingênua no próprio teste (R4.1);
  - centro e raio fracionários (R4.2);
  - explosão parcialmente fora, totalmente fora e com raio maior que o mapa (R4.3);
  - erros para raio 0, negativo, `NaN`, `Infinity` e centro não finito (R4.4);
  - o `Rect` é o menor possível (R4.5) e é `null` em área vazia (R4.6).
- `generate.test.ts`:
  - mesma seed dá `cells` idênticos (R2.2) e seeds diferentes dão terrenos diferentes (R2.3);
  - para 50 seeds:
    - nenhuma coluna sólida na faixa do céu (R2.4);
    - toda coluna sólida pelo menos nos últimos `minThickness` px (R2.5);
    - `|surface[x+1] - surface[x]| <= maxSlope` (R2.6);
    - cada coluna é sólida do início da superfície até o fundo (R2.1).
- `fromRgba.test.ts`:
  - limiar de alfa em 127 e 128 (R3.1);
  - tamanho errado e `data` curto lançam erro com a mensagem esperada (R3.2);
  - caverna e ilha preservadas (R3.3).
- `reference.test.ts` (R5.3, R5.1 no Node): hashes congelados para
  `generateTerrain({ seed: REFERENCE_SEED })`, para o resultado de `runReferenceScenario()` e para
  duas outras seeds. O arquivo avisa que mudar esses valores quebra a compatibilidade entre versões.
- `tooling/eslint-rules.test.ts` (ADR-003): cada função proibida e o `**` reprovam em `shared/`;
  `Math.sqrt`, `Math.floor` e `Math.imul` passam.

**Desempenho:**
- `carve.bench.ts`: explosão de raio 100 no mapa completo, rodada com `npm run bench` (`vitest bench`).
  Verificação manual: média abaixo de 1 ms. Fica fora da CI para não ter resultado instável.
- Memória: o teste confere `cells.byteLength === 2560 * 1440`, ou seja, 3,7 MB.

**Manual (cena de teste):**
- Em `?scene=terrain&seed=42`:
  - o terreno tem grama;
  - cada clique abre um buraco instantâneo, com bordas sem grama;
  - a câmera arrasta e dá zoom sem sair do mapa;
  - N troca o mapa e I mostra a caverna e a ilha.
- Clicar uma vez por segundo com o HUD aberto deve manter ≥ 60 FPS no notebook de referência.
- Tecla **V** no Chrome e no Firefox: o hash do HUD deve ser igual ao hash de referência do teste (R5.1).

## Rastreabilidade

| Requisito | Onde é atendido |
|---|---|
| R1.1 | `Terrain` + `MAP_WIDTH`/`MAP_HEIGHT` em `constants.ts` |
| R1.2, R1.3, R1.4 | `isSolid` (floor, fora do mapa = false) |
| R1.5 | `isSurface` |
| R2.1 | `generateTerrain` (uma superfície por coluna, preenchida até o fundo) |
| R2.2, R2.3 | `generateSurface` com `createRng(seed)` e só aritmética básica; `generate.test.ts`, `reference.test.ts` |
| R2.4, R2.5 | normalização para `[skyMargin, height - minThickness]` |
| R2.6 | clamp de inclinação numa passada (`maxSlope`) |
| R3.1, R3.3 | `terrainFromRgba` (alfa ≥ 128, sem restrição de formato) |
| R3.2 | `terrainFromRgba`: validação de tamanho e comprimento, com mensagem |
| R4.1, R4.2 | `carveCircle` (centro do pixel, distância ao quadrado) |
| R4.3 | `carveCircle`: faixa limitada ao mapa |
| R4.4 | `carveCircle`: validação, com `RangeError` |
| R4.5, R4.6 | `carveCircle`: `Rect` mínimo ou `null` |
| R5.1 | ADR-003 + só aritmética exata; `reference.test.ts` (Node) + tecla V (navegadores) |
| R5.2 | `terrainHash` (FNV-1a) |
| R5.3 | `reference.ts` + `reference.test.ts` |
| R5.4 | ADR-003 + regras de lint no bloco `shared-determinism` + testes em `tooling/` |
| R6.1 | `TerrainView`: preenchimento com padrão + máscara de grama |
| R6.2 | `TerrainView.redrawRect` (só os blocos tocados, no mesmo frame do clique) |
| R6.3 | máscara de grama calculada só no `reset` |
| R6.4 | textura de céu atrás dos blocos |
| R7.1 | registro em `import.meta.env.DEV` + `?scene=terrain` |
| R7.2 | clique esquerdo → `getWorldPoint` → `carveCircle(…, 40)` |
| R7.3 | arrasto com o botão direito + `camera.setBounds` |
| R7.4 | roda do mouse: zoom `[0,5, 2]` centrado no cursor |
| R7.5 | tecla N |
| R7.6 | tecla I + `sample-map.png` + `imagePixels` |
| R7.7 | HUD (origem, FPS, hash) |
| RNF determinismo/testes | ADR-003, testes em `shared/src/terrain/` |
| RNF consulta O(1) | `isSolid` = índice direto em `cells` |
| RNF 60 FPS | blocos de 512x512 + redesenho parcial; verificação manual |
| RNF < 1 ms por explosão | algoritmo O(r²) limitado ao mapa; `carve.bench.ts` |
| RNF ≤ 4 MB | `Uint8Array` de 3,7 MB; teste de `byteLength` |
| RNF Node + navegador | `reference.test.ts` + tecla V no Chrome e no Firefox |
