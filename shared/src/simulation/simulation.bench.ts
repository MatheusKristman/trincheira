// Medição de desempenho do passo do mundo (RNF: 8 lutadores e projétil em voo < 1 ms por
// passo; passo com explosão < 2 ms). Rode com `npm run bench`. Fica fora da CI: o tempo depende
// da máquina.
import { test } from 'vitest';
import { placeCharacter } from '../character/character.ts';
import { createReferenceWorld } from '../character/reference.ts';
import { createFighter } from '../combat/fighter.ts';
import type { ProjectileState } from '../combat/projectile.ts';
import {
  IDLE_INTENT,
  createSimulation,
  stepSimulation,
  type PlayerIntent,
  type SimulationState,
} from './simulation.ts';

// Cópias locais: evitam o getter de exportação do Vitest dentro da medição.
const step = stepSimulation;
const create = createSimulation;

const world = createReferenceWorld();
const pristine = world.terrain.cells.slice();
const STARTS = [300, 600, 900, 1200, 1500, 1800, 2100, 2400];
const fighters = STARTS.map((x) => createFighter(placeCharacter(world, x)));
const WALK: PlayerIntent = { ...IDLE_INTENT, walk: 1, aim: 1 };
const intents = STARTS.map(() => WALK);

/** Projétil alto no céu, voando na horizontal: não acerta nada por muitos passos. */
const flyingHigh: ProjectileState = {
  x: 100,
  y: 50,
  vx: 12,
  vy: -6,
  weapon: 'bazooka',
  wind: 40,
  owner: -1,
  leftOwner: true,
};
/** Projétil a 1 px do chão, sobre os lutadores de x = 1200: explode no próximo passo. */
const aboutToHit: ProjectileState = { ...flyingHigh, x: 1210, y: 0, vx: 0, vy: 0 };

let flying: SimulationState = { ...createSimulation(fighters, 40), projectile: flyingHigh };
let ticks = 0;

test('stepSimulation no mapa 2560x1440', async ({ bench }) => {
  await bench.compare(
    bench('8 lutadores andando + projétil em voo (um passo)', () => {
      flying = step(flying, intents, world).state;
      if (++ticks % 30 === 0) flying = { ...flying, projectile: flyingHigh };
    }),
    bench(
      'passo com explosão (cratera, dano e empurrão em 8 lutadores)',
      {
        beforeEach: () => {
          world.terrain.cells.set(pristine);
        },
      },
      () => {
        // Coloca o projétil logo acima da superfície em x = 1210, para explodir neste passo.
        let y = 0;
        while (
          y < world.terrain.height &&
          world.terrain.cells[y * world.terrain.width + 1210] === 0
        )
          y++;
        const state: SimulationState = {
          ...create(fighters),
          projectile: { ...aboutToHit, y: y - 1, vy: 1 },
        };
        step(state, [], world);
      },
    ),
  );
});
