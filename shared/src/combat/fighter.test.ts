import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_PARAMS, type CharacterState } from '../character/character.ts';
import { AIM_MAX, AIM_MIN, AIM_SPEED, CHARGE_STEPS, DEFAULT_AIM } from './constants.ts';
import { createFighter, stepFighterWeapon, type Fighter, type WeaponIntent } from './fighter.ts';

const standing: CharacterState = {
  x: 50,
  y: 30,
  vx: 0,
  vy: 0,
  facing: 1,
  health: 100,
  params: DEFAULT_CHARACTER_PARAMS,
  alive: true,
  grounded: true,
  deathCause: null,
};
const airborne: CharacterState = { ...standing, grounded: false, vy: 1 };
const dead: CharacterState = { ...standing, alive: false, health: 0, deathCause: 'fall' };

const IDLE: WeaponIntent = { aim: 0, fire: false };
const HOLD: WeaponIntent = { aim: 0, fire: true };
const UP: WeaponIntent = { aim: 1, fire: false };
const DOWN: WeaponIntent = { aim: -1, fire: false };

/** Roda passos com as intenções dadas; devolve o lutador final e as forças disparadas. */
function run(
  start: Fighter,
  intents: readonly WeaponIntent[],
  canFire = true,
): { fighter: Fighter; shots: (number | null)[] } {
  let fighter = start;
  const shots: (number | null)[] = [];
  for (const intent of intents) {
    const result = stepFighterWeapon(fighter, intent, canFire);
    fighter = result.fighter;
    shots.push(result.shotPower);
  }
  return { fighter, shots };
}

const repeat = (intent: WeaponIntent, n: number): WeaponIntent[] => Array(n).fill(intent);

describe('createFighter', () => {
  it('começa com a mira padrão, sem carga e sem trava', () => {
    expect(createFighter(standing)).toEqual({
      character: standing,
      aim: DEFAULT_AIM,
      charge: 0,
      fireLocked: false,
    });
  });

  it('recusa mira fora da faixa ou não inteira', () => {
    expect(() => createFighter(standing, AIM_MAX + 1)).toThrow(RangeError);
    expect(() => createFighter(standing, AIM_MIN - 1)).toThrow(RangeError);
    expect(() => createFighter(standing, 1.5)).toThrow(RangeError);
  });
});

describe('stepFighterWeapon: mira (R1.2, R1.4)', () => {
  it('sobe e desce AIM_SPEED por passo', () => {
    const f = createFighter(standing);
    expect(run(f, repeat(UP, 3)).fighter.aim).toBe(3 * AIM_SPEED);
    expect(run(f, repeat(DOWN, 2)).fighter.aim).toBe(-2 * AIM_SPEED);
  });

  it('para nos limites', () => {
    const f = createFighter(standing);
    expect(run(f, repeat(UP, 1000)).fighter.aim).toBe(AIM_MAX);
    expect(run(f, repeat(DOWN, 1000)).fighter.aim).toBe(AIM_MIN);
  });

  it('é ignorada no ar e morto', () => {
    for (const character of [airborne, dead]) {
      expect(run(createFighter(character, 40), repeat(UP, 5)).fighter.aim).toBe(40);
    }
  });

  it('continua mudando durante a carga', () => {
    const { fighter } = run(createFighter(standing), repeat({ aim: 1, fire: true }, 10));
    expect(fighter).toMatchObject({ aim: 10 * AIM_SPEED, charge: 10 });
  });
});

describe('stepFighterWeapon: carga e disparo (R2.1–R2.3)', () => {
  it('a carga cresce 1 por passo com o botão segurado', () => {
    const { fighter, shots } = run(createFighter(standing), repeat(HOLD, 30));
    expect(fighter.charge).toBe(30);
    expect(shots.every((s) => s === null)).toBe(true);
  });

  it('soltar o botão dispara com charge / CHARGE_STEPS', () => {
    const { fighter, shots } = run(createFighter(standing), [...repeat(HOLD, 45), IDLE]);
    expect(shots.at(-1)).toBe(45 / CHARGE_STEPS);
    expect(fighter).toMatchObject({ charge: 0, fireLocked: false });
  });

  it('com a carga cheia, dispara sozinho com força 1 e trava até soltar', () => {
    const { fighter, shots } = run(createFighter(standing), repeat(HOLD, CHARGE_STEPS + 20));
    expect(shots.filter((s) => s !== null)).toEqual([1]);
    expect(shots.indexOf(1)).toBe(CHARGE_STEPS - 1);
    expect(fighter).toMatchObject({ charge: 0, fireLocked: true });
    // Soltar destrava sem disparar; segurar de novo volta a carregar.
    const released = run(fighter, [IDLE, HOLD, HOLD]);
    expect(released.shots).toEqual([null, null, null]);
    expect(released.fighter).toMatchObject({ charge: 2, fireLocked: false });
  });

  it('soltar sem carga não dispara', () => {
    expect(run(createFighter(standing), repeat(IDLE, 5)).shots).toEqual(
      repeat(IDLE, 5).map(() => null),
    );
  });
});

describe('stepFighterWeapon: cancelamento (R2.5)', () => {
  for (const [name, character] of [
    ['sair do chão', airborne],
    ['morrer', dead],
  ] as const) {
    it(`${name} cancela a carga sem disparo e trava com o botão segurado`, () => {
      const charging = run(createFighter(standing), repeat(HOLD, 20)).fighter;
      const lost = stepFighterWeapon({ ...charging, character }, HOLD, true);
      expect(lost.shotPower).toBeNull();
      expect(lost.fighter).toMatchObject({ charge: 0, fireLocked: true });
      // Soltar o botão (ainda no ar ou morto) não dispara.
      const released = stepFighterWeapon(lost.fighter, IDLE, true);
      expect(released.shotPower).toBeNull();
      expect(released.fighter.fireLocked).toBe(false);
    });
  }

  it('pousar com o botão segurado não começa a carga até soltar', () => {
    const inAir = stepFighterWeapon(createFighter(airborne), HOLD, true).fighter;
    const landed = run({ ...inAir, character: standing }, [HOLD, HOLD, IDLE, HOLD]);
    expect(landed.shots).toEqual([null, null, null, null]);
    expect(landed.fighter.charge).toBe(1);
  });
});

describe('stepFighterWeapon: um projétil por vez (R3.2)', () => {
  it('com canFire = false, não começa a carregar', () => {
    const { fighter, shots } = run(createFighter(standing), repeat(HOLD, 200), false);
    expect(fighter.charge).toBe(0);
    expect(shots.every((s) => s === null)).toBe(true);
  });

  it('se canFire cai durante a carga, o disparo é descartado e trava até soltar', () => {
    const charging = run(createFighter(standing), repeat(HOLD, 30)).fighter;
    const blocked = stepFighterWeapon(charging, HOLD, false);
    expect(blocked.shotPower).toBeNull();
    expect(blocked.fighter).toMatchObject({ charge: 0, fireLocked: true });
    // Mesmo com canFire de volta, só carrega depois de soltar.
    const after = run(blocked.fighter, [HOLD, IDLE, HOLD]);
    expect(after.shots).toEqual([null, null, null]);
    expect(after.fighter.charge).toBe(1);
  });
});

describe('Fighter: serialização (R3.3)', () => {
  it('volta do JSON sem perda', () => {
    const f = run(createFighter(standing, 120), repeat(HOLD, 7)).fighter;
    expect(JSON.parse(JSON.stringify(f))).toEqual(f);
  });
});
