import { describe, expect, it } from 'vitest';
import { asciiTerrain } from '../testing/asciiTerrain.ts';
import type { World } from '../world.ts';
import {
  DEFAULT_CHARACTER_PARAMS,
  characterHash,
  placeCharacter,
  type CharacterState,
} from './character.ts';
import { DEFAULT_MAX_HEALTH } from './constants.ts';

const WIDTH = 30;
const HEIGHT = 40;

/** Mapa 30x40 a partir de uma função que diz se (x, y) é sólido. */
function world(solid: (x: number, y: number) => boolean, waterLevel = 3): World {
  const rows = Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => (solid(x, y) ? '#' : '.')).join(''),
  );
  return { terrain: asciiTerrain(rows), waterLevel };
}

const flat = world((_, y) => y >= 30);

function expectStanding(state: CharacterState, x: number, y: number): void {
  expect(state).toEqual({
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 1,
    health: DEFAULT_MAX_HEALTH,
    params: DEFAULT_CHARACTER_PARAMS,
    alive: true,
    grounded: true,
    deathCause: null,
  });
}

describe('placeCharacter', () => {
  it('fica em pé no chão plano, com vida máxima e parado (R2.1)', () => {
    expectStanding(placeCharacter(flat, 15), 15, 30);
  });

  it('usa a coluna floor(x)', () => {
    expect(placeCharacter(flat, 15.9).x).toBe(15);
  });

  it('fica sobre o ponto mais alto sob o corpo, num degrau (R2.1)', () => {
    // Metade direita (colunas 15+) mais alta: superfície na linha 27.
    const step = world((x, y) => y >= 30 || (x >= 15 && y >= 27));
    expect(placeCharacter(step, 15).y).toBe(27); // corpo nas colunas 9..20: apoia no degrau
    expect(placeCharacter(step, 8).y).toBe(30); // colunas 2..13: só o chão baixo
  });

  it('fica sobre uma ilha acima do chão (R2.1)', () => {
    const island = world((x, y) => y >= 34 || (x >= 10 && x < 20 && y >= 22 && y < 24));
    expect(placeCharacter(island, 15).y).toBe(22);
    expect(placeCharacter(island, 3).y).toBe(34);
  });

  it('aceita chão na própria linha da água, sem tocá-la', () => {
    // waterY = 40 - 5 = 35; pés em 35, corpo nas linhas 15..34.
    expect(
      placeCharacter(
        world((_, y) => y >= 35, 5),
        15,
      ).y,
    ).toBe(35);
  });

  it('recusa coluna alagada (R2.2)', () => {
    expect(() =>
      placeCharacter(
        world((_, y) => y >= 36, 5),
        15,
      ),
    ).toThrow(RangeError);
  });

  it('recusa coluna sem terreno (R2.2)', () => {
    expect(() =>
      placeCharacter(
        world(() => false),
        15,
      ),
    ).toThrow(RangeError);
  });

  it('recusa coluna sem espaço para o corpo (R2.2)', () => {
    // Vão de 16 linhas entre o teto e o chão: o corpo tem 20.
    expect(() =>
      placeCharacter(
        world((_, y) => y < 10 || y >= 26),
        15,
      ),
    ).toThrow(RangeError);
  });

  it('recusa colunas fora do mapa (R2.2)', () => {
    expect(() => placeCharacter(flat, -1)).toThrow(RangeError);
    expect(() => placeCharacter(flat, WIDTH)).toThrow(RangeError);
  });

  it('aplica parâmetros parciais sobre os padrões (R1.3)', () => {
    const strong = placeCharacter(flat, 15, { maxHealth: 150 });
    expect(strong.params).toEqual({ maxHealth: 150, walkSpeedMultiplier: 1 });
    expect(strong.health).toBe(150);
    const fast = placeCharacter(flat, 15, { walkSpeedMultiplier: 1.4 });
    expect(fast.params).toEqual({ maxHealth: DEFAULT_MAX_HEALTH, walkSpeedMultiplier: 1.4 });
  });

  it('recusa parâmetros inválidos', () => {
    expect(() => placeCharacter(flat, 15, { maxHealth: 0 })).toThrow(RangeError);
    expect(() => placeCharacter(flat, 15, { maxHealth: 10.5 })).toThrow(RangeError);
    expect(() => placeCharacter(flat, 15, { walkSpeedMultiplier: 0 })).toThrow(RangeError);
  });

  it('aceita a direção inicial', () => {
    expect(placeCharacter(flat, 15, {}, -1).facing).toBe(-1);
  });
});

describe('serialização (R1.4)', () => {
  it('volta do JSON sem perda e com o mesmo hash', () => {
    const state: CharacterState = {
      ...placeCharacter(flat, 15, { walkSpeedMultiplier: 1.4 }),
      x: 15.4,
      vy: 0.2 + 0.1,
      grounded: false,
    };
    const restored = JSON.parse(JSON.stringify(state)) as CharacterState;
    expect(restored).toEqual(state);
    expect(characterHash(restored)).toBe(characterHash(state));
  });
});

describe('characterHash', () => {
  const base = placeCharacter(flat, 15);

  it('tem sempre 8 dígitos hexadecimais', () => {
    expect(characterHash(base)).toMatch(/^[0-9a-f]{8}$/);
    for (let x = 0; x < WIDTH; x++) {
      expect(characterHash({ ...base, x })).toMatch(/^[0-9a-f]{8}$/);
    }
  });

  it('é igual para estados iguais', () => {
    expect(characterHash(placeCharacter(flat, 15))).toBe(characterHash(base));
  });

  it('trata -0 como 0, como o JSON', () => {
    expect(characterHash({ ...base, vx: -0 })).toBe(characterHash(base));
  });

  it('muda ao alterar qualquer campo', () => {
    const variants: CharacterState[] = [
      { ...base, x: 15.000001 },
      { ...base, y: 31 },
      { ...base, vx: 1 },
      { ...base, vy: 0.1 },
      { ...base, facing: -1 },
      { ...base, health: 99 },
      { ...base, params: { ...base.params, maxHealth: 101 } },
      { ...base, params: { ...base.params, walkSpeedMultiplier: 1.1 } },
      { ...base, alive: false },
      { ...base, grounded: false },
      { ...base, deathCause: 'fall' },
      { ...base, deathCause: 'water' },
      { ...base, deathCause: 'out-of-map' },
    ];
    const hashes = new Set([base, ...variants].map(characterHash));
    expect(hashes.size).toBe(variants.length + 1);
  });
});
