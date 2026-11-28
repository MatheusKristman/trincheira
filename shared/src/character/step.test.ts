import { describe, expect, it } from 'vitest';
import { carveCircle } from '../terrain/carve.ts';
import { asciiTerrain } from '../testing/asciiTerrain.ts';
import type { World } from '../world.ts';
import { DEFAULT_CHARACTER_PARAMS, placeCharacter, type CharacterState } from './character.ts';
import { boxCollides, isSupported } from './collision.ts';
import { GRAVITY, MAX_FALL_SPEED, STEP_HEIGHT } from './constants.ts';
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

const RIGHT: CharacterIntent = { walk: 1, jump: null, face: null };
const LEFT: CharacterIntent = { walk: -1, jump: null, face: null };

/** Coluna mais à direita ocupada pela caixa com centro em x. */
function rightEdge(x: number): number {
  return Math.floor(x - 6) + 11;
}

describe('stepCharacter: andar (R3.1)', () => {
  const wide = world(80, 40, (_, y) => y >= 30);

  it('anda 1 px por passo nos dois sentidos e fica no chão', () => {
    const start = character({ x: 40, grounded: true });
    const right = run(start, wide, 10, RIGHT);
    right.forEach((s, i) => expect(s).toEqual({ ...start, x: 41 + i }));
    const left = run(start, wide, 10, LEFT);
    left.forEach((s, i) => expect(s).toEqual({ ...start, x: 39 - i, facing: -1 }));
  });

  it('aplica o multiplicador de velocidade (1,4 px por passo)', () => {
    const params = { ...DEFAULT_CHARACTER_PARAMS, walkSpeedMultiplier: 1.4 };
    const start = character({ x: 20, grounded: true, params });
    const end = run(start, wide, 10, RIGHT).at(-1);
    // Mesma sequência de somas que a simulação: pedaços de 1 e 0,4 px.
    let expected = 20;
    for (let i = 0; i < 10; i++) expected = expected + 1 + 0.4;
    expect(end?.x).toBe(expected);
    expect(end?.x).toBeCloseTo(34, 10);
    expect(end).toMatchObject({ y: 30, grounded: true, vx: 0, vy: 0 });
  });

  it('andar vira o personagem para o lado do movimento', () => {
    const start = character({ x: 40, grounded: true, facing: 1 });
    expect(stepCharacter(start, LEFT, wide).facing).toBe(-1);
    expect(stepCharacter({ ...start, facing: -1 }, RIGHT, wide).facing).toBe(1);
  });
});

describe('stepCharacter: degraus, paredes e rampas (R3.2, R3.3)', () => {
  /** Chão na linha 30 e um degrau de `h` px a partir da coluna 30. */
  const stepWorld = (h: number): World =>
    world(80, 60, (x, y) => y >= 30 || (x >= 30 && y >= 30 - h));

  it(`sobe um degrau de ${STEP_HEIGHT} px`, () => {
    const w = stepWorld(STEP_HEIGHT);
    const states = run(character({ x: 15, grounded: true }), w, 30, RIGHT);
    for (const s of states) {
      expect(boxCollides(w.terrain, s.x, s.y)).toBe(false);
      expect(s.grounded).toBe(true);
    }
    expect(states.at(-1)).toMatchObject({ x: 45, y: 25 });
  });

  it(`para diante de um degrau de ${STEP_HEIGHT + 1} px, como numa parede`, () => {
    const w = stepWorld(STEP_HEIGHT + 1);
    const states = run(character({ x: 15, grounded: true }), w, 30, RIGHT);
    for (const s of states) expect(boxCollides(w.terrain, s.x, s.y)).toBe(false);
    const end = states.at(-1);
    expect(end).toMatchObject({ y: 30, grounded: true });
    expect(rightEdge(end?.x ?? 0)).toBe(29); // encostado na coluna 30
  });

  /** Rampa: a superfície desce 3 px por coluna para a direita (inclinação máxima gerada). */
  const ramp = world(80, 300, (x, y) => y >= 40 + 3 * x);

  it('desce a rampa sem sair do chão', () => {
    const start = placeCharacter(ramp, 20);
    const states = run(start, ramp, 30, RIGHT);
    for (const s of states) {
      expect(s.grounded).toBe(true);
      expect(isSupported(ramp.terrain, s.x, s.y)).toBe(true);
      expect(boxCollides(ramp.terrain, s.x, s.y)).toBe(false);
    }
    expect(states.at(-1)?.y).toBe(start.y + 90);
  });

  it('sobe a rampa sem sair do chão', () => {
    const start = placeCharacter(ramp, 60);
    const states = run(start, ramp, 30, LEFT);
    for (const s of states) {
      expect(s.grounded).toBe(true);
      expect(boxCollides(ramp.terrain, s.x, s.y)).toBe(false);
    }
    expect(states.at(-1)?.y).toBe(start.y - 90);
  });
});

