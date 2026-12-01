import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_PARAMS, type CharacterState } from '../character/character.ts';
import { createTerrain } from '../terrain/terrain.ts';
import type { World } from '../world.ts';
import { aimDirection } from './aim.ts';
import { AIM_UNITS_PER_DEGREE, PROJECTILE_GRAVITY, WIND_MAX, WIND_MAX_ACCEL } from './constants.ts';
import { createFighter } from './fighter.ts';
import {
  spawnProjectile,
  stepProjectile,
  type ProjectileOutcome,
  type ProjectileState,
} from './projectile.ts';
import { BAZOOKA } from './weapons.ts';

/** Céu vazio de 2000x1000, sem água (nível 0: a água começa no fundo). */
const sky: World = { terrain: createTerrain(2000, 1000), waterLevel: 0 };

const shooter: CharacterState = {
  x: 500,
  y: 600,
  vx: 0,
  vy: 0,
  facing: 1,
  health: 100,
  params: DEFAULT_CHARACTER_PARAMS,
  alive: true,
  grounded: true,
  deathCause: null,
};

function projectile(fields: Partial<ProjectileState>): ProjectileState {
  return {
    x: 500,
    y: 500,
    vx: 0,
    vy: 0,
    weapon: 'bazooka',
    wind: 0,
    owner: 0,
    leftOwner: true,
    ...fields,
  };
}

/** Voa até sair do estado "flying" ou até `max` passos; devolve as posições e o desfecho. */
function fly(
  start: ProjectileState,
  world: World,
  max = 2000,
): { path: ProjectileState[]; outcome: ProjectileOutcome } {
  const path: ProjectileState[] = [];
  let p = start;
  for (let i = 0; i < max; i++) {
    const outcome = stepProjectile(p, [], world);
    if (outcome.kind !== 'flying') return { path, outcome };
    p = outcome.projectile;
    path.push(p);
  }
  return { path, outcome: { kind: 'flying', projectile: p } };
}

describe('spawnProjectile (R3.1)', () => {
  it('nasce no centro do corpo, com aimDirection × força × maxSpeed', () => {
    const aim = 30 * AIM_UNITS_PER_DEGREE;
    for (const facing of [1, -1] as const) {
      const f = createFighter({ ...shooter, facing }, aim);
      const p = spawnProjectile(f, 3, 0.5, 'bazooka', -40);
      const dir = aimDirection(aim, facing);
      expect(p).toEqual({
        x: 500,
        y: 590,
        vx: dir.x * 0.5 * BAZOOKA.maxSpeed,
        vy: dir.y * 0.5 * BAZOOKA.maxSpeed,
        weapon: 'bazooka',
        wind: -40,
        owner: 3,
        leftOwner: false,
      });
    }
  });

  it('com força máxima, a velocidade é a máxima da arma', () => {
    const p = spawnProjectile(createFighter(shooter, 0), 0, 1, 'bazooka', 0);
    expect(p.vx).toBe(BAZOOKA.maxSpeed);
    expect(p.vy).toBe(0);
  });
});

describe('stepProjectile: voo (R4.1, R4.2)', () => {
  it('sem vento: vx constante, vy cresce PROJECTILE_GRAVITY por passo', () => {
    const { path } = fly(projectile({ vx: 6, vy: -8 }), sky, 60);
    let vy = -8;
    let y = 500;
    path.forEach((p, i) => {
      vy += PROJECTILE_GRAVITY;
      y += vy;
      expect(p.vx).toBe(6);
      expect(p.vy).toBe(vy);
      expect(p.x).toBeCloseTo(500 + 6 * (i + 1), 9);
      expect(p.y).toBeCloseTo(y, 9);
    });
    expect(path).toHaveLength(60);
  });

  it('com vento: vx muda WIND_MAX_ACCEL × vento / WIND_MAX × sensibilidade por passo', () => {
    const { path } = fly(projectile({ vx: 6, vy: -8, wind: 50 }), sky, 40);
    const accel = (50 / WIND_MAX) * WIND_MAX_ACCEL * BAZOOKA.windSensitivity;
    path.forEach((p, i) => expect(p.vx).toBeCloseTo(6 + accel * (i + 1), 12));
  });

  it('o desvio é proporcional ao vento', () => {
    const drift = (wind: number): number => {
      const calm = fly(projectile({ vx: 6, vy: -8 }), sky, 50).path.at(-1)?.x ?? 0;
      const windy = fly(projectile({ vx: 6, vy: -8, wind }), sky, 50).path.at(-1)?.x ?? 0;
      return windy - calm;
    };
    expect(drift(100)).toBeGreaterThan(0);
    expect(drift(-100)).toBeCloseTo(-drift(100), 9);
    expect(drift(50)).toBeCloseTo(drift(100) / 2, 9);
  });

  it('o vento guardado no projétil não muda durante o voo', () => {
    const { path } = fly(projectile({ vx: 6, vy: -8, wind: -73 }), sky, 30);
    expect(path.every((p) => p.wind === -73)).toBe(true);
  });

  it('em vários subpassos, o passo anda exatamente a velocidade (com gravidade)', () => {
    const outcome = stepProjectile(projectile({ vx: 17.5, vy: -9.25 }), [], sky);
    expect(outcome.kind).toBe('flying');
    if (outcome.kind === 'flying') {
      expect(outcome.projectile.x).toBeCloseTo(517.5, 9);
      expect(outcome.projectile.y).toBeCloseTo(500 - 9.05, 9);
    }
  });
});

describe('stepProjectile: limites do mapa (R4.5, R4.6)', () => {
  it('acima do topo, continua e volta a cair', () => {
    const { path } = fly(projectile({ y: 50, vx: 1, vy: -15 }), sky, 200);
    const top = Math.min(...path.map((p) => p.y));
    expect(top).toBeLessThan(0);
    expect(path.at(-1)?.y ?? 0).toBeGreaterThan(50);
  });

  it('sair pela direita ou pela esquerda → lost: out-of-map', () => {
    expect(fly(projectile({ x: 1990, vx: 5 }), sky).outcome).toEqual({
      kind: 'lost',
      reason: 'out-of-map',
    });
    expect(fly(projectile({ x: 10, vx: -5 }), sky).outcome).toEqual({
      kind: 'lost',
      reason: 'out-of-map',
    });
  });

  it('tocar a água → lost: water', () => {
    const pool: World = { ...sky, waterLevel: 200 };
    const { path, outcome } = fly(projectile({ y: 700, vx: 1 }), pool);
    expect(outcome).toEqual({ kind: 'lost', reason: 'water' });
    expect(path.every((p) => p.y < 800)).toBe(true);
  });
});

describe('ProjectileState: serialização (R3.3)', () => {
  it('volta do JSON sem perda', () => {
    const p = fly(projectile({ vx: 6.3, vy: -7.7, wind: 33 }), sky, 17).path.at(-1);
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });
});
