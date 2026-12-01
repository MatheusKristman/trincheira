import { describe, expect, it } from 'vitest';
import { placeCharacter, type CharacterState } from '../character/character.ts';
import { isSupported } from '../character/collision.ts';
import { AIM_SPEED, AIM_UNITS_PER_DEGREE } from '../combat/constants.ts';
import { createFighter, type Fighter } from '../combat/fighter.ts';
import type { ProjectileState } from '../combat/projectile.ts';
import { BAZOOKA } from '../combat/weapons.ts';
import { SOLID, createTerrain, terrainHash } from '../terrain/terrain.ts';
import type { World } from '../world.ts';
import {
  IDLE_INTENT,
  createSimulation,
  simulationHash,
  stepSimulation,
  type PlayerIntent,
  type SimulationEvent,
  type SimulationState,
} from './simulation.ts';

/** Mapa largura × 300, chão a partir da linha 250, água `waterLevel` px acima do fundo. */
function world(width = 600, waterLevel = 0): World {
  const terrain = createTerrain(width, 300);
  terrain.cells.fill(SOLID, 250 * width);
  return { terrain, waterLevel };
}

function fighterAt(w: World, x: number, facing: 1 | -1 = 1, aim = 0): Fighter {
  return createFighter(placeCharacter(w, x, {}, facing), aim);
}

const intent = (fields: Partial<PlayerIntent>): PlayerIntent => ({ ...IDLE_INTENT, ...fields });
const HOLD = intent({ fire: true });

/** Roda `steps` passos; `intentsAt(t)` dá as intenções do passo t. Junta todos os eventos. */
function run(
  start: SimulationState,
  w: World,
  steps: number,
  intentsAt: (t: number) => readonly (PlayerIntent | undefined)[] = () => [],
): { state: SimulationState; events: SimulationEvent[]; states: SimulationState[] } {
  let state = start;
  const events: SimulationEvent[] = [];
  const states: SimulationState[] = [];
  for (let t = 0; t < steps; t++) {
    const result = stepSimulation(state, intentsAt(t), w);
    state = result.state;
    events.push(...result.events);
    states.push(state);
  }
  return { state, events, states };
}

/** Projétil caindo reto em (x, y), já fora de qualquer dono. */
function falling(x: number, y: number): ProjectileState {
  return { x, y, vx: 0, vy: 5, weapon: 'bazooka', wind: 0, owner: -1, leftOwner: true };
}

const character = (s: SimulationState, i = 0): CharacterState =>
  (s.fighters[i] as Fighter).character;

describe('createSimulation', () => {
  it('começa no passo 0, sem projétil', () => {
    const w = world();
    const f = fighterAt(w, 100);
    expect(createSimulation([f], 30)).toEqual({
      tick: 0,
      wind: 30,
      fighters: [f],
      projectile: null,
    });
  });

  it('recusa vento fora da faixa ou não inteiro', () => {
    expect(() => createSimulation([], 101)).toThrow(RangeError);
    expect(() => createSimulation([], -101)).toThrow(RangeError);
    expect(() => createSimulation([], 0.5)).toThrow(RangeError);
  });
});

describe('stepSimulation: intenções (R1.5, R2.4)', () => {
  it('anda e mira no mesmo passo', () => {
    const w = world();
    const { state } = run(createSimulation([fighterAt(w, 100)]), w, 1, () => [
      intent({ walk: 1, aim: 1 }),
    ]);
    expect(state.fighters[0]).toMatchObject({ aim: AIM_SPEED, character: { x: 101 } });
    expect(state.tick).toBe(1);
  });

  it('durante a carga, andar, pular e virar são ignorados', () => {
    const w = world();
    const start = createSimulation([fighterAt(w, 100)]);
    const { state } = run(start, w, 10, () => [
      intent({ walk: -1, jump: 'forward', face: -1, fire: true }),
    ]);
    expect(state.fighters[0]?.charge).toBe(10);
    expect(character(state)).toEqual(character(start));
  });

  it('lutador sem intenção fica parado', () => {
    const w = world();
    const start = createSimulation([fighterAt(w, 100), fighterAt(w, 300)]);
    const { state } = run(start, w, 5, () => [intent({ walk: 1 })]);
    expect(character(state, 1)).toEqual(character(start, 1));
  });
});

