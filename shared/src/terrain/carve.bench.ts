// Medição de desempenho da destruição (RNF: explosão de raio 100 em menos de 1 ms).
// Rode com `npm run bench`. Fica fora da CI: o tempo depende da máquina.
import { test } from 'vitest';
import { MAP_HEIGHT, MAP_WIDTH } from '../constants.ts';
import { carveCircle } from './carve.ts';
import { SOLID, createTerrain } from './terrain.ts';

const terrain = createTerrain(MAP_WIDTH, MAP_HEIGHT);
const full = new Uint8Array(terrain.cells.length).fill(SOLID);
// Restaura o terreno antes de cada execução, fora da medição.
const restore = { beforeEach: () => terrain.cells.set(full) };

test('carveCircle no mapa 2560x1440', async ({ bench }) => {
  await bench.compare(
    bench('raio 100 em terreno sólido', restore, () => {
      carveCircle(terrain, 1280.5, 720.5, 100);
    }),
    bench('raio 40 em terreno sólido', restore, () => {
      carveCircle(terrain, 640.5, 360.5, 40);
    }),
    bench('raio 100 em área já vazia', () => {
      carveCircle(terrain, 1280.5, 720.5, 100);
    }),
  );
});
