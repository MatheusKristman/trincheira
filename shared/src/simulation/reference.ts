import { placeCharacter } from '../character/character.ts';
import { createReferenceWorld } from '../character/reference.ts';
import { createFighter } from '../combat/fighter.ts';
import type { Terrain } from '../terrain/terrain.ts';
import {
  IDLE_INTENT,
  createSimulation,
  stepSimulation,
  type PlayerIntent,
  type SimulationEvent,
  type SimulationState,
} from './simulation.ts';

/**
 * Cenário de referência do tiro (R10.1, R10.3): o mapa da seed de referência da spec 001, um
 * atirador e dois alvos, vento fixo e um roteiro de intenções para o atirador. Usado nos testes
 * (hashes congelados) e na tecla V da cena de teste, para comparar os hashes entre navegadores.
 *
 * Não altere estes valores: os hashes de referência dos testes dependem deles.
 */

/** Posições iniciais: atirador (índice 0) e dois alvos sem controle. */
export const SHOT_REFERENCE_POSITIONS = [1000, 1180, 1260] as const;
export const SHOT_REFERENCE_WIND = -35;
export const SHOT_REFERENCE_TICKS = 1000;
/** Um checkpoint a cada 100 passos. */
export const SHOT_REFERENCE_CHECKPOINT_EVERY = 100;

/** A partir de `tick`, o atirador mantém esta intenção até a próxima entrada. */
export interface ShotReferenceStep {
  readonly tick: number;
  readonly intent: PlayerIntent;
}

const at = (tick: number, fields: Partial<PlayerIntent>): ShotReferenceStep => ({
  tick,
  intent: { ...IDLE_INTENT, ...fields },
});

export const SHOT_REFERENCE_SCRIPT: readonly ShotReferenceStep[] = [
  // 1. Mira 30° para cima, carrega um terço e solta: acerta perto dos alvos, no vale.
  at(0, { aim: 1 }),
  at(30, { fire: true }),
  at(60, {}),
  // 2. Vira para a esquerda, mira reto para baixo e carrega até disparar sozinho: dano próprio.
  at(200, { face: -1 }),
  at(201, { aim: -1 }),
  at(330, { fire: true }),
  at(430, {}),
  // 3. Já no chão da cratera, mira 70° para cima, à esquerda, com carga cheia: sai do mapa.
  at(560, { aim: 1 }),
  at(720, { fire: true }),
  at(820, {}),
];

/**
 * Roda o cenário completo. `onStep`, se passado, recebe o estado e os eventos de cada passo (usado
 * nos testes para conferir a cobertura do roteiro).
 */
export function runShotReference(
  onStep?: (state: SimulationState, events: readonly SimulationEvent[]) => void,
): { final: SimulationState; terrain: Terrain; checkpoints: SimulationState[] } {
  const world = createReferenceWorld();
  const fighters = SHOT_REFERENCE_POSITIONS.map((x, i) =>
    createFighter(placeCharacter(world, x, {}, i === 0 ? 1 : -1)),
  );
  let state = createSimulation(fighters, SHOT_REFERENCE_WIND);
  const checkpoints: SimulationState[] = [];
  let intent = IDLE_INTENT;
  let next = 0;
  for (let tick = 0; tick < SHOT_REFERENCE_TICKS; tick++) {
    const entry = SHOT_REFERENCE_SCRIPT[next];
    if (entry?.tick === tick) {
      intent = entry.intent;
      next++;
    }
    const result = stepSimulation(state, [intent], world);
    state = result.state;
    onStep?.(state, result.events);
    if ((tick + 1) % SHOT_REFERENCE_CHECKPOINT_EVERY === 0) checkpoints.push(state);
  }
  return { final: state, terrain: world.terrain, checkpoints };
}
