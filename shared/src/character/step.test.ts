import { describe, expect, it } from 'vitest';
import { asciiTerrain } from '../testing/asciiTerrain.ts';
import type { World } from '../world.ts';
import { DEFAULT_CHARACTER_PARAMS, type CharacterState } from './character.ts';
import { boxCollides, isSupported } from './collision.ts';
import { GRAVITY, MAX_FALL_SPEED } from './constants.ts';
import { NO_INTENT, stepCharacter, type CharacterIntent } from './step.ts';

/** Mapa a partir de uma função que diz se (x, y) é sólido. Sem água (nível 0). */
function world(width: number, height: number, solid: (x: number, y: number) => boolean): World {
  const rows = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => (solid(x, y) ? '#' : '.')).join(''),
  );
  return { terrain: asciiTerrain(rows), waterLevel: 0 };
}

function character(fields: Partial<CharacterState>): CharacterState {
  return {
    x: 15,
    y: 30,
    vx: 0,
    vy: 0,
    facing: 1,
    health: 100,
    params: DEFAULT_CHARACTER_PARAMS,
    alive: true,
    grounded: false,
    deathCause: null,
    ...fields,
  };
}

/** Roda `steps` passos com a mesma intenção e devolve todos os estados (sem o inicial). */
function run(
  state: CharacterState,
  w: World,
  steps: number,
  intent: CharacterIntent = NO_INTENT,
): CharacterState[] {
  const states: CharacterState[] = [];
  let s = state;
  for (let i = 0; i < steps; i++) {
    s = stepCharacter(s, intent, w);
    states.push(s);
  }
  return states;
}

const ALL_INTENTS: CharacterIntent[] = [
  { walk: 1, jump: null, face: null },
  { walk: -1, jump: null, face: null },
  { walk: 0, jump: 'forward', face: null },
  { walk: 0, jump: 'backward', face: null },
  { walk: 0, jump: null, face: -1 },
];

const flat = world(30, 40, (_, y) => y >= 30);

describe('stepCharacter: personagem morto (R8.3)', () => {
  it('devolve o mesmo estado para qualquer intenção, sem simular', () => {
    const dead = character({ alive: false, deathCause: 'fall', health: 0, y: 10, vy: 5 });
    for (const intent of [NO_INTENT, ...ALL_INTENTS]) {
      expect(stepCharacter(dead, intent, flat)).toBe(dead);
    }
  });
});

describe('stepCharacter: virar no chão (R3.6)', () => {
  it('face muda só a direção', () => {
    const standing = character({ grounded: true });
    const turned = stepCharacter(standing, { walk: 0, jump: null, face: -1 }, flat);
    expect(turned).toEqual({ ...standing, facing: -1 });
    const back = stepCharacter(turned, { walk: 0, jump: null, face: 1 }, flat);
    expect(back).toEqual(standing);
  });

  it('parado no chão sem intenção, nada muda', () => {
    const standing = character({ grounded: true });
    expect(stepCharacter(standing, NO_INTENT, flat)).toEqual(standing);
  });
});

describe('stepCharacter: gravidade (R5.1)', () => {
  const sky = world(30, 600, () => false);

  it('vy cresce GRAVITY por passo e para em MAX_FALL_SPEED', () => {
    const states = run(character({ y: 25 }), sky, 70);
    let expected = 0;
    for (const s of states) {
      expected = Math.min(expected + GRAVITY, MAX_FALL_SPEED);
      expect(s.vy).toBe(expected);
      expect(s.grounded).toBe(false);
    }
    expect(states.at(-1)?.vy).toBe(MAX_FALL_SPEED);
  });

  it('cai a distância de vy em cada passo', () => {
    const before = character({ y: 25, vy: 4.4 });
    const after = stepCharacter(before, NO_INTENT, sky);
    expect(after.y).toBeCloseTo(25 + 4.6, 10);
  });
});

