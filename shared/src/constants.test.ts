import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  GAME_HEIGHT,
  GAME_WIDTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  TICK_RATE,
} from './constants.ts';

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

  it('define o mapa 2560x1440 com a mesma proporção da tela', () => {
    expect(MAP_WIDTH).toBe(2560);
    expect(MAP_HEIGHT).toBe(1440);
    expect(MAP_WIDTH / MAP_HEIGHT).toBe(GAME_WIDTH / GAME_HEIGHT);
  });
});
