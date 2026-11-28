import type { Terrain } from './terrain/terrain.ts';

/**
 * Mundo da simulação: o terreno e o nível de água da partida.
 * A água é uma linha horizontal: plana, e na spec 004 só sobe. (R7.1)
 */

/** Nível de água padrão, em px a partir do fundo do mapa. (R7.1) */
export const DEFAULT_WATER_LEVEL = 100;

/** Contexto da simulação: o terreno e o nível de água da partida. */
export interface World {
  readonly terrain: Terrain;
  /** Altura da água a partir do fundo, em px. */
  readonly waterLevel: number;
}

/** Linha da água em coordenadas do mapa: y >= waterY é água. */
export function waterY(world: World): number {
  return world.terrain.height - world.waterLevel;
}
