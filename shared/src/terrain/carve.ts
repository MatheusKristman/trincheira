import { EMPTY, SOLID, type Rect, type Terrain } from './terrain.ts';

// Cópias locais das constantes usadas nos laços por pixel: no Vitest, ler uma exportação de
// outro módulo passa por um getter, que custa caro dentro de laços de milhões de iterações.
const SOLID_CELL = SOLID;
const EMPTY_CELL = EMPTY;

/**
 * Explosão: esvazia os pixels cujo centro (x + 0.5, y + 0.5) está a distância <= radius de
 * (cx, cy). Muta o terreno no lugar. (R4.1, R4.2)
 *
 * Devolve o menor retângulo que contém os pixels alterados, ou null se nada mudou. (R4.5, R4.6)
 * Pontos fora do mapa são ignorados, sem erro. (R4.3)
 * RangeError se o centro não for finito ou se o raio não for finito e maior que zero. (R4.4)
 *
 * Só aritmética exata (ADR-003): o teste é por distância ao quadrado, sem Math.sqrt.
 */
export function carveCircle(terrain: Terrain, cx: number, cy: number, radius: number): Rect | null {
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) {
    throw new RangeError(`carveCircle: centro inválido (${cx}, ${cy})`);
  }
  if (!Number.isFinite(radius) || !(radius > 0)) {
    throw new RangeError(`carveCircle: raio inválido (${radius})`);
  }

  const { width, height, cells } = terrain;
  const r2 = radius * radius;

  // Faixa candidata, com 1 px de folga para não depender de arredondamento; o teste exato
  // abaixo decide. Limitada ao mapa antes dos laços: um raio enorme custa no máximo o mapa.
  const xStart = Math.max(0, Math.floor(cx - radius) - 1);
  const xEnd = Math.min(width - 1, Math.ceil(cx + radius) + 1);
  const yStart = Math.max(0, Math.floor(cy - radius) - 1);
  const yEnd = Math.min(height - 1, Math.ceil(cy + radius) + 1);
  if (xStart > xEnd || yStart > yEnd) return null;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = yStart; y <= yEnd; y++) {
    const dy = y + 0.5 - cy;
    const dy2 = dy * dy;
    if (dy2 > r2) continue;
    const row = y * width;
    for (let x = xStart; x <= xEnd; x++) {
      const dx = x + 0.5 - cx;
      if (dx * dx + dy2 > r2) continue;
      const i = row + x;
      if (cells[i] !== SOLID_CELL) continue;
      cells[i] = EMPTY_CELL;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}
