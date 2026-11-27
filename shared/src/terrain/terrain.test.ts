import { describe, expect, it } from 'vitest';
import { MAP_HEIGHT, MAP_WIDTH } from '../constants.ts';
import { SOLID, createTerrain, isSolid, isSurface, terrainHash, type Terrain } from './terrain.ts';

function setCell(terrain: Terrain, x: number, y: number): void {
  terrain.cells[y * terrain.width + x] = SOLID;
}

describe('createTerrain (R1.1)', () => {
  it('cria um terreno vazio com as dimensões pedidas', () => {
    const t = createTerrain(4, 3);
    expect(t.width).toBe(4);
    expect(t.height).toBe(3);
    expect(t.cells.length).toBe(12);
    expect(t.cells.every((c) => c === 0)).toBe(true);
  });

  it('usa 1 byte por pixel no mapa padrão (≤ 4 MB)', () => {
    const t = createTerrain(MAP_WIDTH, MAP_HEIGHT);
    expect(t.cells.byteLength).toBe(2560 * 1440);
    expect(t.cells.byteLength).toBeLessThanOrEqual(4 * 1024 * 1024);
  });

  it('lança RangeError para dimensões inválidas', () => {
    for (const [w, h] of [
      [0, 1],
      [1, 0],
      [-1, 5],
      [1.5, 2],
      [Number.NaN, 2],
    ] as const) {
      expect(() => createTerrain(w, h)).toThrow(RangeError);
    }
  });
});

describe('isSolid', () => {
  const t = createTerrain(4, 3);
  setCell(t, 1, 1);

  it('informa se um pixel dentro do mapa é sólido (R1.2)', () => {
    expect(isSolid(t, 1, 1)).toBe(true);
    expect(isSolid(t, 0, 0)).toBe(false);
    expect(isSolid(t, 2, 1)).toBe(false);
  });

  it('trata pontos fora do mapa como vazios (R1.3)', () => {
    const full = createTerrain(2, 2);
    full.cells.fill(SOLID);
    for (const [x, y] of [
      [-1, 0],
      [0, -1],
      [2, 0],
      [0, 2],
      [100, 100],
    ] as const) {
      expect(isSolid(full, x, y)).toBe(false);
    }
  });

  it('usa o pixel que contém o ponto para coordenadas não inteiras (R1.4)', () => {
    expect(isSolid(t, 1.0, 1.0)).toBe(true);
    expect(isSolid(t, 1.99, 1.99)).toBe(true);
    expect(isSolid(t, 2.0, 1.5)).toBe(false);
    expect(isSolid(t, 0.999, 1.5)).toBe(false);
  });

  it('coloca -0,5 no pixel -1 (fora do mapa)', () => {
    const full = createTerrain(2, 2);
    full.cells.fill(SOLID);
    expect(isSolid(full, -0.5, 0)).toBe(false);
    expect(isSolid(full, 0, -0.5)).toBe(false);
    expect(isSolid(full, -0, 0)).toBe(true);
  });

  it('trata coordenadas não finitas como vazio', () => {
    const full = createTerrain(2, 2);
    full.cells.fill(SOLID);
    expect(isSolid(full, Number.NaN, 0)).toBe(false);
    expect(isSolid(full, 0, Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe('isSurface (R1.5)', () => {
  // Coluna 0: sólida nas linhas 0..2 (topo do mapa). Coluna 1: sólida nas linhas 1..2.
  const t = createTerrain(3, 3);
  for (const [x, y] of [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 1],
    [1, 2],
  ] as const) {
    setCell(t, x, y);
  }

  it('considera o topo do mapa como vazio acima', () => {
    expect(isSurface(t, 0, 0)).toBe(true);
  });

  it('reconhece a superfície no meio do mapa', () => {
    expect(isSurface(t, 1, 1)).toBe(true);
    expect(isSurface(t, 1.5, 1.9)).toBe(true);
  });

  it('não considera superfície um sólido abaixo de outro sólido', () => {
    expect(isSurface(t, 0, 1)).toBe(false);
    expect(isSurface(t, 1, 2)).toBe(false);
  });

  it('não considera superfície um pixel vazio ou fora do mapa', () => {
    expect(isSurface(t, 2, 0)).toBe(false);
    expect(isSurface(t, -1, 0)).toBe(false);
    expect(isSurface(t, Number.NaN, 0)).toBe(false);
  });
});

describe('terrainHash (R5.2)', () => {
  it('é igual para terrenos iguais e tem 8 dígitos hex', () => {
    const a = createTerrain(16, 8);
    const b = createTerrain(16, 8);
    setCell(a, 3, 4);
    setCell(b, 3, 4);
    expect(terrainHash(a)).toBe(terrainHash(b));
    expect(terrainHash(a)).toMatch(/^[0-9a-f]{8}$/);
  });

  it('muda quando um único pixel muda', () => {
    const t = createTerrain(16, 8);
    const before = terrainHash(t);
    setCell(t, 15, 7);
    expect(terrainHash(t)).not.toBe(before);
  });

  it('distingue dimensões diferentes com o mesmo número de pixels', () => {
    expect(terrainHash(createTerrain(4, 2))).not.toBe(terrainHash(createTerrain(2, 4)));
  });

  it('segue o FNV-1a de referência', () => {
    // Valor calculado à mão: FNV-1a de [01 00 00 00, 01 00 00 00, 00] (1x1, vazio).
    expect(terrainHash(createTerrain(1, 1))).toBe(referenceFnv([1, 0, 0, 0, 1, 0, 0, 0, 0]));
  });
});

/** FNV-1a ingênuo, com BigInt, para conferir a implementação. */
function referenceFnv(bytes: number[]): string {
  let h = 0x811c9dc5n;
  for (const b of bytes) {
    h ^= BigInt(b);
    h = (h * 0x01000193n) % 0x100000000n;
  }
  return h.toString(16).padStart(8, '0');
}
