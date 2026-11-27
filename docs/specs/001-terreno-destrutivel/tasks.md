# Tarefas: Terreno destrutível

**Spec:** 001-terreno-destrutivel
**Status:** Rascunho
**Design:** ./design.md

- [ ] **T1. TerrainMask: dados e consultas**
  - O que fazer: classe `TerrainMask` com construtor, `isSolid`, `setSolid`, `isSurface` e testes.
  - Verificação: testes de limites e arredondamento passam.
  - Requisitos: R1.1–R1.4

- [ ] **T2. Escavação de círculo**
  - O que fazer: `carveCircle` retornando o `Rect` afetado (ou `null`), com testes.
  - Verificação: testes de raio, borda do mapa e área vazia passam.
  - Requisitos: R3.1–R3.3

- [ ] **T3. Geração procedural com seed**
  - O que fazer: `generateTerrain` com soma de senoides usando `createRng`; testes de determinismo e margem de céu.
  - Verificação: testes passam.
  - Requisitos: R2.1–R2.3

- [ ] **T4. Terreno a partir de imagem**
  - O que fazer: `terrainFromAlpha` com limiar configurável e testes.
  - Verificação: testes passam.
  - Requisitos: R2.4

- [ ] **T5. TerrainRenderer no cliente**
  - O que fazer: `TerrainRenderer` com `redrawAll` e `redrawRect` usando `CanvasTexture`; textura de preenchimento e cor de grama provisórias (podem ser geradas por código).
  - Verificação: terreno aparece na tela.
  - Requisitos: R4.1, R4.2

- [ ] **T6. Cena de teste com explosões por clique**
  - O que fazer: `TerrainTestScene` com mapa 2560x1440, câmera arrastável (botão direito) e clique esquerdo criando explosão de raio 40; exibir FPS.
  - Verificação: buracos aparecem no mesmo frame; FPS ≥ 60 clicando 1x por segundo.
  - Requisitos: R4.3, R4.4
