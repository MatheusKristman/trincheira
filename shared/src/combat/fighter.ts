import type { CharacterState } from '../character/character.ts';
import {
  AIM_MAX as IMPORTED_AIM_MAX,
  AIM_MIN as IMPORTED_AIM_MIN,
  AIM_SPEED as IMPORTED_AIM_SPEED,
  CHARGE_STEPS as IMPORTED_CHARGE_STEPS,
  DEFAULT_AIM,
} from './constants.ts';

// Cópias locais: no Vitest, ler uma exportação de outro módulo a cada passo passa por um getter.
const AIM_MAX = IMPORTED_AIM_MAX;
const AIM_MIN = IMPORTED_AIM_MIN;
const AIM_SPEED = IMPORTED_AIM_SPEED;
const CHARGE_STEPS = IMPORTED_CHARGE_STEPS;

/**
 * Lutador: o personagem da spec 002 mais o estado da arma (mira, carga e trava do botão).
 * Dado simples, serializável em JSON. O CharacterState não muda, e os hashes congelados da spec
 * 002 continuam valendo. (R1.1, R3.3)
 */
export interface Fighter {
  readonly character: CharacterState;
  /** Mira em quartos de grau, relativa ao facing: inteiro em [AIM_MIN, AIM_MAX]. */
  readonly aim: number;
  /** 0 = sem carga; 1..CHARGE_STEPS = passos carregados. */
  readonly charge: number;
  /** true = esperando soltar o botão de tiro antes de poder carregar de novo. */
  readonly fireLocked: boolean;
}

/** Intenção da arma num passo. O botão de tiro é um estado (segurado ou não), não um evento. */
export interface WeaponIntent {
  /** Subir (1) ou descer (−1) a mira. */
  readonly aim: -1 | 0 | 1;
  /** Botão de tiro segurado. */
  readonly fire: boolean;
}

/** Cria um lutador parado, sem carga. RangeError se a mira não for um inteiro na faixa. */
export function createFighter(character: CharacterState, aim: number = DEFAULT_AIM): Fighter {
  if (!Number.isInteger(aim) || aim < AIM_MIN || aim > AIM_MAX) {
    throw new RangeError(`createFighter: mira inválida (${aim})`);
  }
  return { character, aim, charge: 0, fireLocked: false };
}

/**
 * Mira e carga de um passo. Devolve o lutador atualizado e, se disparou, a força em (0, 1].
 * `canFire` é false quando já há projétil em voo (ou outro disparo neste passo). (R1, R2, R3.2)
 *
 * A força é a contagem inteira de passos de carga: o cliente envia só o estado do botão, nunca um
 * número calculado (ADR-001).
 */
export function stepFighterWeapon(
  fighter: Fighter,
  intent: WeaponIntent,
  canFire: boolean,
): { fighter: Fighter; shotPower: number | null } {
  const { character } = fighter;

  // 1. Morto ou no ar: a mira não muda e a carga é cancelada. Se o botão segue segurado, trava
  //    até soltar, para não disparar sozinho ao pousar. (R1.4, R2.5)
  if (!character.alive || !character.grounded) {
    return { fighter: { ...fighter, charge: 0, fireLocked: intent.fire }, shotPower: null };
  }

  // 2. Mira: também vale durante a carga. (R1.2)
  const aim = Math.min(AIM_MAX, Math.max(AIM_MIN, fighter.aim + intent.aim * AIM_SPEED));

  // 3. Trava: solta quando o botão é solto; enquanto travado, não há carga.
  if (fighter.fireLocked) {
    return { fighter: { ...fighter, aim, fireLocked: intent.fire }, shotPower: null };
  }

  // Disparo descartado: o projétil apareceu durante a carga. Trava até soltar o botão. (R3.2)
  if (!canFire) {
    const discarded = fighter.charge > 0;
    return {
      fighter: { ...fighter, aim, charge: 0, fireLocked: discarded && intent.fire },
      shotPower: null,
    };
  }

  // 4. Carga: cresce 1 por passo com o botão segurado. (R2.1)
  if (intent.fire) {
    const charge = fighter.charge + 1;
    if (charge >= CHARGE_STEPS) {
      // 5b. Carga cheia: dispara sozinho com força 1 e trava até soltar. (R2.3)
      return { fighter: { ...fighter, aim, charge: 0, fireLocked: true }, shotPower: 1 };
    }
    return { fighter: { ...fighter, aim, charge }, shotPower: null };
  }

  // 5a. Soltou o botão com carga: dispara com a força acumulada. (R2.2)
  if (fighter.charge > 0) {
    return {
      fighter: { ...fighter, aim, charge: 0 },
      shotPower: fighter.charge / CHARGE_STEPS,
    };
  }
  return { fighter: aim === fighter.aim ? fighter : { ...fighter, aim }, shotPower: null };
}
