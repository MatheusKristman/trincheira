# Tarefas: Terreno destrutível

**Spec:** 001-terreno-destrutivel
**Status:** Concluído
**Design:** ./design.md

> Cada tarefa deve caber em uma sessão curta, deixar o projeto compilando e ter verificação clara.
> Ao fim de cada tarefa, `npm test` e `npm run lint` devem passar.

- [x] **T1. Regras de lint do ADR-003**
  - O que fazer:
    - No bloco `shared-determinism` do `eslint.config.js`:
      - `no-restricted-properties` para as funções `Math.*` proibidas no ADR-003;
      - `no-restricted-syntax` para `**` e `**=`;
      - mensagem apontando para o ADR-003.
    - Exceção declarada em `sharedDeterminismExceptions` para `shared/**/*.bench.ts`
      (`no-restricted-globals`, com o motivo).
    - `shared/src/rng.ts`: `2 ** 32` → `0x100000000`.
    - Novos casos em `tooling/eslint-rules.test.ts`.
  - Verificação:
    - `npm test` passa, e os testes de referência do RNG continuam iguais.
    - O teste das regras confirma que cada função proibida e o `**` reprovam em `shared/` e passam
      em `client/`.
    - O teste confirma que `Math.sqrt`, `Math.floor` e `Math.imul` passam em `shared/`.
    - O teste confirma que `performance.now()` passa em `shared/src/x.bench.ts` e continua
      reprovando em `shared/src/x.ts`.
    - `npm run lint` passa.
  - Requisitos: R5.4

- [x] **T2. Terreno: dados, consultas e hash**
  - O que fazer:
    - `MAP_WIDTH`/`MAP_HEIGHT` em `constants.ts`.
    - `shared/src/terrain/terrain.ts`: `Terrain`, `Rect`, `createTerrain`, `isSolid`, `isSurface`
      e `terrainHash` (FNV-1a).
    - Exportar pelo `index.ts`.
    - `terrain.test.ts`.
  - Verificação:
    - `npm test` passa, cobrindo:
      - pontos dentro e fora dos limites;
      - coordenadas fracionárias e negativas (`-0,5` cai no pixel -1, que fica fora do mapa);
      - `NaN`;
      - `isSurface` no topo do mapa, no meio e abaixo de outro sólido;
      - o hash igual para terrenos iguais e diferente após mudar um pixel;
      - `createTerrain` rejeitando dimensões inválidas;
      - `cells.byteLength === 2560 * 1440` para o mapa padrão.
  - Requisitos: R1.1, R1.2, R1.3, R1.4, R1.5, R5.2, RNF (consulta O(1), ≤ 4 MB)

- [x] **T3. Destruição: `carveCircle`**
  - O que fazer:
    - `shared/src/terrain/carve.ts` conforme o design: faixa limitada ao mapa, teste de distância ao
      quadrado a partir do centro do pixel, `Rect` mínimo ou `null`, validação com `RangeError`.
    - `carve.test.ts`.
  - Verificação: `npm test` passa, cobrindo:
    - comparação pixel a pixel com uma implementação ingênua em terreno de 64x64, com centros e raios
      fracionários;
    - explosão parcialmente fora, totalmente fora e com raio maior que o mapa;
    - erros para raio 0, negativo, `NaN` e `Infinity`, e para centro não finito;
    - o `Rect` mínimo exato;
    - `null` em área já vazia e na segunda explosão no mesmo ponto.
  - Requisitos: R4.1, R4.2, R4.3, R4.4, R4.5, R4.6

- [x] **T4. Geração procedural por seed**
  - O que fazer:
    - `shared/src/terrain/generate.ts`: `TerrainGenOptions`, `generateSurface` (value noise com 5
      oitavas, smoothstep, normalização e clamp de inclinação) e `generateTerrain`.
      Seguir a ordem de sorteios do design.
    - `generate.test.ts`.
  - Verificação: `npm test` passa, cobrindo:
    - mesma seed gera `cells` idênticos;
    - seeds diferentes geram terrenos diferentes;
    - para 50 seeds:
      - céu vazio;
      - espessura mínima no fundo;
      - inclinação ≤ `maxSlope`;
      - cada coluna sólida da superfície até o fundo;
    - opções customizadas (mapa pequeno e outra margem) respeitadas.
  - Requisitos: R2.1, R2.2, R2.3, R2.4, R2.5, R2.6

- [x] **T5. Terreno a partir de imagem RGBA**
  - O que fazer:
    - `shared/src/terrain/fromRgba.ts`: `RgbaImage` e `terrainFromRgba` com tamanho esperado padrão
      2560x1440 e mensagem de erro com o tamanho esperado e o recebido.
    - `fromRgba.test.ts`.
  - Verificação: `npm test` passa, cobrindo:
    - alfa 127 vazio e 128 sólido;
    - aceita `Uint8Array` e `Uint8ClampedArray`;
    - tamanho errado e `data` curto lançam erro com a mensagem esperada;
    - imagem pequena com caverna e ilha preservadas.
  - Requisitos: R3.1, R3.2, R3.3

- [x] **T6. Cenário de referência, hashes congelados e medição**
  - O que fazer:
    - `shared/src/terrain/reference.ts` (`REFERENCE_SEED`, ~20 `REFERENCE_EXPLOSIONS` com valores
      fracionários, bordas e fora do mapa, e `runReferenceScenario`).
    - `reference.test.ts` com hashes congelados: mapa da seed de referência, cenário completo e
      mais duas seeds. Incluir o comentário de aviso.
    - `carve.bench.ts` (raio 100 no mapa completo) e o script `bench` (`vitest bench --run`).
  - Verificação:
    - `npm test` passa.
    - Mudar temporariamente uma oitava da geração faz o teste de referência falhar (depois, reverter).
    - `npm run bench` mostra média abaixo de 1 ms para a explosão de raio 100.
    - `npm run lint` passa, sem reclamar do `.bench.ts`.
  - Requisitos: R5.1 (Node), R5.3, RNF (< 1 ms)

