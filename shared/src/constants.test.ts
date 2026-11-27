import { describe, expect, it } from 'vitest';
import { FIXED_DT, GAME_HEIGHT, GAME_WIDTH, TICK_RATE } from './constants.ts';

describe('constants', () => {
  it('usa passo fixo de 1/60 s', () => {
    expect(FIXED_DT).toBe(1 / 60);
  });

  it('mantém TICK_RATE coerente com FIXED_DT', () => {
    expect(TICK_RATE * FIXED_DT).toBe(1);
  });

  it('define a resolução lógica 1280x720', () => {
    expect(GAME_WIDTH).toBe(1280);
    expect(GAME_HEIGHT).toBe(720);
  });
});