describe('stepCharacter: borda (R3.4)', () => {
  // Chão só até a coluna 39; depois, abismo.
  const cliff = world(80, 200, (x, y) => x < 40 && y >= 30);

  it('anda para além da borda e cai reto, sem a velocidade de andar', () => {
    const states = run(character({ x: 30, grounded: true }), cliff, 30, RIGHT);
    const fall = states.findIndex((s) => !s.grounded);
    const edge = states[fall];
    expect(edge).toMatchObject({ vx: 0, vy: 0 });
    // A caixa saiu do chão: a coluna mais à esquerda já é a 40.
    expect(Math.floor((edge?.x ?? 0) - 6)).toBe(40);
    // Daí em diante, cai reto: x não muda, mesmo segurando a seta.
    for (const s of states.slice(fall)) expect(s.x).toBe(edge?.x);
    expect((states.at(-1)?.y ?? 0) > 30).toBe(true);
  });

  it(`desce um desnível de até ${STEP_HEIGHT} px sem cair`, () => {
    const ledge = world(80, 60, (x, y) => (x < 40 ? y >= 30 : y >= 30 + STEP_HEIGHT));
    const states = run(character({ x: 30, grounded: true }), ledge, 30, RIGHT);
    expect(states.every((s) => s.grounded)).toBe(true);
    expect(states.at(-1)?.y).toBe(30 + STEP_HEIGHT);
  });

  it(`cai num desnível de ${STEP_HEIGHT + 1} px`, () => {
    const ledge = world(80, 60, (x, y) => (x < 40 ? y >= 30 : y >= 31 + STEP_HEIGHT));
    const states = run(character({ x: 30, grounded: true }), ledge, 30, RIGHT);
    expect(states.some((s) => !s.grounded)).toBe(true);
  });
});

describe('stepCharacter: chão destruído (R5.2)', () => {
  it('uma explosão sob o personagem parado o faz cair no passo seguinte', () => {
    const w = world(60, 120, (_, y) => y >= 30);
    const standing = character({ x: 30, grounded: true });
    expect(stepCharacter(standing, NO_INTENT, w)).toEqual(standing);
    carveCircle(w.terrain, 30, 40, 20);
    const next = stepCharacter(standing, NO_INTENT, w);
    expect(next.grounded).toBe(false);
    expect(next.vy).toBe(GRAVITY);
    expect(next.y).toBeGreaterThan(standing.y);
    // E pousa no fundo da cratera.
    const end = run(next, w, 60).at(-1);
    expect(end?.grounded).toBe(true);
    expect(end?.y).toBeGreaterThan(40);
  });
});

