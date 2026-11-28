import type { Terrain } from '../terrain/terrain.ts';
import type { World } from '../world.ts';
import type { CharacterState, DeathCause, Facing } from './character.ts';
import { boxCollides, isSupported } from './collision.ts';
import {
  FALL_DAMAGE_PER_SPEED,
  FALL_DAMAGE_SPEED,
  GRAVITY,
  JUMP_BACKWARD,
  JUMP_FORWARD,
  MAX_FALL_SPEED,
  STEP_HEIGHT,
  WALK_SPEED,
} from './constants.ts';

/**
 * Passo de simulação do personagem: função pura chamada uma vez por passo fixo de 1/60 s.
 * Recebe o estado e a intenção do jogador e devolve um novo estado. (ADR-004, R9.2)
 *
 * Toda movimentação é feita em subpassos de no máximo 1 px por eixo: como a caixa nunca avança
 * mais de um pixel de cada vez, nenhuma velocidade atravessa o terreno. (R5.3)
 */

/** Intenção de um passo: o que o jogador quer, não o resultado. (ADR-004) */
export interface CharacterIntent {
  readonly walk: -1 | 0 | 1;
  readonly jump: 'forward' | 'backward' | null;
  /** Virar sem andar. (R3.6) */
  readonly face: Facing | null;
}

export const NO_INTENT: CharacterIntent = { walk: 0, jump: null, face: null };

// Cópias locais: no Vitest, ler exportações de outro módulo em laços quentes custa caro.
const G = GRAVITY;
const MAX_FALL = MAX_FALL_SPEED;
const STEP = STEP_HEIGHT;
const WALK = WALK_SPEED;
const DAMAGE_SPEED = FALL_DAMAGE_SPEED;
const DAMAGE_PER_SPEED = FALL_DAMAGE_PER_SPEED;

/** Estado de trabalho de um passo: mutável só dentro de stepCharacter. */
interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Facing;
  grounded: boolean;
  health: number;
  alive: boolean;
  deathCause: DeathCause | null;
}

/** Avança um passo fixo. Função pura: não altera `state` e devolve um novo estado. */
export function stepCharacter(
  state: CharacterState,
  intent: CharacterIntent,
  world: World,
): CharacterState {
  // 1. Morto: não simula mais. (R8.3)
  if (!state.alive) return state;

  const body: Body = {
    x: state.x,
    y: state.y,
    vx: state.vx,
    vy: state.vy,
    facing: state.facing,
    grounded: state.grounded,
    health: state.health,
    alive: state.alive,
    deathCause: state.deathCause,
  };

  // 2. Chão destruído: sem apoio, passa a cair já neste passo. (R5.2)
  if (body.grounded && !isSupported(world.terrain, body.x, body.y)) {
    body.grounded = false;
    body.vy = 0;
  }

  if (body.grounded) {
    // 3. No chão: virar (R3.6), pular (R4.1, R4.2) ou andar (R3.1).
    if (intent.face !== null) body.facing = intent.face;
    if (intent.jump !== null) {
      // O sentido do pulo é relativo à direção; o pulo para trás não vira o personagem.
      const jump = intent.jump === 'forward' ? JUMP_FORWARD : JUMP_BACKWARD;
      body.vx = jump.vx * body.facing;
      body.vy = jump.vy;
      body.grounded = false;
    } else if (intent.walk !== 0) {
      body.facing = intent.walk;
      walk(body, world.terrain, intent.walk, WALK * state.params.walkSpeedMultiplier);
    }
  } else {
    // 4. No ar: intenções ignoradas (R3.5, R4.3); gravidade até a velocidade máxima (R5.1).
    //    Depois de um pulo ou de sair da borda, a física do ar começa no passo seguinte.
    body.vy = Math.min(body.vy + G, MAX_FALL);
    moveInAir(body, world.terrain);
  }

  return { ...state, ...body };
}

/**
 * Andar no chão: percorre `distance` px no sentido `dir`, em pedaços de no máximo 1 px.
 * Para cada pedaço:
 * - livre adiante: move; se ficou sem apoio, procura chão até STEP_HEIGHT px abaixo e encaixa
 *   nele (descer rampa, R3.2) ou, sem chão, começa a cair parado no ar (borda, R3.4);
 * - bloqueado: sobe o primeiro degrau livre de até STEP_HEIGHT px (R3.2) ou para, como numa
 *   parede (R3.3).
 */
