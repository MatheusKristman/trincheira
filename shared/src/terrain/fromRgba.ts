import { MAP_HEIGHT, MAP_WIDTH } from '../constants.ts';
import { SOLID, createTerrain, type Terrain } from './terrain.ts';

/** Pixels de uma imagem: RGBA, 4 bytes por pixel, linha a linha. */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array | Uint8ClampedArray;
}

/** Alfa mínimo (0 a 255) para um pixel da imagem virar terreno sólido. (R3.1) */
export const SOLID_ALPHA_THRESHOLD = 128;

// Cópias locais das constantes usadas nos laços por pixel: no Vitest, ler uma exportação de
// outro módulo passa por um getter, que custa caro dentro de laços de milhões de iterações.
const SOLID_CELL = SOLID;
const ALPHA_THRESHOLD = SOLID_ALPHA_THRESHOLD;

/**
 * Cria o terreno a partir de uma imagem: sólido onde alfa >= 128, vazio no resto. (R3.1)
 * Aceita qualquer formato de relevo, inclusive cavernas e ilhas. (R3.3)
 * RangeError se a imagem não tiver o tamanho esperado ou se os dados estiverem incompletos. (R3.2)
 */
export function terrainFromRgba(
  image: RgbaImage,
  expectedWidth: number = MAP_WIDTH,
  expectedHeight: number = MAP_HEIGHT,
): Terrain {
  const { width, height, data } = image;
  if (width !== expectedWidth || height !== expectedHeight) {
    throw new RangeError(
      `terrainFromRgba: tamanho da imagem inválido: esperado ${expectedWidth}x${expectedHeight}, ` +
        `recebido ${width}x${height}`,
    );
  }
  const expectedLength = width * height * 4;
  if (data.length !== expectedLength) {
    throw new RangeError(
      `terrainFromRgba: dados incompletos: esperado ${expectedLength} bytes RGBA ` +
        `(${width}x${height}), recebido ${data.length}`,
    );
  }

  const terrain = createTerrain(width, height);
  const { cells } = terrain;
  for (let i = 0; i < cells.length; i++) {
    if ((data[i * 4 + 3] ?? 0) >= ALPHA_THRESHOLD) cells[i] = SOLID_CELL;
  }
  return terrain;
}