describe('stepCharacter: pulos (R4.1, R4.2, R4.3)', () => {
  const field = world(400, 200, (_, y) => y >= 150);
  const FORWARD: CharacterIntent = { walk: 0, jump: 'forward', face: null };
  const BACKWARD: CharacterIntent = { walk: 0, jump: 'backward', face: null };

  /** Pula a partir de x = 200 e simula até pousar, com `during` como intenção no voo. */
  function jump(
    intent: CharacterIntent,
    facing: 1 | -1,
    during: CharacterIntent = NO_INTENT,
  ): { apex: number; end: CharacterState; steps: number } {
    let s = stepCharacter(placeCharacter(field, 200, {}, facing), intent, field);
    expect(s.grounded).toBe(false);
    let minY = s.y;
    let steps = 1;
    while (!s.grounded && steps < 500) {
      s = stepCharacter(s, during, field);
      minY = Math.min(minY, s.y);
      steps++;
    }
    return { apex: 150 - minY, end: s, steps };
  }

  for (const facing of [1, -1] as const) {
    it(`pulo para frente, virado para ${facing}: sobe ~29 px e alcança ~69 px`, () => {
      const { apex, end, steps } = jump(FORWARD, facing);
      expect(apex).toBeCloseTo(28.9, 9);
      expect(end.x).toBeCloseTo(200 + 69 * facing, 9);
      expect(end).toMatchObject({ y: 150, grounded: true, vx: 0, vy: 0, facing, health: 100 });
      expect(steps).toBe(36);
    });

    it(`pulo para trás, virado para ${facing}: sobe ~73 px e alcança ~43,5 px para trás`, () => {
      const { apex, end, steps } = jump(BACKWARD, facing);
      expect(apex).toBeCloseTo(72.9, 9);
      expect(end.x).toBeCloseTo(200 - (43 + 7 / 15) * facing, 9);
      // O pulo para trás não vira o personagem.
      expect(end).toMatchObject({ y: 150, grounded: true, vx: 0, vy: 0, facing, health: 100 });
      expect(steps).toBe(56);
    });
  }

  /** Rampa subindo para a direita; pula de x = 100 e devolve o avanço em x e em altura. */
  function uphill(slope: number, intent: CharacterIntent, facing: 1 | -1): [number, number] {
    const hill = world(400, 600, (x, y) => y >= 550 - Math.floor(x * slope));
    const start = placeCharacter(hill, 100, {}, facing);
    let s = stepCharacter(start, intent, hill);
    for (let i = 0; i < 300 && !s.grounded; i++) s = stepCharacter(s, NO_INTENT, hill);
    expect(s).toMatchObject({ grounded: true, alive: true, health: 100 });
    return [s.x - start.x, start.y - s.y];
  }

  // Regressão: mover todo o x antes do y zerava o vx de qualquer pulo morro acima.
  it.each([
    [0.5, 40],
    [1, 25],
    [1.5, 10],
  ])(
    'pulo para frente morro acima, em rampa de %f px por coluna, avança mais de %i px',
    (slope, min) => {
      const [dx, dy] = uphill(slope, FORWARD, 1);
      expect(dx).toBeGreaterThan(min);
      expect(dy).toBeGreaterThan(0);
    },
  );

  it('pulo para trás sobe até a rampa mais íngreme do mapa gerado (3 px por coluna)', () => {
    const [dx, dy] = uphill(3, BACKWARD, -1);
    expect(dx).toBeGreaterThan(20);
    expect(dy).toBeGreaterThan(60);
  });

  it('o pulo usa a direção depois de virar no mesmo passo', () => {
    const s = stepCharacter(
      placeCharacter(field, 200, {}, 1),
      { walk: 0, jump: 'forward', face: -1 },
      field,
    );
    expect(s).toMatchObject({ facing: -1, vx: -2, vy: -3.5, grounded: false });
  });

  it('o pulo tem prioridade sobre andar no mesmo passo', () => {
    const s = stepCharacter(
      placeCharacter(field, 200, {}, 1),
      { walk: -1, jump: 'backward', face: null },
      field,
    );
    expect(s).toMatchObject({ x: 200, facing: 1, vx: -0.8, vy: -5.5, grounded: false });
  });

  it('um segundo pulo durante o voo é ignorado', () => {
    for (const again of [FORWARD, BACKWARD]) {
      expect(jump(FORWARD, 1, again)).toEqual(jump(FORWARD, 1));
      expect(jump(BACKWARD, -1, again)).toEqual(jump(BACKWARD, -1));
    }
  });
});

