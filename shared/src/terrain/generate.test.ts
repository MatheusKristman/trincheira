import { describe, expect, it } from 'vitest';
import { MAP_HEIGHT, MAP_WIDTH } from '../constants.ts';
import { generateSurface, generateTerrain, type TerrainGenOptions } from './generate.ts';
import { SOLID, isSolid, terrainHash, type Terrain } from './terrain.ts';

const SEEDS = Array.from({ length: 50 }, (_, i) => i * 7919 + 1);

function checkSurface(surface: Int32Array, top: number, bottom: number, maxSlope: number): void {
  for (let x = 0; x < surface.length; x++) {
    const y = surface[x] ?? -1;
    expect(y).toBeGreaterThanOrEqual(top);
    expect(y).toBeLessThanOrEqual(bottom);
    if (x > 0) expect(Math.abs(y - (surface[x - 1] ?? 0))).toBeLessThanOrEqual(maxSlope);
  }
}

/** Cada coluna: vazia acima da superfície, sólida dela até o fundo. (R2.1) */
function checkColumns(t: Terrain, surface: Int32Array): void {
  for (let x = 0; x < t.width; x++) {
    const s = surface[x] ?? 0;
    for (let y = 0; y < t.height; y++) {
      const expected = y >= s ? SOLID : 0;
      if (t.cells[y * t.width + x] !== expected) {
        throw new Error(`coluna ${x}, linha ${y}: esperado ${expected} (superfície ${s})`);
      }
    }
  }
}

describe('generateTerrain', () => {
  it('gera o mapa padrão 2560x1440', () => {
    const t = generateTerrain({ seed: 1 });
    expect(t.width).toBe(MAP_WIDTH);
    expect(t.height).toBe(MAP_HEIGHT);
  });

  it('gera exatamente o mesmo terreno para a mesma seed (R2.2)', () => {
    const a = generateTerrain({ seed: 12345 });
    const b = generateTerrain({ seed: 12345 });
    expect(a.cells).toEqual(b.cells);
    expect(terrainHash(a)).toBe(terrainHash(b));
  });

  it('gera terrenos diferentes para seeds diferentes (R2.3)', () => {
    const hashes = new Set(SEEDS.map((seed) => terrainHash(generateTerrain({ seed }))));
    expect(hashes.size).toBe(SEEDS.length);
  });

  it('respeita céu, espessura mínima e inclinação em 50 seeds (R2.4, R2.5, R2.6)', () => {
    for (const seed of SEEDS) {
      checkSurface(generateSurface({ seed }), 360, MAP_HEIGHT - 160, 3);
    }
  });

  it('preenche cada coluna da superfície até o fundo, sem cavernas (R2.1)', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const t = generateTerrain({ seed });
      checkColumns(t, generateSurface({ seed }));
      // Céu vazio e fundo sólido, conferidos pela API pública.
      expect(isSolid(t, 1280, 359)).toBe(false);
      expect(isSolid(t, 1280, MAP_HEIGHT - 1)).toBe(true);
    }
  });

  it('tem relevo variado (não é uma reta)', () => {
    const surface = generateSurface({ seed: 99 });
    const min = Math.min(...surface);
    const max = Math.max(...surface);
    expect(max - min).toBeGreaterThan(100);
  });

  it('respeita opções customizadas', () => {
    const options: TerrainGenOptions = {
      seed: 5,
      width: 300,
      height: 200,
      skyMargin: 20,
      minThickness: 30,
      maxSlope: 1,
    };
    const t = generateTerrain(options);
    expect([t.width, t.height]).toEqual([300, 200]);
    const surface = generateSurface(options);
    checkSurface(surface, 20, 170, 1);
    checkColumns(t, surface);
  });

  it('lança RangeError para opções inválidas', () => {
    const invalid: TerrainGenOptions[] = [
      { seed: 1.5 },
      { seed: 1, width: 0 },
      { seed: 1, height: -10 },
      { seed: 1, width: 10.5 },
      { seed: 1, skyMargin: -1 },
      { seed: 1, minThickness: 0 },
      { seed: 1, maxSlope: 0 },
      { seed: 1, height: 100, skyMargin: 50, minThickness: 60 },
    ];
    for (const options of invalid) {
      expect(() => generateTerrain(options), JSON.stringify(options)).toThrow(RangeError);
    }
  });
});
