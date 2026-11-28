import { EMPTY, SOLID, createTerrain, type Terrain } from '../terrain/terrain.ts';

/**
 * Helper de teste: monta um Terrain a partir de um desenho em texto. Uso só nos testes; não é
 * exportado pelo index.ts.
 *
 * Cada string é uma linha do mapa, de cima para baixo: '#' é sólido e '.' é vazio.
 * Todas as linhas precisam ter o mesmo tamanho. Error para desenho vazio, linhas de tamanhos
 * diferentes ou caracteres desconhecidos.
 */
export function asciiTerrain(rows: readonly string[]): Terrain {
  const first = rows[0];
  if (first === undefined || first.length === 0) {
    throw new Error('asciiTerrain: desenho vazio');
  }
  const width = first.length;
  const terrain = createTerrain(width, rows.length);
  rows.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`asciiTerrain: linha ${y} tem ${row.length} colunas, esperado ${width}`);
    }
    for (let x = 0; x < width; x++) {
      const ch = row[x];
      if (ch === '#') terrain.cells[y * width + x] = SOLID;
      else if (ch === '.') terrain.cells[y * width + x] = EMPTY;
      else throw new Error(`asciiTerrain: caractere desconhecido '${ch}' em (${x}, ${y})`);
    }
  });
  return terrain;
}