describe('stepCharacter: dano de queda (R6)', () => {
  /**
   * Personagem no ar com os pés em 30,9, logo acima do chão plano (linha 30), e velocidade vy0:
   * pousa neste passo, com impacto
   * min(vy0 + GRAVITY, MAX_FALL_SPEED).
   */
  function landWith(vy0: number, health = 100): CharacterState {
    const s = stepCharacter(character({ y: 30.9, vy: vy0, health }), NO_INTENT, flat);
    expect(s.grounded).toBe(true);
    return s;
  }

  it('impacto igual ao limite não causa dano (R6.2)', () => {
    expect(6.3 + GRAVITY).toBe(6.5); // impacto exatamente no limite
    expect(landWith(6.3).health).toBe(100);
  });

  it('impacto abaixo do limite não causa dano (R6.2)', () => {
    expect(landWith(0).health).toBe(100);
    expect(landWith(5).health).toBe(100);
  });

  it('acima do limite, tira o excesso × FALL_DAMAGE_PER_SPEED, arredondado (R6.1, R6.4)', () => {
    expect(landWith(7.3).health).toBe(90); // impacto 7,5: (1,0 × 10) = 10
    expect(landWith(8.8).health).toBe(75); // impacto 9: 25
    expect(landWith(6.4).health).toBe(99); // impacto 6,6000000000000005: 1,0000000000000053 → 1
    expect(landWith(6.35).health).toBe(100); // impacto 6,55: 0,4999… → 0
  });

  it('queda na velocidade máxima tira 35 (R6.1)', () => {
    expect(landWith(MAX_FALL_SPEED).health).toBe(65);
    // Queda longa de verdade, a partir do repouso.
    const tall = world(30, 600, (_, y) => y >= 590);
    let s = character({ y: 25 });
    for (let i = 0; i < 200 && !s.grounded; i++) s = stepCharacter(s, NO_INTENT, tall);
    expect(s).toMatchObject({ grounded: true, y: 590, health: 65, alive: true });
  });

  it('com vida baixa, a vida vai a 0 e o personagem morre com causa "fall" (R6.3, R6.4)', () => {
    const dead = landWith(MAX_FALL_SPEED, 20);
    expect(dead).toMatchObject({ health: 0, alive: false, deathCause: 'fall', grounded: true });
    const exact = landWith(MAX_FALL_SPEED, 35);
    expect(exact).toMatchObject({ health: 0, alive: false, deathCause: 'fall' });
    // Depois de morto, nada mais muda.
    expect(stepCharacter(dead, { walk: 1, jump: 'forward', face: null }, flat)).toBe(dead);
  });

  it('vida acima do dano sobrevive', () => {
    expect(landWith(MAX_FALL_SPEED, 36)).toMatchObject({
      health: 1,
      alive: true,
      deathCause: null,
    });
  });
});

