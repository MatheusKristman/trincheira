import type { Facing } from '../character/character.ts';
import { cosDeg, sinDeg } from '../math/trig.ts';
import { AIM_UNITS_PER_DEGREE } from './constants.ts';

/**
 * Vetor unitário da mira. `aim` é um inteiro em quartos de grau, relativo ao lado para o qual o
 * personagem está virado: 0 = horizontal para a frente, positivo = para cima. Virar o personagem
 * espelha só o x, sem mudar `aim` (R1.3). y negativo = para cima, como no mapa.
 *
 * Usa a trigonometria determinística do shared (ADR-003); o cliente usa esta mesma função para
 * desenhar a mira.
 */
export function aimDirection(aim: number, facing: Facing): { x: number; y: number } {
  const degrees = aim / AIM_UNITS_PER_DEGREE;
  // "+ 0" troca −0 por 0 (cos 90° × facing −1, −sin 0°): o vetor nunca tem zero negativo.
  return { x: cosDeg(degrees) * facing + 0, y: -sinDeg(degrees) + 0 };
}