describe('stepSimulation: disparo (R3.2)', () => {
  it('soltar o botão cria o projétil e o evento "fired"; ele só voa no passo seguinte', () => {
    const w = world();
    const start = createSimulation([fighterAt(w, 100, 1, 30 * AIM_UNITS_PER_DEGREE)]);
    const charged = run(start, w, 20, () => [HOLD]).state;
    const fired = stepSimulation(charged, [IDLE_INTENT], w);
    expect(fired.events).toEqual([{ type: 'fired', fighter: 0 }]);
    expect(fired.state.projectile).toMatchObject({ x: 100, y: 240, owner: 0, leftOwner: false });
    const next = stepSimulation(fired.state, [], w).state;
    expect(next.projectile?.x).toBeGreaterThan(100);
  });

  it('não dispara outro enquanto há projétil em voo', () => {
    const w = world();
    const start = createSimulation([
      fighterAt(w, 100, 1, 60 * AIM_UNITS_PER_DEGREE),
      fighterAt(w, 400),
    ]);
    const fired = run(start, w, 61, (t) => [t < 60 ? HOLD : IDLE_INTENT]).state;
    expect(fired.projectile).not.toBeNull();
    // O segundo lutador segura o botão enquanto o projétil voa: não carrega.
    const { state, events } = run(fired, w, 30, () => [IDLE_INTENT, HOLD]);
    expect(state.fighters[1]?.charge).toBe(0);
    expect(events.filter((e) => e.type === 'fired')).toHaveLength(0);
  });

  it('dois disparos no mesmo passo: só o primeiro lutador atira', () => {
    const w = world();
    const start = createSimulation([fighterAt(w, 100), fighterAt(w, 400, -1)]);
    const charged = run(start, w, 10, () => [HOLD, HOLD]).state;
    const { state, events } = stepSimulation(charged, [IDLE_INTENT, IDLE_INTENT], w);
    expect(events).toEqual([{ type: 'fired', fighter: 0 }]);
    expect(state.projectile?.owner).toBe(0);
    expect(state.fighters[1]).toMatchObject({ charge: 0 });
  });
});

describe('stepSimulation: projétil (R4.6, R5, R6)', () => {
  it('impacto: evento "explosion" com o rect, cratera no terreno e projétil removido', () => {
    const w = world();
    const before = terrainHash(w.terrain);
    const start = { ...createSimulation([]), projectile: falling(300, 240) };
    const { state, events } = run(start, w, 5);
    expect(state.projectile).toBeNull();
    const explosion = events.find((e) => e.type === 'explosion');
    expect(explosion).toMatchObject({ radius: BAZOOKA.explosionRadius });
    expect(explosion && 'rect' in explosion && explosion.rect).toBeTruthy();
    expect(terrainHash(w.terrain)).not.toBe(before);
  });

  it('projétil perdido: evento "projectile-lost", sem cratera', () => {
    const w = world(400);
    const before = terrainHash(w.terrain);
    const start = createSimulation([fighterAt(w, 350)]);
    const { state, events } = run(start, w, 120, (t) => [t < 89 ? HOLD : IDLE_INTENT]);
    expect(events).toContainEqual({ type: 'projectile-lost', reason: 'out-of-map' });
    expect(events.some((e) => e.type === 'explosion')).toBe(false);
    expect(state.projectile).toBeNull();
    expect(terrainHash(w.terrain)).toBe(before);
  });

  it('explosão sob um personagem parado o faz cair no passo seguinte (R6.2)', () => {
    const w = world();
    // Explosão abaixo do chão, ao lado: a cratera tira o chão sob os pés.
    const start = { ...createSimulation([fighterAt(w, 300)]), projectile: falling(330, 260) };
    const hit = run(start, w, 1);
    expect(hit.events.some((e) => e.type === 'explosion')).toBe(true);
    expect(isSupported(w.terrain, character(hit.state).x, character(hit.state).y)).toBe(false);
    const next = stepSimulation(hit.state, [], w).state;
    expect(character(next).grounded).toBe(false);
  });

  it('o tiro aos próprios pés machuca o atirador (R7.1)', () => {
    const w = world();
    const start = createSimulation([fighterAt(w, 300, 1, -90 * AIM_UNITS_PER_DEGREE)]);
    const { state, events } = run(start, w, 40, (t) => [t < 20 ? HOLD : IDLE_INTENT]);
    expect(events.some((e) => e.type === 'explosion')).toBe(true);
    expect(character(state).health).toBeLessThan(100);
  });
});

