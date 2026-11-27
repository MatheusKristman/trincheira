/**
 * Terreno destrutível: dado simples + funções puras.
 * Só aritmética exata (ADR-003): o resultado é idêntico em qualquer motor JavaScript.
 */

/** Terreno: cells[y * width + x] = 1 (sólido) ou 0 (vazio). O conteúdo de cells é mutável. */
export interface Terrain {
  readonly width: number;
  readonly height: number;
  readonly cells: Uint8Array;
}

/** Retângulo de pixels, em coordenadas inteiras do mapa. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const SOLID = 1;
export const EMPTY = 0;

/** Terreno vazio. RangeError se as dimensões não forem inteiros positivos. */
export function createTerrain(width: number, height: number): Terrain {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`createTerrain: dimensões inválidas (${width}x${height})`);
  }
  return { width, height, cells: new Uint8Array(width * height) };
}

/** true se o pixel inteiro (ix, iy) estiver dentro do mapa e for sólido. */
function isSolidCell(terrain: Terrain, ix: number, iy: number): boolean {
  if (ix < 0 || iy < 0 || ix >= terrain.width || iy >= terrain.height) return false;
  return terrain.cells[iy * terrain.width + ix] === SOLID;
}

/**
 * Informa se o ponto (x, y) é sólido. Usa o pixel que contém o ponto: (floor(x), floor(y)).
 * Fora do mapa, ou com coordenada não finita, é vazio. (R1.2–R1.4)
 */
export function isSolid(terrain: Terrain, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return isSolidCell(terrain, Math.floor(x), Math.floor(y));
}

/** Pixel sólido com vazio logo acima. O topo do mapa conta como vazio. (R1.5) */
export function isSurface(terrain: Terrain, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  return isSolidCell(terrain, ix, iy) && !isSolidCell(terrain, ix, iy - 1);
}

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function fnvByte(hash: number, byte: number): number {
  return Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
}

function fnvUint32(hash: number, value: number): number {
  let h = hash;
  for (let shift = 0; shift < 32; shift += 8) h = fnvByte(h, (value >>> shift) & 0xff);
  return h;
}

/**
 * Impressão digital do estado: FNV-1a de 32 bits sobre largura, altura e cells, em hex com 8
 * dígitos. Terrenos iguais têm o mesmo hash em qualquer motor. (R5.2)
 */
export function terrainHash(terrain: Terrain): string {
  let h = fnvUint32(FNV_OFFSET, terrain.width);
  h = fnvUint32(h, terrain.height);
  const { cells } = terrain;
  for (let i = 0; i < cells.length; i++) {
    h = Math.imul(h ^ (cells[i] ?? 0), FNV_PRIME) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
