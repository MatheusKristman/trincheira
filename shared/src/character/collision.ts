import { SOLID, type Terrain } from '../terrain/terrain.ts';
import { CHARACTER_HEIGHT, CHARACTER_WIDTH } from './constants.ts';

/**
 * Colisão da caixa do personagem contra o terreno, pixel a pixel. (R1.2)
 *
 * Com os pés em (x, y), a caixa ocupa as colunas floor(x - W/2) até floor(x - W/2) + W - 1 e as
 * linhas floor(y) - H até floor(y) - 1. Pixels fora do mapa são vazios, como na spec 001.
 */

// Cópias locais: no Vitest, ler exportações de outro módulo dentro de laços quentes custa caro.
const W = CHARACTER_WIDTH;
const H = CHARACTER_HEIGHT;
const HALF_W = CHARACTER_WIDTH / 2;
const SOLID_CELL = SOLID;

/** A caixa do personagem com pés em (x, y) toca algum pixel sólido? */
export function boxCollides(terrain: Terrain, x: number, y: number): boolean {
  const { width, height, cells } = terrain;
  const left = Math.floor(x - HALF_W);
  const bottom = Math.floor(y); // primeira linha abaixo dos pés
  // Recorta a caixa aos limites do mapa: o que fica de fora é vazio.
  const x0 = Math.max(left, 0);
  const x1 = Math.min(left + W, width);
  const y0 = Math.max(bottom - H, 0);
  const y1 = Math.min(bottom, height);
  for (let iy = y0; iy < y1; iy++) {
    const row = iy * width;
    for (let ix = x0; ix < x1; ix++) {
      if (cells[row + ix] === SOLID_CELL) return true;
    }
  }
  return false;
}

/** Há chão logo abaixo dos pés (a caixa colidiria se descesse 1 px)? */
export function isSupported(terrain: Terrain, x: number, y: number): boolean {
  return boxCollides(terrain, x, y + 1);
}
