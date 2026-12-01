import { characterHash } from '../character/character.ts';
import {
  NO_INTENT,
  stepCharacter as importedStepCharacter,
  type CharacterIntent,
} from '../character/step.ts';
import { WIND_MAX } from '../combat/constants.ts';
import { explode } from '../combat/explosion.ts';
import {
  stepFighterWeapon as importedStepFighterWeapon,
  type Fighter,
  type WeaponIntent,
} from '../combat/fighter.ts';
import {
  spawnProjectile,
  stepProjectile as importedStepProjectile,
  type ProjectileState,
} from '../combat/projectile.ts';
import { WEAPONS, type WeaponId } from '../combat/weapons.ts';
import type { Rect } from '../terrain/terrain.ts';
import type { World } from '../world.ts';

/**
 * Passo único do mundo (ADR-005): lutadores, projétil e explosões numa ordem fixa, chamado uma
 * vez por passo de 1/60 s. O estado das entidades é dado simples e imutável; o terreno do World é
 * alterado no lugar pelas explosões.
 */

export interface SimulationState {
  readonly tick: number;
  /** Vento dos próximos disparos: inteiro em [−WIND_MAX, WIND_MAX]. (R4.2) */
  readonly wind: number;
  /** A ordem do array é a ordem de processamento. (R7.5) */
  readonly fighters: readonly Fighter[];
  /** No máximo um projétil em voo. (R3.2) */
  readonly projectile: ProjectileState | null;
}

/** Intenção de um jogador num passo: movimento (spec 002) + arma. (R1.5) */
export type PlayerIntent = CharacterIntent & WeaponIntent;

export const IDLE_INTENT: PlayerIntent = { ...NO_INTENT, aim: 0, fire: false };

/** O que aconteceu no passo, só para a apresentação. Não faz parte do estado nem do hash. */
export type SimulationEvent =
  | { readonly type: 'fired'; readonly fighter: number }
  | {
      readonly type: 'explosion';
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly rect: Rect | null;
    }
  | { readonly type: 'projectile-lost'; readonly reason: 'water' | 'out-of-map' };

// Cópias locais das funções chamadas a cada passo: no Vitest, ler uma exportação de outro módulo
// passa por um getter, que custa caro em laços quentes.
const stepCharacter = importedStepCharacter;
const stepFighterWeapon = importedStepFighterWeapon;
const stepProjectile = importedStepProjectile;

/** Arma de todos os disparos nesta spec; a escolha de arma vem na spec 006. */
const SHOT_WEAPON: WeaponId = 'bazooka';

/** Cria a simulação parada no passo 0. RangeError se o vento não for um inteiro na faixa. */
export function createSimulation(fighters: readonly Fighter[], wind = 0): SimulationState {
  if (!Number.isInteger(wind) || wind < -WIND_MAX || wind > WIND_MAX) {
    throw new RangeError(`createSimulation: vento inválido (${wind})`);
  }
  return { tick: 0, wind, fighters: [...fighters], projectile: null };
}

/**
 * Um passo fixo do mundo. intents[i] é a intenção do lutador i (ausente = IDLE_INTENT). Devolve
 * um novo estado e os eventos do passo; o terreno do world é alterado no lugar pelas explosões.
 *
 * Ordem (R10.2):
 * 1. lutadores, em ordem de índice: arma (mira, carga, disparo) e depois movimento. Enquanto
 *    carrega, andar, pular e virar são ignorados (R2.4). Um disparo cria o projétil, que só
 *    começa a voar no passo seguinte; só um disparo por vez (R3.2);
 * 2. o projétil que já existia no início do passo voa: some (lateral, água) ou explode (cratera,
 *    dano e empurrão na hora);
 * 3. tick + 1.
 */
export function stepSimulation(
  state: SimulationState,
  intents: readonly (PlayerIntent | undefined)[],
  world: World,
): { state: SimulationState; events: SimulationEvent[] } {
  const events: SimulationEvent[] = [];
  let projectile = state.projectile;

  // 1. Lutadores.
  let fighters: Fighter[] = state.fighters.map((fighter, i) => {
    const intent = intents[i] ?? IDLE_INTENT;
    const weapon = stepFighterWeapon(fighter, intent, projectile === null);
    if (weapon.shotPower !== null) {
      projectile = spawnProjectile(weapon.fighter, i, weapon.shotPower, SHOT_WEAPON, state.wind);
      events.push({ type: 'fired', fighter: i });
    }
    const move = weapon.fighter.charge > 0 ? NO_INTENT : intent;
    return { ...weapon.fighter, character: stepCharacter(weapon.fighter.character, move, world) };
  });

  // 2. Projétil que já estava em voo.
  if (state.projectile !== null) {
    const characters = fighters.map((f) => f.character);
    const outcome = stepProjectile(state.projectile, characters, world);
    if (outcome.kind === 'flying') {
      projectile = outcome.projectile;
    } else if (outcome.kind === 'lost') {
      projectile = null;
      events.push({ type: 'projectile-lost', reason: outcome.reason });
    } else {
      projectile = null;
      const weapon = WEAPONS[state.projectile.weapon];
      const result = explode(characters, world, outcome.x, outcome.y, weapon);
      fighters = fighters.map((f, i) => ({ ...f, character: result.characters[i] ?? f.character }));
      events.push({
        type: 'explosion',
        x: outcome.x,
        y: outcome.y,
        radius: weapon.explosionRadius,
        rect: result.rect,
      });
    }
  }

  // 3. Contador de passos.
  return { state: { tick: state.tick + 1, wind: state.wind, fighters, projectile }, events };
}

const WEAPON_CODES: Readonly<Record<WeaponId, number>> = { bazooka: 1 };

/**
 * Impressão digital do estado: FNV-1a de 32 bits sobre os bits IEEE-754 de tick, vento, cada
 * lutador (hash do personagem, mira, carga, trava) e projétil, em ordem fixa, em hex com 8
 * dígitos. Não inclui o terreno, que tem o terrainHash. (R10, ADR-005)
 */
export function simulationHash(state: SimulationState): string {
  const view = new DataView(new ArrayBuffer(8));
  let h = 0x811c9dc5;
  const feed = (value: number): void => {
    view.setFloat64(0, value === 0 ? 0 : value, true);
    for (let i = 0; i < 8; i++) h = Math.imul(h ^ view.getUint8(i), 0x01000193) >>> 0;
  };
  feed(state.tick);
  feed(state.wind);
  feed(state.fighters.length);
  for (const fighter of state.fighters) {
    feed(Number.parseInt(characterHash(fighter.character), 16));
    feed(fighter.aim);
    feed(fighter.charge);
    feed(fighter.fireLocked ? 1 : 0);
  }
  const p = state.projectile;
  if (p === null) {
    feed(0);
  } else {
    feed(1);
    for (const value of [p.x, p.y, p.vx, p.vy, WEAPON_CODES[p.weapon], p.wind, p.owner]) {
      feed(value);
    }
    feed(p.leftOwner ? 1 : 0);
  }
  return h.toString(16).padStart(8, '0');
}
