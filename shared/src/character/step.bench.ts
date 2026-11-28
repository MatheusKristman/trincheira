// Medição de desempenho do movimento (RNF: 8 personagens em menos de 1 ms por passo).
// Rode com `npm run bench`. Fica fora da CI: o tempo depende da máquina.
import { test } from 'vitest';
import { generateTerrain } from '../terrain/generate.ts';
import { REFERENCE_SEED } from '../terrain/reference.ts';
import { DEFAULT_WATER_LEVEL, type World } from '../world.ts';
import { placeCharacter, type CharacterState } from './character.ts';
import { stepCharacter, type CharacterIntent } from './step.ts';

// Cópia local: evita o getter de exportação do Vitest dentro da medição.
const step = stepCharacter;

const world: World = {
  terrain: generateTerrain({ seed: REFERENCE_SEED }),
  waterLevel: DEFAULT_WATER_LEVEL,
};
const STARTS = [300, 600, 900, 1200, 1500, 1800, 2100, 2400];
const RIGHT: CharacterIntent = { walk: 1, jump: null, face: null };
const LEFT: CharacterIntent = { walk: -1, jump: null, face: null };
const JUMP: CharacterIntent = { walk: 0, jump: 'forward', face: null };

/** Ciclo de 240 passos: anda, pula, anda de volta, pula para trás. */
function intentAt(tick: number, i: number): CharacterIntent {
  const t = (tick + i * 30) % 240;
  if (t === 100) return JUMP;
  if (t === 220) return { walk: 0, jump: 'backward', face: null };
  return t < 120 ? RIGHT : LEFT;
}

let characters: CharacterState[] = [];
let tick = 0;
const reset = (): void => {
  characters = STARTS.map((x) => placeCharacter(world, x));
  tick = 0;
};
reset();

test('stepCharacter no mapa 2560x1440', async ({ bench }) => {
  await bench('8 personagens andando e pulando (um passo)', () => {
    for (let i = 0; i < characters.length; i++) {
      characters[i] = step(characters[i] as CharacterState, intentAt(tick, i), world);
    }
    tick++;
    if (tick === 2400) reset();
  }).run();
});
