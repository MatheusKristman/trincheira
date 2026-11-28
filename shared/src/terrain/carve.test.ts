import { describe, expect, it } from 'vitest';
import { createRng } from '../rng.ts';
import { carveCircle } from './carve.ts';
import { SOLID, createTerrain, type Rect, type Terrain } from './terrain.ts';

function fullTerrain(width: number, height: number): Terrain {
  const t = createTerrain(width, height);
  t.cells.fill(SOLID);
  return t;
}

/** Implementação ingênua: percorre o mapa inteiro com a definição da R4.1. */
function naiveCarve(t: Terrain, cx: number, cy: number, r: number): void {
  for (let y = 0; y < t.height; y++) {
    for (let x = 0; x < t.width; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) t.cells[y * t.width + x] = 0;
    }
  }
}

/** Menor retângulo com os pixels diferentes entre dois estados, ou null. */
function diffRect(before: Uint8Array, after: Terrain): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (let i = 0; i < before.length; i++) {
    if (before[i] === after.cells[i]) continue;
    const x = i % after.width;
    const y = Math.floor(i / after.width);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

describe('carveCircle', () => {
  it('esvazia exatamente os pixels com centro a distância <= raio (R4.1, R4.2)', () => {
    const rng = createRng(2026);
    for (let i = 0; i < 200; i++) {
      const cx = rng.range(-10, 74);
      const cy = rng.range(-10, 74);
      const r = rng.range(0.1, 30);
      const actual = fullTerrain(64, 64);
      const expected = fullTerrain(64, 64);
      // Pré-esburaca os dois igualmente, para testar também terreno parcialmente vazio.
      naiveCarve(actual, 32, 32, 6);
      naiveCarve(expected, 32, 32, 6);

      carveCircle(actual, cx, cy, r);
      naiveCarve(expected, cx, cy, r);
      expect(actual.cells, `cx=${cx} cy=${cy} r=${r}`).toEqual(expected.cells);
    }
  });

  it('inclui o pixel cujo centro fica exatamente na borda do círculo', () => {
    const t = fullTerrain(10, 10);
    // Centro do pixel (5, 2) é (5.5, 2.5): distância 3 de (5.5, 5.5).
    carveCircle(t, 5.5, 5.5, 3);
    expect(t.cells[2 * 10 + 5]).toBe(0);
    expect(t.cells[1 * 10 + 5]).toBe(SOLID);
  });

  it('explosão pequena entre centros de pixels não altera nada', () => {
    const t = fullTerrain(10, 10);
    expect(carveCircle(t, 5, 5, 0.5)).toBeNull();
    expect(t.cells.every((c) => c === SOLID)).toBe(true);
  });

  it('altera só pixels dentro do mapa quando parcialmente fora (R4.3)', () => {
    const t = fullTerrain(20, 20);
    const expected = fullTerrain(20, 20);
    const rect = carveCircle(t, -3, 18.5, 8);
    naiveCarve(expected, -3, 18.5, 8);
    expect(t.cells).toEqual(expected.cells);
    expect(rect).toEqual({ x: 0, y: 11, width: 5, height: 9 });
  });

  it('não altera nada nem lança erro quando totalmente fora (R4.3)', () => {
    const t = fullTerrain(20, 20);
    for (const [cx, cy] of [
      [-50, 10],
      [10, -50],
      [70, 10],
      [10, 1e12],
    ] as const) {
      expect(carveCircle(t, cx, cy, 10)).toBeNull();
    }
    expect(t.cells.every((c) => c === SOLID)).toBe(true);
  });

  it('esvazia o mapa inteiro com raio maior que o mapa', () => {
    const t = fullTerrain(20, 10);
    expect(carveCircle(t, 10, 5, 1e9)).toEqual({ x: 0, y: 0, width: 20, height: 10 });
    expect(t.cells.every((c) => c === 0)).toBe(true);
  });

  it('lança RangeError para raio ou centro inválidos (R4.4)', () => {
    const t = fullTerrain(10, 10);
    for (const r of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => carveCircle(t, 5, 5, r)).toThrow(RangeError);
    }
    for (const [cx, cy] of [
      [Number.NaN, 5],
      [5, Number.NaN],
      [Number.POSITIVE_INFINITY, 5],
      [5, Number.NEGATIVE_INFINITY],
    ] as const) {
      expect(() => carveCircle(t, cx, cy, 3)).toThrow(RangeError);
    }
    expect(t.cells.every((c) => c === SOLID)).toBe(true);
  });

  it('devolve o menor retângulo com os pixels alterados (R4.5)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 100; i++) {
      const t = fullTerrain(48, 32);
      naiveCarve(t, rng.range(0, 48), rng.range(0, 32), rng.range(1, 12));
      const before = t.cells.slice();
      const rect = carveCircle(t, rng.range(-5, 53), rng.range(-5, 37), rng.range(0.5, 15));
      expect(rect).toEqual(diffRect(before, t));
    }
  });

  it('informa que nada mudou em área já vazia (R4.6)', () => {
    const t = fullTerrain(30, 30);
    expect(carveCircle(t, 15, 15, 5)).not.toBeNull();
    expect(carveCircle(t, 15, 15, 5)).toBeNull();
    expect(carveCircle(t, 15.3, 14.8, 4)).toBeNull();
    expect(carveCircle(createTerrain(30, 30), 15, 15, 5)).toBeNull();
  });
});