function walk(body: Body, terrain: Terrain, dir: -1 | 1, distance: number): void {
  let remaining = distance;
  while (remaining > 0) {
    const nx = body.x + Math.min(remaining, 1) * dir;
    remaining -= 1;
    if (!boxCollides(terrain, nx, body.y)) {
      body.x = nx;
      if (!isSupported(terrain, nx, body.y)) {
        const drop = findGroundBelow(terrain, nx, body.y);
        if (drop === null) {
          // Borda: cai reto, sem levar a velocidade de andar.
          body.grounded = false;
          body.vx = 0;
          body.vy = 0;
          return;
        }
        body.y += drop;
      }
      continue;
    }
    const rise = findStepUp(terrain, nx, body.y);
    if (rise === null) return; // parede
    body.x = nx;
    body.y -= rise;
  }
}

/** Menor descida (1..STEP_HEIGHT) que deixa os pés apoiados, ou null se não houver chão perto. */
function findGroundBelow(terrain: Terrain, x: number, y: number): number | null {
  for (let k = 1; k <= STEP; k++) {
    if (isSupported(terrain, x, y + k)) return k;
  }
  return null;
}

/** Menor subida (1..STEP_HEIGHT) em que a caixa fica livre, ou null se for uma parede. */
function findStepUp(terrain: Terrain, x: number, y: number): number | null {
  for (let k = 1; k <= STEP; k++) {
    if (!boxCollides(terrain, x, y - k)) return k;
  }
  return null;
}

/**
 * Física no ar: primeiro o eixo x, depois o y, cada um em subpassos de no máximo 1 px.
 * - x bloqueado: bateu de lado, vx = 0 (R4.5);
 * - y para cima bloqueado: bateu a cabeça, vy = 0 (R4.4);
 * - y para baixo bloqueado: pousa, zera vx e vy e fica no chão (R4.6).
 */
function moveInAir(body: Body, terrain: Terrain): void {
  // Eixo x.
  let remaining = Math.abs(body.vx);
  const dirX = body.vx < 0 ? -1 : 1;
  while (remaining > 0) {
    const d = Math.min(remaining, 1) * dirX;
    if (boxCollides(terrain, body.x + d, body.y)) {
      body.vx = 0;
      break;
    }
    body.x += d;
    remaining -= 1;
  }

  // Eixo y.
  remaining = Math.abs(body.vy);
  const dirY = body.vy < 0 ? -1 : 1;
  while (remaining > 0) {
    const d = Math.min(remaining, 1) * dirY;
    if (boxCollides(terrain, body.x, body.y + d)) {
      if (dirY < 0) {
        body.vy = 0;
      } else {
        land(body);
      }
      break;
    }
    body.y += d;
    remaining -= 1;
  }
}

/**
 * Pouso: zera a velocidade, marca o chão e aplica o dano de queda. (R4.6, R6)
 * Os pés vão para floor(y): o corpo continua nas mesmas linhas de pixels, e o estado no chão
 * fica com y inteiro.
 */
function land(body: Body): void {
  const impact = body.vy;
  body.y = Math.floor(body.y);
  body.vx = 0;
  body.vy = 0;
  body.grounded = true;
  applyFallDamage(body, impact);
}

/**
 * Dano de queda: proporcional ao excesso de velocidade de impacto sobre FALL_DAMAGE_SPEED,
 * arredondado para inteiro (R6.1, R6.4). Até o limite, nenhum dano (R6.2). Vida 0 mata, com a
 * causa "fall" (R6.3), e a vida nunca fica negativa (R6.4).
 */
function applyFallDamage(body: Body, impact: number): void {
  if (impact <= DAMAGE_SPEED) return;
  const damage = Math.round((impact - DAMAGE_SPEED) * DAMAGE_PER_SPEED);
  body.health = Math.max(0, body.health - damage);
  if (body.health === 0) {
    body.alive = false;
    body.deathCause = 'fall';
  }
}
