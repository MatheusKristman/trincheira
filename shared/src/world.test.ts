import { describe, expect, it } from 'vitest';
import { MAP_HEIGHT } from './constants.ts';
import { DEFAULT_MIN_THICKNESS, generateSurface } from './terrain/generate.ts';
import { createTerrain } from './terrain/terrain.ts';
import { DEFAULT_WATER_LEVEL, waterY, type World } from './world.ts';

const SEEDS = Array.from({ length: 50 }, (_, i) => i * 7919 + 1);

describe('waterY', () => {
  it('fica a waterLevel px do fundo com o nível padrão (R7.1)', () => {
    const world: World = {
      terrain: createTerrain(10, MAP_HEIGHT),
      waterLevel: DEFAULT_WATER_LEVEL,
    };
    expect(waterY(world)).toBe(MAP_HEIGHT - DEFAULT_WATER_LEVEL);
    expect(waterY(world)).toBe(1340);
  });

  it('acompanha um nível configurado por partida (R7.1)', () => {
    const world: World = { terrain: createTerrain(10, 200), waterLevel: 35 };
    expect(waterY(world)).toBe(165);
  });
});

describe('água padrão x mapas gerados (R7.4)', () => {
  it('a espessura mínima do terreno é maior que o nível de água padrão', () => {
    expect(DEFAULT_MIN_THICKNESS).toBeGreaterThan(DEFAULT_WATER_LEVEL);
  });

  it('toda a superfície gerada fica acima da água padrão em 50 seeds', () => {
    const line = MAP_HEIGHT - DEFAULT_WATER_LEVEL;
    for (const seed of SEEDS) {
      const surface = generateSurface({ seed });
      let lowest = 0;
      for (const y of surface) lowest = Math.max(lowest, y);
      // surface[x] é a primeira linha sólida; acima da água = antes de waterY.
      expect(lowest, `seed ${seed}`).toBeLessThan(line);
    }
  });
});
