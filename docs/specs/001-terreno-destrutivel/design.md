# Design: Terreno destrutível

**Spec:** 001-terreno-destrutivel
**Status:** Em revisão
**Requisitos:** ./requirements.md

## Visão geral

`shared/` guarda o terreno como `Uint8Array` (1 = sólido, 0 = vazio), com geração por seed e
operação de "escavar círculo". O cliente mantém um `CanvasTexture` do Phaser sincronizado com a
máscara: na carga desenha tudo; a cada alteração redesenha só o retângulo afetado.

## Arquitetura

```
shared/src/terrain/
  TerrainMask.ts        # dados + consultas + escavação
  generateTerrain.ts    # geração procedural por seed
  fromAlpha.ts          # criação a partir de dados RGBA
  *.test.ts
client/src/terrain/
  TerrainRenderer.ts    # máscara -> CanvasTexture
client/src/scenes/
  TerrainTestScene.ts   # cena de teste: clique = explosão
```

## Módulos e interfaces

```ts
// shared
export interface Rect { x: number; y: number; width: number; height: number; }

export class TerrainMask {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number, data?: Uint8Array);
  isSolid(x: number, y: number): boolean;            // fora do mapa = false
  setSolid(x: number, y: number, solid: boolean): void;
  carveCircle(cx: number, cy: number, radius: number): Rect | null; // null se nada mudou
  isSurface(x: number, y: number): boolean;          // sólido com vazio logo acima (para grama)
}

export interface TerrainGenOptions {
  width: number;
  height: number;
  seed: number;
  skyMargin?: number;   // padrão: 25% da altura
  roughness?: number;   // padrão: 0.5
}
export function generateTerrain(opts: TerrainGenOptions): TerrainMask;

export function terrainFromAlpha(
  width: number, height: number, rgba: Uint8ClampedArray, threshold?: number // padrão 128
): TerrainMask;
```

```ts
// client
export class TerrainRenderer {
  constructor(scene: Phaser.Scene, mask: TerrainMask, fillTextureKey: string);
  redrawAll(): void;
  redrawRect(rect: Rect): void;
}
```

## Fluxo de dados

1. A cena cria `generateTerrain({ width: 2560, height: 1440, seed })`.
2. `TerrainRenderer` cria um `CanvasTexture` do tamanho do mapa e chama `redrawAll()`:
   para cada pixel sólido copia a cor da textura de preenchimento; se `isSurface` (até 6 px de profundidade), usa a cor da grama; vazio = transparente.
3. Clique (modo teste) → `mask.carveCircle(x, y, 40)` → retorna `Rect` → `renderer.redrawRect(rect)`.
4. A escrita usa `ImageData` da região e `putImageData`, seguido de `texture.refresh()`.

## Geração procedural

Altura da superfície por coluna = soma de 3 a 4 senoides com frequência, fase e amplitude sorteadas
pelo RNG com seed (oitavas, com amplitude caindo pela metade a cada uma), normalizada entre
`skyMargin` e 90% da altura. Simples, contínua e determinística. Ruído Perlin fica como melhoria futura.

## Decisões e alternativas

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| `Uint8Array` 1 byte por pixel | Bitset (1 bit por pixel) | Mais simples; 2560x1440 ≈ 3,7 MB é aceitável |
| Redesenho por retângulo | Redesenhar o mapa inteiro | Desempenho (R4.4) |
| `CanvasTexture` | Máscara de geometria / shader | Mais simples e suficiente para 2D |
| Soma de senoides | Perlin/Simplex | Zero dependências; trocável depois |

## Estratégia de testes

Vitest (`shared/`):
- `isSolid` fora dos limites retorna `false`; coordenadas fracionadas são arredondadas.
- `carveCircle` esvazia pixels dentro do raio e preserva os de fora; retorna o `Rect` correto; borda do mapa não quebra; retorna `null` em área já vazia.
- `generateTerrain` com mesma seed gera arrays idênticos; seeds diferentes geram arrays diferentes; nenhuma coluna sólida acima de `skyMargin`.
- `terrainFromAlpha` respeita o limiar.

Manual: cena de teste com cliques, medir FPS com o contador do Phaser.

## Rastreabilidade

| Requisito | Onde é atendido |
|---|---|
| R1 | `TerrainMask.isSolid` |
| R2 | `generateTerrain`, `terrainFromAlpha` |
| R3 | `TerrainMask.carveCircle` |
| R4 | `TerrainRenderer`, `TerrainTestScene` |
