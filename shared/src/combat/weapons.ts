/**
 * Parâmetros das armas de projétil (R9). Toda a simulação (disparo, voo, dano e empurrão) lê a
 * arma daqui, por WEAPONS[id]; nenhum valor de arma fica espalhado pelo código. A spec 006
 * acrescenta o arsenal.
 */

export type WeaponId = 'bazooka';

/** Parâmetros de uma arma de projétil. (R9.1) */
export interface WeaponParams {
  /** Raio da explosão, em px. */
  readonly explosionRadius: number;
  /** Dano com a explosão no corpo (distância zero). */
  readonly maxDamage: number;
  /** Empurrão com a explosão no corpo, em px/passo. */
  readonly maxKnockback: number;
  /** Velocidade de disparo com força máxima, em px/passo. */
  readonly maxSpeed: number;
  /** Quanto o vento afeta o projétil: 0 = nada, 1 = vento cheio. */
  readonly windSensitivity: number;
}

/** Bazuca: explode no primeiro contato; sofre o vento. */
export const BAZOOKA: WeaponParams = {
  explosionRadius: 40, // o mesmo raio do clique da spec 001
  maxDamage: 50,
  maxKnockback: 8, // no centro, joga ~160 px para cima
  maxSpeed: 18, // alcance ~1600 px a 45°, sem vento
  windSensitivity: 1,
};

export const WEAPONS: Readonly<Record<WeaponId, WeaponParams>> = { bazooka: BAZOOKA };
