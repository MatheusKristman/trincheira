import { describe, expect, it } from 'vitest';
import { aimDirection } from './aim.ts';
import { AIM_MAX, AIM_MIN, AIM_SPEED, AIM_UNITS_PER_DEGREE, DEFAULT_AIM } from './constants.ts';
import { BAZOOKA, WEAPONS } from './weapons.ts';

/** Todas as miras possíveis. */
const AIMS = Array.from({ length: AIM_MAX - AIM_MIN + 1 }, (_, i) => AIM_MIN + i);

describe('constantes de combate', () => {
  it('a mira vai de −90° a +90°, em quartos de grau inteiros', () => {
    expect(AIM_MIN).toBe(-90 * AIM_UNITS_PER_DEGREE);
    expect(AIM_MAX).toBe(90 * AIM_UNITS_PER_DEGREE);
    expect(Number.isInteger(AIM_SPEED)).toBe(true);
    expect(DEFAULT_AIM).toBeGreaterThanOrEqual(AIM_MIN);
    expect(DEFAULT_AIM).toBeLessThanOrEqual(AIM_MAX);
  });

  it('a bazuca está registrada em WEAPONS', () => {
    expect(WEAPONS.bazooka).toBe(BAZOOKA);
  });
});

describe('aimDirection (R1.3)', () => {
  it('é um vetor unitário em todas as miras', () => {
    for (const aim of AIMS) {
      for (const facing of [1, -1] as const) {
        const { x, y } = aimDirection(aim, facing);
        expect(Math.abs(x * x + y * y - 1)).toBeLessThan(1e-15);
      }
    }
  });

  it('mira 0 aponta na horizontal, para o lado do facing', () => {
    expect(aimDirection(0, 1)).toEqual({ x: 1, y: 0 });
    expect(aimDirection(0, -1)).toEqual({ x: -1, y: 0 });
  });

  it('AIM_MAX aponta reto para cima e AIM_MIN reto para baixo', () => {
    expect(aimDirection(AIM_MAX, 1)).toEqual({ x: 0, y: -1 });
    expect(aimDirection(AIM_MIN, 1)).toEqual({ x: 0, y: 1 });
  });

  it('45° para cima tem componentes iguais', () => {
    const { x, y } = aimDirection(45 * AIM_UNITS_PER_DEGREE, 1);
    expect(x).toBe(-y);
  });

  it('trocar o facing espelha só o x', () => {
    for (const aim of AIMS) {
      const right = aimDirection(aim, 1);
      const left = aimDirection(aim, -1);
      expect(left.x).toBe(-right.x + 0);
      expect(left.y).toBe(right.y);
    }
  });
});
