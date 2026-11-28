import { carveCircle } from '../terrain/carve.ts';
import { generateTerrain } from '../terrain/generate.ts';
import { REFERENCE_SEED } from '../terrain/reference.ts';
import { DEFAULT_WATER_LEVEL, type World } from '../world.ts';
import { placeCharacter, type CharacterState } from './character.ts';
import { NO_INTENT, stepCharacter, type CharacterIntent } from './step.ts';

/**
 * Cenário de referência do movimento (R9.1, R9.3): o mapa da seed de referência da spec 001, um
 * personagem em x = 1000 e um roteiro fixo de intenções e explosões. Usado nos testes (hashes
 * congelados) e na tecla V da cena de teste, para comparar o hash entre navegadores.
 *
 * Não altere estes valores: os hashes de referência dos testes dependem deles.
 */

export interface ReferenceStep {
  /** Passo em que a entrada vale (0 = primeiro passo). */
  readonly tick: number;
  /**
   * Nova intenção, mantida nos passos seguintes até a próxima entrada com intenção, como uma
   * tecla segurada. O pulo vale só neste passo.
   */
  readonly intent?: CharacterIntent;
  /** Explosão aplicada ao terreno antes do passo. */
  readonly explode?: { readonly x: number; readonly y: number; readonly radius: number };
}

const RIGHT: CharacterIntent = { walk: 1, jump: null, face: null };
const LEFT: CharacterIntent = { walk: -1, jump: null, face: null };

export const REFERENCE_START_X = 1000;
export const REFERENCE_TICKS = 900;
/** Um checkpoint a cada 100 passos (depois dos passos 100, 200, ...). */
export const REFERENCE_CHECKPOINT_EVERY = 100;

export const REFERENCE_SCRIPT: readonly ReferenceStep[] = [
  // Desce a encosta para a direita até o vale e sobe de volta para a esquerda.
  { tick: 0, intent: RIGHT },
  { tick: 150, intent: LEFT },
  // Para, pula para frente (virado para a esquerda), vira e pula para trás.
  { tick: 400, intent: NO_INTENT },
  { tick: 420, intent: { walk: 0, jump: 'forward', face: null } },
  { tick: 480, intent: { walk: 0, jump: null, face: 1 } },
  { tick: 500, intent: { walk: 0, jump: 'backward', face: null } },
  // Explosão grande sob o personagem parado: cai até o fundo da cratera, com dano.
  { tick: 580, intent: NO_INTENT, explode: { x: 787.5, y: 654.25, radius: 100 } },
  // Anda até a parede da cratera, tenta sair pulando e anda de volta.
  { tick: 680, intent: RIGHT },
  { tick: 740, intent: { walk: 0, jump: 'forward', face: null } },
  { tick: 800, intent: LEFT },
];

/** Mundo do cenário: mapa da seed de referência, com a água padrão. */
export function createReferenceWorld(): World {
  return { terrain: generateTerrain({ seed: REFERENCE_SEED }), waterLevel: DEFAULT_WATER_LEVEL };
}

/**
 * Roda o cenário completo e devolve o estado final e os checkpoints. `onStep`, se passado,
 * recebe o estado depois de cada passo (usado nos testes para conferir a cobertura do roteiro).
 */
export function runCharacterReference(onStep?: (tick: number, state: CharacterState) => void): {
  final: CharacterState;
  checkpoints: CharacterState[];
} {
  const world = createReferenceWorld();
  let state = placeCharacter(world, REFERENCE_START_X);
  let held: CharacterIntent = NO_INTENT;
  const checkpoints: CharacterState[] = [];
  let next = 0;
  for (let tick = 0; tick < REFERENCE_TICKS; tick++) {
    let intent = held;
    for (let entry = REFERENCE_SCRIPT[next]; entry?.tick === tick; entry = REFERENCE_SCRIPT[next]) {
      if (entry.explode)
        carveCircle(world.terrain, entry.explode.x, entry.explode.y, entry.explode.radius);
      if (entry.intent) {
        intent = entry.intent;
        held = { ...entry.intent, jump: null };
      }
      next++;
    }
    state = stepCharacter(state, intent, world);
    onStep?.(tick, state);
    if ((tick + 1) % REFERENCE_CHECKPOINT_EVERY === 0) checkpoints.push(state);
  }
  return { final: state, checkpoints };
}
