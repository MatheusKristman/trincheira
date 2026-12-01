/**
 * Números de balanceamento do tiro, todos num lugar só (RNF da spec 003).
 *
 * Unidades (ADR-004): distâncias em px, velocidades em px por passo, acelerações em px por passo²
 * e durações em passos. Valores iniciais; serão ajustados na cena de teste. Os parâmetros de cada
 * arma ficam em weapons.ts.
 */

/** A mira é um inteiro em quartos de grau: exata no hash e na rede. (R1.1) */
export const AIM_UNITS_PER_DEGREE = 4;

/** Mira reto para baixo (−90°). (R1.1) */
export const AIM_MIN = -90 * AIM_UNITS_PER_DEGREE;

/** Mira reto para cima (+90°). (R1.1) */
export const AIM_MAX = 90 * AIM_UNITS_PER_DEGREE;

/** Velocidade da mira: 4 unidades por passo = 1° por passo = 60°/s. (R1.2) */
export const AIM_SPEED = 4;

/** Mira inicial de um lutador: horizontal. */
export const DEFAULT_AIM = 0;

/** Passos para carregar a força cheia: 90 = 1,5 s. (R2.1) */
export const CHARGE_STEPS = 90;

/** Gravidade dos projéteis: 0,2 px/passo², igual à dos personagens. (R4.1) */
export const PROJECTILE_GRAVITY = 0.2;

/** O vento é um inteiro em [−WIND_MAX, WIND_MAX]; negativo sopra para a esquerda. (R4.2) */
export const WIND_MAX = 100;

/**
 * Aceleração horizontal com vento máximo e sensibilidade 1: 0,04 px/passo² (20% da gravidade).
 * Um tiro de 45° com força máxima desvia ~320 px. (R4.1)
 */
export const WIND_MAX_ACCEL = 0.04;

/** Fração mínima para cima na direção do empurrão de uma explosão. (R8.5) */
export const KNOCKBACK_MIN_UP = 0.3;
