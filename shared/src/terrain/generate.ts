import { MAP_HEIGHT, MAP_WIDTH } from '../constants.ts';
import { createRng } from '../rng.ts';
import { SOLID, createTerrain, type Terrain } from './terrain.ts';

// Cópias locais das constantes usadas nos laços por pixel: no Vitest, ler uma exportação de
// outro módulo passa por um getter, que custa caro dentro de laços de milhões de iterações.
const SOLID_CELL = SOLID;

/**
 * Geração procedural de mapas: value noise 1D em oitavas (R2).
 *
 * O algoritmo, incluindo a ordem dos sorteios, é contrato: os hashes de referência dos testes
 * dependem dele. Só aritmética exata (ADR-003), então o resultado é idêntico em qualquer motor.
 */

export interface TerrainGenOptions {
  readonly seed: number;
  /** Padrão: MAP_WIDTH. */
  readonly width?: number;
  /** Padrão: MAP_HEIGHT. */
  readonly height?: number;
  /** Faixa vazia no topo, em px. Padrão: 25% da altura (360 no mapa padrão). (R2.4) */
  readonly skyMargin?: number;
  /** Terreno mínimo a partir do fundo, em px. Padrão: 160. (R2.5) */
  readonly minThickness?: number;
  /** Diferença máxima de altura da superfície entre colunas vizinhas, em px. Padrão: 3. (R2.6) */
  readonly maxSlope?: number;
}

/** Oitavas: [espaçamento entre pontos de controle (px), amplitude]. */
const OCTAVES: ReadonlyArray<readonly [number, number]> = [
  [640, 1],
  [320, 0.5],
  [160, 0.25],
  [80, 0.125],
  [40, 0.0625],
];
const TOTAL_AMPLITUDE = OCTAVES.reduce((sum, [, amplitude]) => sum + amplitude, 0);

/** Espessura mínima padrão do terreno gerado, em px. Fica acima do nível de água padrão (R7.4). */
export const DEFAULT_MIN_THICKNESS = 160;
const DEFAULT_MAX_SLOPE = 3;

interface ResolvedOptions {
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly skyMargin: number;
  readonly minThickness: number;
  readonly maxSlope: number;
}

function resolveOptions(options: TerrainGenOptions): ResolvedOptions {
  const width = options.width ?? MAP_WIDTH;
  const height = options.height ?? MAP_HEIGHT;
  const skyMargin = options.skyMargin ?? Math.floor(height / 4);
  const minThickness = options.minThickness ?? DEFAULT_MIN_THICKNESS;
  const maxSlope = options.maxSlope ?? DEFAULT_MAX_SLOPE;

  const integers = { width, height, skyMargin, minThickness, maxSlope };
  for (const [name, value] of Object.entries(integers)) {
    if (!Number.isInteger(value)) {
      throw new RangeError(`generateTerrain: ${name} deve ser inteiro (${value})`);
    }
  }
  if (width <= 0 || height <= 0) {
    throw new RangeError(`generateTerrain: dimensões inválidas (${width}x${height})`);
  }
  if (skyMargin < 0 || minThickness < 1 || maxSlope < 1) {
    throw new RangeError('generateTerrain: skyMargin >= 0, minThickness >= 1 e maxSlope >= 1');
  }
  if (skyMargin > height - minThickness) {
    throw new RangeError(
      `generateTerrain: skyMargin (${skyMargin}) + minThickness (${minThickness}) ` +
        `excede a altura (${height})`,
    );
  }
  return { seed: options.seed, width, height, skyMargin, minThickness, maxSlope };
}

/**
 * Altura da superfície de cada coluna: surface[x] é a primeira linha sólida.
 * Fica em [skyMargin, height - minThickness], com |surface[x+1] - surface[x]| <= maxSlope.
 */
export function generateSurface(options: TerrainGenOptions): Int32Array {
  const { seed, width, height, skyMargin, minThickness, maxSlope } = resolveOptions(options);
  const rng = createRng(seed);

  // 1. Sorteia os pontos de controle, oitava por oitava, em ordem (contrato).
  const controls = OCTAVES.map(([spacing]) => {
    const count = Math.ceil(width / spacing) + 2;
    return Array.from({ length: count }, () => rng.range(-1, 1));
  });

  // 2. Soma das oitavas, interpolando com smoothstep; 3. normaliza para a faixa permitida.
  const top = skyMargin;
  const bottom = height - minThickness;
  const surface = new Int32Array(width);
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let o = 0; o < OCTAVES.length; o++) {
      const [spacing, amplitude] = OCTAVES[o] ?? [1, 0];
      const points = controls[o] ?? [];
      const i = Math.floor(x / spacing);
      const t = (x - i * spacing) / spacing;
      const s = t * t * (3 - 2 * t);
      const a = points[i] ?? 0;
      const b = points[i + 1] ?? 0;
      sum += (a + (b - a) * s) * amplitude;
    }
    const normalized = (sum / TOTAL_AMPLITUDE + 1) / 2; // [0, 1]
    const y = Math.floor(top + normalized * (bottom - top));
    surface[x] = Math.min(bottom, Math.max(top, y));
  }

  // 4. Limita a inclinação numa passada da esquerda para a direita: cada coluna fica a no
  //    máximo maxSlope da anterior (já ajustada). O clamp só aproxima do vizinho, que já está
  //    em [top, bottom], então a faixa continua respeitada.
  for (let x = 1; x < width; x++) {
    const prev = surface[x - 1] ?? 0;
    surface[x] = Math.min(prev + maxSlope, Math.max(prev - maxSlope, surface[x] ?? 0));
  }
  return surface;
}

/** Terreno de morros e vales: cada coluna é sólida da superfície até o fundo. (R2.1) */
export function generateTerrain(options: TerrainGenOptions): Terrain {
  const surface = generateSurface(options);
  const terrain = createTerrain(surface.length, options.height ?? MAP_HEIGHT);
  const { width, height, cells } = terrain;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (y >= (surface[x] ?? height)) cells[row + x] = SOLID_CELL;
    }
  }
  return terrain;
}
