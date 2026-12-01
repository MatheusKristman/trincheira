import { CHARACTER_HEIGHT, CHARACTER_WIDTH } from '../character/constants.ts';
import type { CharacterState } from '../character/character.ts';
import { isSolid as importedIsSolid } from '../terrain/terrain.ts';
import { waterY, type World } from '../world.ts';
import { aimDirection } from './aim.ts';
import { PROJECTILE_GRAVITY, WIND_MAX, WIND_MAX_ACCEL } from './constants.ts';
import type { Fighter } from './fighter.ts';
import { WEAPONS, type WeaponId } from './weapons.ts';

// Cópia local: no Vitest, ler uma exportação de outro módulo em laços quentes passa por um getter.
const isSolid = importedIsSolid;

/**
 * Projétil em voo: um ponto com posição e velocidade. Dado simples, serializável em JSON. (R3.3)
 * O vento fica guardado no disparo e não muda durante o voo. (R4.2)
 */
export interface ProjectileState {
  readonly x: number;
  readonly y: number;
  /** px/passo. */
  readonly vx: number;
  /** px/passo; positivo = para baixo. */
  readonly vy: number;
  readonly weapon: WeaponId;
  /** Vento no disparo: inteiro em [−WIND_MAX, WIND_MAX]. */
  readonly wind: number;
  /** Índice do lutador que atirou. */
  readonly owner: number;
  /** O ponto já saiu do corpo do atirador. (R5.3) */
  readonly leftOwner: boolean;
}

/**
 * O pixel do ponto (floor(px), floor(py)) está dentro da caixa do personagem? A caixa é a mesma da
 * colisão com o terreno: colunas floor(x − 6) .. +11 e linhas floor(y) − 20 .. floor(y) − 1.
 */
function pointInBody(character: CharacterState, px: number, py: number): boolean {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const left = Math.floor(character.x - CHARACTER_WIDTH / 2);
  const bottom = Math.floor(character.y);
  return (
    ix >= left && ix < left + CHARACTER_WIDTH && iy >= bottom - CHARACTER_HEIGHT && iy < bottom
  );
}

export type ProjectileOutcome =
  | { readonly kind: 'flying'; readonly projectile: ProjectileState }
  | { readonly kind: 'impact'; readonly x: number; readonly y: number }
  | { readonly kind: 'lost'; readonly reason: 'water' | 'out-of-map' };

/**
 * Cria o projétil no centro do corpo do atirador, com velocidade aimDirection × força ×
 * velocidade máxima da arma. `power` em (0, 1]. (R3.1)
 */
export function spawnProjectile(
  shooter: Fighter,
  owner: number,
  power: number,
  weapon: WeaponId,
  wind: number,
): ProjectileState {
  const { character } = shooter;
  const direction = aimDirection(shooter.aim, character.facing);
  const speed = power * WEAPONS[weapon].maxSpeed;
  return {
    x: character.x,
    y: character.y - CHARACTER_HEIGHT / 2,
    vx: direction.x * speed,
    vy: direction.y * speed,
    weapon,
    wind,
    owner,
    leftOwner: false,
  };
}

/**
 * Um passo de voo (R4, R5). Primeiro aplica a gravidade e o vento × sensibilidade da arma; depois
 * anda em N = ceil(max(|vx|, |vy|)) subpassos iguais, de no máximo 1 px por eixo, para não
 * atravessar nada (R4.4). A cada subpasso, nesta ordem:
 * 1. lateral do mapa → some, sem explosão (R4.6);
 * 2. água → some, sem explosão (R4.6);
 * 3. pixel sólido do terreno → impacto no ponto (R5.1);
 * 4. corpo de um personagem vivo, de qualquer time → impacto no ponto (R5.2). O atirador só
 *    conta depois que o ponto sai do corpo dele (R5.3).
 * Acima do topo não há checagem: o terreno fora do mapa é vazio (R4.5).
 */
export function stepProjectile(
  projectile: ProjectileState,
  characters: readonly CharacterState[],
  world: World,
): ProjectileOutcome {
  const weapon = WEAPONS[projectile.weapon];
  const windAccel = (projectile.wind / WIND_MAX) * WIND_MAX_ACCEL * weapon.windSensitivity;
  const vx = projectile.vx + windAccel;
  const vy = projectile.vy + PROJECTILE_GRAVITY;

  const { terrain } = world;
  const width = terrain.width;
  const waterLine = waterY(world);
  const owner = characters[projectile.owner];
  const n = Math.ceil(Math.max(Math.abs(vx), Math.abs(vy)));
  const dx = n === 0 ? 0 : vx / n;
  const dy = n === 0 ? 0 : vy / n;
  let { x, y, leftOwner } = projectile;
  for (let i = 0; i < n; i++) {
    x += dx;
    y += dy;
    if (x < 0 || x >= width) return { kind: 'lost', reason: 'out-of-map' };
    if (y >= waterLine) return { kind: 'lost', reason: 'water' };
    if (isSolid(terrain, x, y)) return { kind: 'impact', x, y };
    if (!leftOwner && (owner === undefined || !pointInBody(owner, x, y))) leftOwner = true;
    for (let c = 0; c < characters.length; c++) {
      const character = characters[c] as CharacterState;
      if (!character.alive || (c === projectile.owner && !leftOwner)) continue;
      if (pointInBody(character, x, y)) return { kind: 'impact', x, y };
    }
  }
  return { kind: 'flying', projectile: { ...projectile, x, y, vx, vy, leftOwner } };
}
