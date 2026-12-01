import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_PARAMS, type CharacterState } from '../character/character.ts';
import { carveCircle } from '../terrain/carve.ts';
import { SOLID, createTerrain, terrainHash } from '../terrain/terrain.ts';
import type { World } from '../world.ts';
import { KNOCKBACK_MIN_UP } from './constants.ts';
import { explode, explosionEffect } from './explosion.ts';
import { BAZOOKA } from './weapons.ts';

// Personagem com os pés em (100, 100): corpo nas colunas 94..105 e linhas 80..99, ou seja, a
// caixa contínua [94, 106) × [80, 100). Centro do corpo em (100, 90).
const target: CharacterState = {
  x: 100,
  y: 100,
  vx: 0,
  vy: 0,
  facing: 1,
  health: 100,
  params: DEFAULT_CHARACTER_PARAMS,
  alive: true,
  grounded: true,
  deathCause: null,
};

function solidWorld(): World {
  const terrain = createTerrain(300, 200);
  terrain.cells.fill(SOLID);
  return { terrain, waterLevel: 0 };
}

describe('explosionEffect: dano (R7.2, R7.3)', () => {
  it('dano máximo com o centro dentro do corpo', () => {
    expect(explosionEffect(target, 100, 90, BAZOOKA).damage).toBe(BAZOOKA.maxDamage);
    expect(explosionEffect(target, 95.5, 81, BAZOOKA).damage).toBe(BAZOOKA.maxDamage);
  });

  it('acerto no pé conta como em cheio', () => {
    expect(explosionEffect(target, 100, 100, BAZOOKA).damage).toBe(BAZOOKA.maxDamage);
  });

  it('metade a meio raio, contando do ponto mais próximo do corpo', () => {
    // Borda direita do corpo em x = 106; 20 px dela.
    expect(explosionEffect(target, 126, 90, BAZOOKA).damage).toBe(25);
    // Abaixo dos pés, 20 px.
    expect(explosionEffect(target, 100, 120, BAZOOKA).damage).toBe(25);
  });

  it('zero na borda do raio e fora dele, sem empurrão', () => {
    for (const [cx, cy] of [
      [146, 90],
      [200, 90],
      [100, 40],
    ] as const) {
      expect(explosionEffect(target, cx, cy, BAZOOKA)).toEqual({
        damage: 0,
        kickX: 0,
        kickY: 0,
        hit: false,
      });
    }
  });

  it('arredonda o dano para inteiro', () => {
    // d = 13: 50 × (1 − 13/40) = 33,75 → 34.
    expect(explosionEffect(target, 119, 90, BAZOOKA).damage).toBe(34);
  });

  it('personagem morto não sofre efeito', () => {
    const dead = { ...target, alive: false, health: 0, deathCause: 'fall' as const };
    expect(explosionEffect(dead, 100, 90, BAZOOKA).hit).toBe(false);
  });
});

