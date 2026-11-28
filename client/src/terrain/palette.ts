// Cores provisórias do terreno (a arte final fica para depois). As cores são empacotadas como
// RGBA little-endian (0xAABBGGRR), o formato de um Uint32Array sobre ImageData.data.

function rgba(r: number, g: number, b: number, a = 255): number {
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

export const TRANSPARENT = 0;

/** Profundidade da faixa de grama, em pixels, a partir da superfície original. */
export const GRASS_DEPTH = 6;

/** Grama do topo (mais clara) para baixo. Índice = profundidade a partir da superfície. */
const GRASS = [
  rgba(140, 214, 92),
  rgba(118, 196, 76),
  rgba(98, 176, 64),
  rgba(84, 158, 56),
  rgba(72, 140, 50),
  rgba(64, 122, 46),
];

export function grassColor(depth: number): number {
  return GRASS[Math.min(depth, GRASS.length - 1)] ?? rgba(64, 122, 46);
}

/** Hash inteiro barato de (x, y) para variar a textura sem depender de aleatoriedade. */
function hash2(x: number, y: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Terra com grãos: blocos de 4x4 com tom próprio + ruído fino por pixel. */
export function fillColor(x: number, y: number): number {
  const block = hash2(x >> 2, y >> 2) & 0x1f; // 0..31
  const grain = hash2(x, y) & 0x0f; // 0..15
  const shade = block + grain - 20; // -20..26
  const depthDarken = Math.min(30, y >> 5); // mais escuro em profundidade
  return rgba(
    clampByte(128 + shade - depthDarken),
    clampByte(90 + shade - depthDarken),
    clampByte(56 + (shade >> 1) - depthDarken),
  );
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** Gradiente do céu, de cima para baixo (cores CSS). */
export const SKY_TOP = '#5b9bd5';
export const SKY_BOTTOM = '#cfe8f7';
