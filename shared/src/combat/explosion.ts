import { CHARACTER_HEIGHT, CHARACTER_WIDTH } from '../character/constants.ts';
import type { CharacterState } from '../character/character.ts';
import { carveCircle } from '../terrain/carve.ts';
import type { Rect } from '../terrain/terrain.ts';
import type { World } from '../world.ts';
import { KNOCKBACK_MIN_UP } from './constants.ts';
import type { WeaponParams } from './weapons.ts';

/** Efeito de uma explosão num personagem. */
export interface ExplosionEffect {
  /** Dano inteiro. */
  readonly damage: number;
  /** Empurrão somado à velocidade, em px/passo. */
  readonly kickX: number;
  readonly kickY: number;
  /** O personagem está dentro do raio (mesmo com dano arredondado para 0). */
  readonly hit: boolean;
}

const NO_EFFECT: ExplosionEffect = { damage: 0, kickX: 0, kickY: 0, hit: false };

/**
 * Efeito de uma explosão em (cx, cy) num personagem vivo (R7.2, R8.1, R8.5).
 *
 * - Distância: do centro até o ponto mais próximo do corpo (a caixa [x − 6, x + 6) × [y − 20, y),
 *   nos pixels que colidem). Um acerto no pé conta como em cheio; centro dentro do corpo = 0.
 * - Intensidade f = 1 − d / raio, só para d < raio: dano = round(maxDamage × f) e empurrão =
 *   maxKnockback × f.
 * - Direção do empurrão: do centro da explosão ao centro do corpo, normalizada, com componente
 *   para cima de pelo menos KNOCKBACK_MIN_UP: quem é atingido de cima não é jogado contra o chão,
 *   e centros coincidentes dão reto para cima.
 */
export function explosionEffect(
  character: CharacterState,
  cx: number,
  cy: number,
  weapon: WeaponParams,
): ExplosionEffect {
  if (!character.alive) return NO_EFFECT;
  const left = Math.floor(character.x - CHARACTER_WIDTH / 2);
  const bottom = Math.floor(character.y);
  const top = bottom - CHARACTER_HEIGHT;
  const nearestX = Math.min(left + CHARACTER_WIDTH, Math.max(left, cx));
  const nearestY = Math.min(bottom, Math.max(top, cy));
  const ex = cx - nearestX;
  const ey = cy - nearestY;
  const distance = Math.sqrt(ex * ex + ey * ey);
  const radius = weapon.explosionRadius;
  if (distance >= radius) return NO_EFFECT;
  const f = 1 - distance / radius;

  // Direção: do centro da explosão ao centro do corpo.
  let nx = character.x - cx;
  let ny = character.y - CHARACTER_HEIGHT / 2 - cy;
  const length = Math.sqrt(nx * nx + ny * ny);
  if (length === 0) {
    nx = 0;
    ny = -1;
  } else {
    nx /= length;
    ny /= length;
  }
  if (ny > -KNOCKBACK_MIN_UP) {
    ny = -KNOCKBACK_MIN_UP;
    const fixed = Math.sqrt(nx * nx + ny * ny);
    nx /= fixed;
    ny /= fixed;
  }
  const strength = weapon.maxKnockback * f;
  return {
    damage: Math.round(weapon.maxDamage * f),
    kickX: nx * strength + 0,
    kickY: ny * strength + 0,
    hit: true,
  };
}

/**
 * Explosão completa em (cx, cy) (R6, R7, R8):
 * 1. abre a cratera no terreno, no lugar, com o raio da arma (R6.1);
 * 2. aplica dano e empurrão a cada personagem vivo dentro do raio, na ordem do array (R7.5).
 *    Vida 0 mata com a causa "explosion" (R7.4), e o corpo não é empurrado. Os outros ficam no
 *    ar com o empurrão somado à velocidade (R8.1, R8.2); o pouso, a água e as bordas são da
 *    spec 002, a partir do passo seguinte.
 * Devolve um novo array de personagens (o recebido não muda) e o retângulo alterado no terreno.
 */
export function explode(
  characters: readonly CharacterState[],
  world: World,
  cx: number,
  cy: number,
  weapon: WeaponParams,
): { characters: CharacterState[]; rect: Rect | null } {
  const rect = carveCircle(world.terrain, cx, cy, weapon.explosionRadius);
  const updated = characters.map((character) => {
    const effect = explosionEffect(character, cx, cy, weapon);
    if (!effect.hit) return character;
    const health = Math.max(0, character.health - effect.damage);
    if (health === 0) {
      return { ...character, health, alive: false, deathCause: 'explosion' as const };
    }
    return {
      ...character,
      health,
      vx: character.vx + effect.kickX,
      vy: character.vy + effect.kickY,
      grounded: false,
    };
  });
  return { characters: updated, rect };
}
