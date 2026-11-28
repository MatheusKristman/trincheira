/**
 * Números de balanceamento do movimento, todos num lugar só (RNF da spec 002).
 *
 * Unidades (ADR-004): distâncias em px, velocidades em px por passo e acelerações em px por
 * passo², sem multiplicar por dt. Um passo = FIXED_DT = 1/60 s. Valores iniciais; serão
 * ajustados na cena de teste.
 */

/** Largura da caixa de colisão do personagem, em px. (R1.2) */
export const CHARACTER_WIDTH = 12;

/** Altura da caixa de colisão do personagem, em px. (R1.2) */
export const CHARACTER_HEIGHT = 20;

/** Velocidade base de andar: 1 px/passo = 60 px/s. Multiplicada por walkSpeedMultiplier. (R3.1) */
export const WALK_SPEED = 1;

/** Maior desnível que o personagem sobe andando, em px. Maior que a inclinação gerada. (R3.2) */
export const STEP_HEIGHT = 5;

/** Gravidade: 0,2 px/passo² = 720 px/s². (R5.1) */
export const GRAVITY = 0.2;

/** Velocidade máxima de queda: 10 px/passo = 600 px/s. Limita o custo dos subpassos. (R5.1) */
export const MAX_FALL_SPEED = 10;

/** Velocidade de um pulo. vx é relativo à direção do personagem; vy negativo = para cima. */
export interface JumpVelocity {
  readonly vx: number;
  readonly vy: number;
}

/** Pulo para frente: sobe ~31 px e alcança ~70 px. (R4.1) */
export const JUMP_FORWARD: JumpVelocity = { vx: 2, vy: -3.5 };

/** Pulo para trás: sobe ~76 px e alcança ~44 px no sentido oposto. (R4.2) */
export const JUMP_BACKWARD: JumpVelocity = { vx: -0.8, vy: -5.5 };

/** Velocidade de impacto a partir da qual a queda machuca: quedas de até ~105 px não ferem. (R6) */
export const FALL_DAMAGE_SPEED = 6.5;

/** Dano por px/passo de impacto acima do limite: no máximo 35, na velocidade máxima. (R6.1) */
export const FALL_DAMAGE_PER_SPEED = 10;

/** Vida máxima padrão de um personagem. (R1.3) */
export const DEFAULT_MAX_HEALTH = 100;