describe('stepSimulation: empurrão (R8.3, R8.4)', () => {
  it('o personagem arremessado pousa com dano de queda', () => {
    const w = world();
    // Explosão logo abaixo dos pés: empurrão quase máximo para cima.
    const start = { ...createSimulation([fighterAt(w, 300)]), projectile: falling(300, 245) };
    const blast = run(start, w, 1).state;
    const afterBlast = character(blast).health;
    expect(character(blast).grounded).toBe(false);
    let state = blast;
    for (let i = 0; i < 300 && !character(state).grounded; i++) {
      state = stepSimulation(state, [], w).state;
    }
    expect(character(state).grounded).toBe(true);
    expect(character(state).health).toBeLessThan(afterBlast);
  });

  it('arremessado para fora do mapa, morre', () => {
    const w = world(400);
    const start = { ...createSimulation([fighterAt(w, 390)]), projectile: falling(372, 235) };
    const { state } = run(start, w, 300);
    expect(character(state)).toMatchObject({ alive: false, deathCause: 'out-of-map' });
  });

  it('arremessado na água, morre', () => {
    // Sem chão à direita: um poço com água.
    const w = world(600, 40);
    for (let y = 0; y < 300; y++) w.terrain.cells.fill(0, y * 600 + 320, y * 600 + 600);
    const start = { ...createSimulation([fighterAt(w, 300)]), projectile: falling(282, 235) };
    const { state } = run(start, w, 300);
    expect(character(state)).toMatchObject({ alive: false, deathCause: 'water' });
  });
});

describe('stepSimulation: vento (R4.3)', () => {
  it('com vento máximo, um personagem no ar segue a mesma trajetória que sem vento', () => {
    const w = world();
    const flying = {
      ...fighterAt(w, 300),
      character: {
        ...character(createSimulation([fighterAt(w, 300)])),
        y: 100,
        vx: 1.5,
        grounded: false,
      },
    };
    const calm = run(createSimulation([flying], 0), w, 60).states.map((s) => character(s));
    const windy = run(createSimulation([flying], 100), w, 60).states.map((s) => character(s));
    expect(windy).toEqual(calm);
  });
});

describe('stepSimulation: função pura e hash (R10)', () => {
  it('não altera o estado recebido', () => {
    const w = world();
    const start = createSimulation([fighterAt(w, 100), fighterAt(w, 300)], -20);
    const snapshot = JSON.stringify(start);
    run(start, w, 200, (t) => [t < 30 ? HOLD : intent({ walk: 1 })]);
    expect(JSON.stringify(start)).toBe(snapshot);
  });

  it('o hash muda com cada campo do estado', () => {
    const w = world();
    const f = fighterAt(w, 100);
    const base: SimulationState = { ...createSimulation([f]), projectile: falling(10, 10) };
    const variants: SimulationState[] = [
      { ...base, tick: 1 },
      { ...base, wind: 1 },
      { ...base, fighters: [] },
      { ...base, fighters: [{ ...f, aim: 4 }] },
      { ...base, fighters: [{ ...f, charge: 1 }] },
      { ...base, fighters: [{ ...f, fireLocked: true }] },
      { ...base, fighters: [{ ...f, character: { ...f.character, health: 99 } }] },
      { ...base, projectile: null },
      { ...base, projectile: { ...falling(10, 10), x: 11 } },
      { ...base, projectile: { ...falling(10, 10), y: 11 } },
      { ...base, projectile: { ...falling(10, 10), vx: 1 } },
      { ...base, projectile: { ...falling(10, 10), vy: 1 } },
      { ...base, projectile: { ...falling(10, 10), wind: 5 } },
      { ...base, projectile: { ...falling(10, 10), owner: 0 } },
      { ...base, projectile: { ...falling(10, 10), leftOwner: false } },
    ];
    const hashes = new Set([base, ...variants].map(simulationHash));
    expect(hashes.size).toBe(variants.length + 1);
    expect(simulationHash(base)).toMatch(/^[0-9a-f]{8}$/);
  });
});