describe('stepCharacter: água (R7.2)', () => {
  /** Mundo sem terreno de 30x100, com água a partir da linha 80. */
  const pool: World = { ...world(30, 100, () => false), waterLevel: 20 };

  it('cair na água mata ("water"), com vida cheia, no subpasso em que o corpo a toca', () => {
    let s = character({ y: 25 });
    let steps = 0;
    while (s.alive && steps < 100) {
      s = stepCharacter(s, NO_INTENT, pool);
      steps++;
    }
    expect(s).toMatchObject({ alive: false, deathCause: 'water', health: 100 });
    // O corpo ocupa [y - 20, y): toca a água (y >= 80) assim que y > 80, e o subpasso é ≤ 1 px.
    expect(s.y).toBeGreaterThan(80);
    expect(s.y).toBeLessThanOrEqual(81);
    // Morto, nada mais muda.
    expect(stepCharacter(s, { walk: 1, jump: 'forward', face: -1 }, pool)).toBe(s);
  });

  it('com os pés exatamente na linha da água, ainda está vivo', () => {
    const floor: World = { ...world(30, 100, (_, y) => y >= 80), waterLevel: 20 };
    const s = stepCharacter(character({ y: 80, grounded: true }), NO_INTENT, floor);
    expect(s.alive).toBe(true);
  });

  it('andar rampa abaixo até a água também mata, mesmo no chão', () => {
    // Rampa descendo 3 px por coluna; água a partir da linha 150.
    const ramp: World = { ...world(80, 300, (x, y) => y >= 40 + 3 * x), waterLevel: 150 };
    let s = placeCharacter(ramp, 20);
    let steps = 0;
    while (s.alive && steps < 100) {
      s = stepCharacter(s, RIGHT, ramp);
      steps++;
    }
    expect(s).toMatchObject({ alive: false, deathCause: 'water', grounded: true, health: 100 });
    expect(s.y).toBeGreaterThan(150);
    expect(s.y).toBeLessThanOrEqual(150 + STEP_HEIGHT);
  });
});

describe('stepCharacter: sair do mapa (R8.1, R8.2)', () => {
  const sky = world(80, 400, () => false);

  for (const dir of [1, -1] as const) {
    it(`sair inteiramente pelo lado ${dir} mata com causa "out-of-map"`, () => {
      let s = character({ x: dir === 1 ? 75 : 5, y: 50, vx: 2 * dir });
      const xs: number[] = [];
      while (s.alive && xs.length < 100) {
        s = stepCharacter(s, NO_INTENT, sky);
        xs.push(s.x);
      }
      expect(s).toMatchObject({ alive: false, deathCause: 'out-of-map', health: 100 });
      if (dir === 1) {
        expect(s.x - 6).toBe(80); // borda esquerda do corpo exatamente na largura
      } else {
        expect(s.x + 6).toBe(0);
      }
    });
  }

  it('com metade do corpo para fora, continua vivo', () => {
    const s = stepCharacter(character({ x: 80, y: 50 }), NO_INTENT, sky);
    expect(s.alive).toBe(true);
    const left = stepCharacter(character({ x: 0, y: 50 }), NO_INTENT, sky);
    expect(left.alive).toBe(true);
  });

  it('andando para além da borda do mapa, morre ao sair inteiro, sem chegar a cair', () => {
    const plain = world(80, 100, (_, y) => y >= 30);
    let s = character({ x: 60, grounded: true });
    let steps = 0;
    while (s.alive && steps < 100) {
      s = stepCharacter(s, RIGHT, plain);
      if (s.alive) expect(s.grounded).toBe(true);
      steps++;
    }
    expect(s).toMatchObject({ alive: false, deathCause: 'out-of-map', x: 86, y: 30 });
  });

  it('subir acima do topo não mata: volta a cair e pousa vivo', () => {
    // Chão na linha 60: o pulo para trás (~73 px) leva os pés acima do topo do mapa.
    const low = world(200, 100, (_, y) => y >= 60);
    let s = stepCharacter(placeCharacter(low, 100), { walk: 0, jump: 'backward', face: null }, low);
    let minY = s.y;
    let steps = 0;
    while (!s.grounded && steps < 200) {
      s = stepCharacter(s, NO_INTENT, low);
      minY = Math.min(minY, s.y);
      expect(s.alive).toBe(true);
      steps++;
    }
    expect(minY).toBeLessThan(0);
    expect(s).toMatchObject({ grounded: true, alive: true, y: 60, health: 100 });
  });
});