describe('stepCharacter: colisão no ar', () => {
  it('na velocidade máxima, pousa sobre chão de 1 px sem atravessar (R5.3, R4.6)', () => {
    const thin = world(30, 400, (_, y) => y === 300);
    let s = character({ y: 250, vy: MAX_FALL_SPEED });
    for (let i = 0; i < 20 && !s.grounded; i++) {
      s = stepCharacter(s, NO_INTENT, thin);
      expect(s.y).toBeLessThanOrEqual(300);
    }
    expect(s).toMatchObject({ grounded: true, y: 300, vx: 0, vy: 0 });
  });

  it('em qualquer fração de posição inicial, não atravessa o chão de 1 px (R5.3)', () => {
    const thin = world(30, 400, (_, y) => y === 300);
    for (let k = 0; k < 10; k++) {
      let s = character({ y: 250 + k / 10, vy: MAX_FALL_SPEED });
      for (let i = 0; i < 20 && !s.grounded; i++) s = stepCharacter(s, NO_INTENT, thin);
      expect(s.grounded).toBe(true);
      expect(s.y).toBe(300);
    }
  });

  it('batida lateral zera vx e continua caindo (R4.5)', () => {
    // Parede nas colunas 20+; a caixa em x = 12 ocupa as colunas 6..17.
    const wall = world(40, 200, (x) => x >= 20);
    const states = run(character({ x: 12, y: 40, vx: 2 }), wall, 5);
    const hit = states.findIndex((s) => s.vx === 0);
    expect(hit).toBeGreaterThan(0);
    for (const s of states) expect(boxCollides(wall.terrain, s.x, s.y)).toBe(false);
    const afterHit = states.slice(hit);
    expect(afterHit.every((s) => s.vx === 0 && !s.grounded)).toBe(true);
    // Encostado na parede: a caixa termina na coluna 19.
    expect(Math.floor((afterHit[0]?.x ?? 0) - 6) + 11).toBe(19);
    // E segue caindo.
    expect((afterHit.at(-1)?.y ?? 0) > (afterHit[0]?.y ?? 0)).toBe(true);
  });

  it('batida de cabeça zera vy e volta a cair (R4.4)', () => {
    // Teto nas linhas 0..9; a caixa com pés em 35 ocupa as linhas 15..34.
    const ceiling = world(30, 200, (_, y) => y < 10);
    const states = run(character({ y: 35, vy: -3.5 }), ceiling, 6);
    const hit = states.findIndex((s) => s.vy === 0);
    expect(hit).toBeGreaterThanOrEqual(0);
    const top = states[hit];
    // A cabeça para encostada no teto: a primeira linha do corpo é a 10.
    expect(Math.floor(top?.y ?? 0) - 20).toBe(10);
    expect(states[hit + 1]?.vy).toBe(GRAVITY);
    for (const s of states) expect(boxCollides(ceiling.terrain, s.x, s.y)).toBe(false);
  });

  it('pouso zera vx e vy, marca o chão e fica apoiado (R4.6)', () => {
    const states = run(character({ y: 10, vx: 1 }), flat, 30);
    const landed = states.find((s) => s.grounded);
    expect(landed).toMatchObject({ y: 30, vx: 0, vy: 0, grounded: true });
    expect(isSupported(flat.terrain, landed?.x ?? 0, landed?.y ?? 0)).toBe(true);
    // Depois do pouso, fica parado.
    expect(states.at(-1)).toEqual(landed);
  });
});

describe('stepCharacter: sem controle no ar (R3.5, R4.3)', () => {
  it('intenções de andar, pular e virar não mudam a trajetória', () => {
    const start = character({ y: 5, vx: 0.8, vy: -2 });
    const reference = run(start, flat, 40);
    for (const intent of ALL_INTENTS) {
      expect(run(start, flat, 40, intent)).toEqual(reference);
    }
  });
});

describe('stepCharacter: função pura', () => {
  it('não altera o estado recebido', () => {
    const start = character({ y: 10, vx: 1 });
    Object.freeze(start);
    Object.freeze(start.params);
    const snapshot = JSON.stringify(start);
    let s = start;
    for (let i = 0; i < 30; i++) s = stepCharacter(s, NO_INTENT, flat);
    expect(JSON.stringify(start)).toBe(snapshot);
    expect(s).not.toBe(start);
  });
});
