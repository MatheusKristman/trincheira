import { carveCircle } from './carve.ts';
import { generateTerrain } from './generate.ts';
import type { Terrain } from './terrain.ts';

/**
 * Cenário de referência para verificar o determinismo (R5.1, R5.3): gera o mapa da seed de
 * referência e aplica uma sequência fixa de explosões. Usado nos testes (hash congelado) e na
 * tecla V da cena de teste, para comparar o hash entre navegadores.
 *
 * Não altere estes valores: os hashes de referência dos testes dependem deles.
 */
export const REFERENCE_SEED = 20261127;

export interface ReferenceExplosion {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export const REFERENCE_EXPLOSIONS: readonly ReferenceExplosion[] = [
  // Na superfície e logo abaixo, com coordenadas e raios fracionários.
  { x: 1280.5, y: 720.25, radius: 40 },
  { x: 1301.75, y: 735.5, radius: 33.3 },
  { x: 400.125, y: 900.875, radius: 72.6 },
  { x: 2100.4, y: 640.6, radius: 18.75 },
  { x: 850.9, y: 1100.1, radius: 99.99 },
  { x: 1650.33, y: 980.66, radius: 55.5 },
  // Sobrepostas: a segunda reabre área já parcialmente vazia.
  { x: 1000, y: 800, radius: 60 },
  { x: 1030.5, y: 812.5, radius: 60 },
  { x: 1000, y: 800, radius: 20 },
  // Bordas do mapa: parcialmente fora.
  { x: 0.5, y: 1000.5, radius: 45 },
  { x: 2559.5, y: 700, radius: 64.25 },
  { x: 1500, y: 1439.9, radius: 80 },
  { x: -20.5, y: 1200, radius: 30.5 },
  { x: 2580, y: 1400.25, radius: 41 },
  // Totalmente fora do mapa e no céu: não alteram nada.
  { x: -500, y: 300, radius: 100 },
  { x: 1280, y: -400, radius: 120 },
  { x: 1280, y: 100.5, radius: 50 },
  // Pequenas e grandes.
  { x: 640.49, y: 950.51, radius: 0.75 },
  { x: 1900.01, y: 1050.99, radius: 1.5 },
  { x: 1800, y: 1200, radius: 180.5 },
];

/** Gera o mapa da seed de referência e aplica todas as explosões, em ordem. */
export function runReferenceScenario(): Terrain {
  const terrain = generateTerrain({ seed: REFERENCE_SEED });
  for (const { x, y, radius } of REFERENCE_EXPLOSIONS) {
    carveCircle(terrain, x, y, radius);
  }
  return terrain;
}