- [x] **T7. Renderização do terreno e cena de teste mínima**
  - O que fazer:
    - `client/src/terrain/palette.ts` (preenchimento com padrão por hash inteiro, grama, gradiente do
      céu).
    - `client/src/terrain/TerrainView.ts` com blocos de 512x512, máscara de grama calculada no `reset`
      e `redrawRect`.
    - `TerrainTestScene` registrada só em `import.meta.env.DEV` e aberta por `?scene=terrain`, com
      `?seed=N` opcional e seed sorteada caso contrário. Ela mostra o mapa e um HUD com a seed e o hash.
    - Dica na `BootScene`.
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - `?scene=terrain&seed=42` mostra céu, terreno texturizado e grama acompanhando o relevo;
      - o hash do HUD é igual ao do teste para a seed 42 (se ela estiver entre as seeds de referência,
        ou conferir com o `terrainHash` no Node);
      - sem `?scene=terrain`, a `BootScene` continua como antes, mostrando a dica.
  - Requisitos: R6.1, R6.4, R7.1, R7.7 (seed e hash)

- [x] **T8. Explosão por clique e câmera**
  - O que fazer: na `TerrainTestScene`:
    - clique esquerdo → `getWorldPoint` → `carveCircle(…, 40)` → `view.redrawRect` → hash no HUD;
    - arrasto com o botão direito com `camera.setBounds` e menu de contexto desativado;
    - roda do mouse com zoom de 0,5 a 2, centrado no cursor.
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - cada clique abre um buraco instantâneo exatamente sob o cursor, também com zoom e câmera
        deslocada;
      - as bordas novas aparecem sem grama;
      - o hash muda a cada buraco novo e não muda ao clicar no céu;
      - arrastar não mostra área fora do mapa;
      - o zoom mínimo mostra o mapa inteiro e o máximo é 2x;
      - o ponto sob o cursor fica parado durante o zoom.
  - Requisitos: R6.2, R6.3, R7.2, R7.3, R7.4

- [x] **T9. Troca de mapa, cenário de referência e FPS**
  - O que fazer: na `TerrainTestScene`:
    - tecla N (nova seed);
    - tecla V (`runReferenceScenario`);
    - FPS no HUD, atualizado duas vezes por segundo;
    - a origem do mapa no HUD (`seed N`, `referência`).
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - **Manual:**
      - N troca o relevo e a seed exibida;
      - V mostra o hash igual ao congelado em `reference.test.ts`, no **Chrome e no Firefox**;
      - clicando uma vez por segundo no mapa completo, o HUD mostra ≥ 60 FPS no notebook de
        referência (GPU integrada).
  - Requisitos: R5.1 (navegadores), R7.5, R7.7, RNF (60 FPS, Node + navegador)
  - Verificado em 2026-11-27, no Chromium headless: V mostra `6ec8dcde`, igual ao hash de
    referência; N troca a seed e o relevo.
  - Verificado pelo usuário, na máquina dele: o hash de V no Firefox é `6ec8dcde` e a cena mantém
    60 FPS clicando uma vez por segundo. O Chromium headless renderiza por software e não serve para
    medir FPS.

- [x] **T10. Mapa de exemplo por imagem**
  - O que fazer:
    - `tooling/make-sample-map.ts`: desenha uma máscara 2560x1440 com morros, uma caverna e uma ilha
      flutuante, e grava o PNG RGBA com `node:zlib` e CRC32 próprio.
    - Script `maps:sample`.
    - `client/public/maps/sample-map.png` versionado.
    - `client/src/terrain/imagePixels.ts`.
    - Tecla I na cena, com a origem `imagem sample-map` no HUD.
  - Verificação:
    - `npm test` e `npm run lint` passam.
    - `npm run maps:sample` gera um PNG que abre num visualizador de imagens.
    - **Manual:**
      - a tecla I mostra a caverna e a ilha, com grama só nas superfícies originais;
      - explosões funcionam no mapa por imagem;
      - o hash do mapa por imagem é igual no Chrome e no Firefox.
  - Requisitos: R3.1, R3.3 (no cliente), R7.6
  - Verificado em 2026-11-27, no Chromium headless: I mostra `hash: 25f447ab`, igual ao calculado
    no Node pelo `npm run maps:sample`; a caverna e as ilhas aparecem; explosões na ilha e no teto
    da caverna abrem buracos sem grama.
  - **Pendente, na máquina do usuário:** conferir no Firefox se I também mostra `25f447ab`.

## Cobertura dos critérios de aceite

| Requisito | Tarefas |
|---|---|
| R1.1–R1.5 | T2 |
| R2.1–R2.6 | T4 |
| R3.1–R3.3 | T5 (lógica), T10 (cliente) |
| R4.1–R4.6 | T3 |
| R5.1 | T6 (Node), T9 (navegadores) |
| R5.2 | T2 |
| R5.3 | T6 |
| R5.4 | T1 |
| R6.1, R6.4 | T7 |
| R6.2, R6.3 | T8 |
| R7.1 | T7 |
| R7.2–R7.4 | T8 |
| R7.5 | T9 |
| R7.6 | T10 |
| R7.7 | T7 (seed e hash), T9 (FPS e origem) |
| RNF determinismo e testes | T1–T6 |
| RNF consulta O(1), ≤ 4 MB | T2 |
| RNF < 1 ms por explosão | T6 |
| RNF 60 FPS | T9 |
| RNF Node + navegador | T6, T9, T10 |
