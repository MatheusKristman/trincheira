import { waterY, type World } from '../world.ts';
import { boxCollides } from './collision.ts';
import { CHARACTER_HEIGHT, DEFAULT_MAX_HEALTH } from './constants.ts';

/**
 * Estado do personagem: dado simples, serializável em JSON e restaurável sem perda. (R1)
 * A simulação (step.ts) recebe um estado e devolve outro; nada aqui é mutado.
 */

/** Direção para a qual o personagem está virado: -1 = esquerda, 1 = direita. */
export type Facing = -1 | 1;

export type DeathCause = 'fall' | 'water' | 'out-of-map' | 'explosion';

/** Parâmetros por personagem: a spec 006 aplica os atributos dos clãs aqui. (R1.3) */
export interface CharacterParams {
  /** Vida máxima, inteiro positivo. Padrão: DEFAULT_MAX_HEALTH. */
  readonly maxHealth: number;
  /** Multiplicador da velocidade de andar. Padrão: 1. */
  readonly walkSpeedMultiplier: number;
}

/** Estado do personagem. (R1.1, R1.4) */
export interface CharacterState {
  /** Centro do corpo, em px. */
  readonly x: number;
  /** Base do corpo (pés), em px; o corpo ocupa as linhas [y - 20, y). */
  readonly y: number;
  /** Velocidade horizontal, em px por passo. */
  readonly vx: number;
  /** Velocidade vertical, em px por passo; positivo = para baixo. */
  readonly vy: number;
  readonly facing: Facing;
  /** Vida, inteiro entre 0 e params.maxHealth. */
  readonly health: number;
  readonly params: CharacterParams;
  readonly alive: boolean;
  readonly grounded: boolean;
  readonly deathCause: DeathCause | null;
}

export const DEFAULT_CHARACTER_PARAMS: CharacterParams = {
  maxHealth: DEFAULT_MAX_HEALTH,
  walkSpeedMultiplier: 1,
};

function resolveParams(params: Partial<CharacterParams>): CharacterParams {
  const resolved = { ...DEFAULT_CHARACTER_PARAMS, ...params };
  if (!Number.isInteger(resolved.maxHealth) || resolved.maxHealth <= 0) {
    throw new RangeError(`placeCharacter: maxHealth inválida (${resolved.maxHealth})`);
  }
  if (!Number.isFinite(resolved.walkSpeedMultiplier) || resolved.walkSpeedMultiplier <= 0) {
    throw new RangeError(
      `placeCharacter: walkSpeedMultiplier inválido (${resolved.walkSpeedMultiplier})`,
    );
  }
  return resolved;
}

/**
 * Posiciona o personagem em pé na coluna floor(x), sobre a superfície mais alta em que o corpo
 * cabe e fica apoiado, acima da água. Começa com vida máxima, parado e no chão. (R2.1)
 *
 * Varre a coluna de cima para baixo, com o corpo inteiro dentro do mapa, até a água: para no
 * primeiro y em que a caixa está livre e a linha logo abaixo dos pés é sólida.
 * RangeError se não houver lugar: coluna vazia, alagada ou sem espaço para o corpo. (R2.2)
 */
export function placeCharacter(
  world: World,
  x: number,
  params: Partial<CharacterParams> = {},
  facing: Facing = 1,
): CharacterState {
  const resolved = resolveParams(params);
  const column = Math.floor(x);
  const { terrain } = world;
  // O corpo toca a água quando y > waterY (a linha y - 1 é a última do corpo).
  const lastY = waterY(world);
  if (column >= 0 && column < terrain.width) {
    for (let y = CHARACTER_HEIGHT; y <= lastY; y++) {
      if (!boxCollides(terrain, column, y) && boxCollides(terrain, column, y + 1)) {
        return {
          x: column,
          y,
          vx: 0,
          vy: 0,
          facing,
          health: resolved.maxHealth,
          params: resolved,
          alive: true,
          grounded: true,
          deathCause: null,
        };
      }
    }
  }
  throw new RangeError(`placeCharacter: não há lugar para o personagem na coluna ${column}`);
}

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const DEATH_CAUSE_CODES: Readonly<Record<DeathCause, number>> = {
  fall: 1,
  water: 2,
  'out-of-map': 3,
  explosion: 4,
};

/**
 * Impressão digital do estado: FNV-1a de 32 bits sobre os bits IEEE-754 de cada campo, em ordem
 * fixa, em hex com 8 dígitos. Estados iguais têm o mesmo hash em qualquer motor. (R9)
 *
 * Os números são gravados em little-endian por um DataView, com os bits exatos de cada valor.
 * -0 é tratado como 0, porque o JSON não guarda o sinal do zero (R1.4).
 */
export function characterHash(state: CharacterState): string {
  const view = new DataView(new ArrayBuffer(8));
  let h = FNV_OFFSET;
  const fields = [
    state.x,
    state.y,
    state.vx,
    state.vy,
    state.facing,
    state.health,
    state.params.maxHealth,
    state.params.walkSpeedMultiplier,
    state.alive ? 1 : 0,
    state.grounded ? 1 : 0,
    state.deathCause === null ? 0 : DEATH_CAUSE_CODES[state.deathCause],
  ];
  for (const value of fields) {
    view.setFloat64(0, value === 0 ? 0 : value, true);
    for (let i = 0; i < 8; i++) h = Math.imul(h ^ view.getUint8(i), FNV_PRIME) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