describe('explosionEffect: empurrão (R8.1, R8.5)', () => {
  it('empurra para longe do centro, com a componente mínima para cima', () => {
    // Explosão à esquerda, na altura do centro do corpo: direção (1, 0) vira (1, −0,3) normalizado.
    const e = explosionEffect(target, 80, 90, BAZOOKA);
    const norm = Math.sqrt(1 + KNOCKBACK_MIN_UP * KNOCKBACK_MIN_UP);
    const strength = BAZOOKA.maxKnockback * (1 - 14 / 40);
    expect(e.kickX).toBeCloseTo(strength / norm, 12);
    expect(e.kickY).toBeCloseTo((-KNOCKBACK_MIN_UP * strength) / norm, 12);
  });

  it('para a esquerda quando a explosão está à direita', () => {
    const e = explosionEffect(target, 120, 90, BAZOOKA);
    expect(e.kickX).toBeLessThan(0);
    expect(e.kickY).toBeLessThan(0);
  });

  it('atingido de cima: o empurrão é para cima, não contra o chão', () => {
    const e = explosionEffect(target, 100, 60, BAZOOKA);
    expect(e.kickX).toBe(0);
    expect(e.kickY).toBeCloseTo(-BAZOOKA.maxKnockback * 0.5, 12);
  });

  it('explosão abaixo e ao lado mantém a direção, que já é bem para cima', () => {
    const e = explosionEffect(target, 90, 110, BAZOOKA);
    // Direção (10, −20)/√500.
    const ratio = e.kickY / e.kickX;
    expect(ratio).toBeCloseTo(-2, 12);
  });

  it('centros coincidentes: reto para cima, com o empurrão máximo', () => {
    expect(explosionEffect(target, 100, 90, BAZOOKA)).toMatchObject({
      kickX: 0,
      kickY: -BAZOOKA.maxKnockback,
    });
  });

  it('o empurrão é proporcional à intensidade', () => {
    const near = explosionEffect(target, 110, 90, BAZOOKA);
    const far = explosionEffect(target, 126, 90, BAZOOKA);
    const ratio = (1 - 4 / 40) / (1 - 20 / 40);
    expect(near.kickX / far.kickX).toBeCloseTo(ratio, 12);
  });
});

describe('explode (R6.1, R7.4, R7.5, R8.2)', () => {
  it('abre a mesma cratera do carveCircle e devolve o retângulo', () => {
    const world = solidWorld();
    const expected = solidWorld();
    const expectedRect = carveCircle(expected.terrain, 150.5, 100.25, BAZOOKA.explosionRadius);
    const { rect } = explode([], world, 150.5, 100.25, BAZOOKA);
    expect(rect).toEqual(expectedRect);
    expect(terrainHash(world.terrain)).toBe(terrainHash(expected.terrain));
  });

  it('aplica dano e empurrão e deixa o personagem no ar', () => {
    const [hit] = explode([target], solidWorld(), 80, 90, BAZOOKA).characters;
    expect(hit).toMatchObject({ health: 100 - 33, grounded: false, alive: true });
    expect(hit?.vx).toBeGreaterThan(0);
    expect(hit?.vy).toBeLessThan(0);
  });

  it('soma o empurrão à velocidade que o personagem já tinha', () => {
    const moving = { ...target, vx: 1.5, vy: 2, grounded: false };
    const e = explosionEffect(moving, 80, 90, BAZOOKA);
    const [hit] = explode([moving], solidWorld(), 80, 90, BAZOOKA).characters;
    expect(hit?.vx).toBe(1.5 + e.kickX);
    expect(hit?.vy).toBe(2 + e.kickY);
  });

  it('vida nunca negativa; vida 0 mata com a causa "explosion", sem empurrar o corpo', () => {
    const weak = { ...target, health: 10 };
    const [dead] = explode([weak], solidWorld(), 100, 90, BAZOOKA).characters;
    expect(dead).toEqual({ ...weak, health: 0, alive: false, deathCause: 'explosion' });
  });

  it('processa vários personagens na ordem do array, ignorando mortos e quem está fora', () => {
    const second = { ...target, x: 130 };
    const far = { ...target, x: 280 };
    const corpse = { ...target, x: 110, alive: false, health: 0, deathCause: 'water' as const };
    const input = [target, second, far, corpse];
    const { characters } = explode(input, solidWorld(), 110, 90, BAZOOKA);
    expect(characters).toHaveLength(4);
    expect(characters[0]?.health).toBe(100 - explosionEffect(target, 110, 90, BAZOOKA).damage);
    expect(characters[1]?.health).toBe(100 - explosionEffect(second, 110, 90, BAZOOKA).damage);
    expect(characters[2]).toBe(far);
    expect(characters[3]).toBe(corpse);
  });

  it('não altera o array nem os personagens recebidos', () => {
    const input = Object.freeze([Object.freeze({ ...target })]);
    const snapshot = JSON.stringify(input);
    explode(input, solidWorld(), 100, 90, BAZOOKA);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});
