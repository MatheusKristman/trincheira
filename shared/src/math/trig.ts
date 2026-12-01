/**
 * Seno e cosseno em graus, determinísticos (ADR-003).
 *
 * Math.sin e Math.cos são "aproximados pela implementação" e podem variar entre motores
 * JavaScript. Aqui só entram + - * / e %, que seguem o IEEE-754 com arredondamento correto: o
 * resultado é o mesmo bit a bit em qualquer motor.
 *
 * Cálculo: reduz o ângulo para [0°, 360°), depois para [0°, 45°] por simetria (quadrante e
 * complemento), e aplica a série de Taylor em radianos, avaliada por Horner. Em [0, π/4], o erro de
 * truncamento fica abaixo de 1e-16. Os ângulos notáveis (0°, 30°, 45°, 60° e os múltiplos de 90°)
 * saem exatos de uma tabela.
 *
 * Não altere a ordem das operações nem os coeficientes: a mira e as trajetórias dependem deles, e
 * o teste congela o hash da tabela de saída.
 */

const PI = 3.141592653589793;
const DEG_TO_RAD = PI / 180;

// Coeficientes da série: 1/n! com sinais alternados.
const S3 = -1 / 6;
const S5 = 1 / 120;
const S7 = -1 / 5040;
const S9 = 1 / 362880;
const S11 = -1 / 39916800;
const S13 = 1 / 6227020800;
const S15 = -1 / 1307674368000;
const C2 = -1 / 2;
const C4 = 1 / 24;
const C6 = -1 / 720;
const C8 = 1 / 40320;
const C10 = -1 / 3628800;
const C12 = 1 / 479001600;
const C14 = -1 / 87178291200;
const C16 = 1 / 20922789888000;

/** Seno de a em [0°, 45°]. */
function sinOctant(a: number): number {
  const x = a * DEG_TO_RAD;
  const x2 = x * x;
  return (
    x * (1 + x2 * (S3 + x2 * (S5 + x2 * (S7 + x2 * (S9 + x2 * (S11 + x2 * (S13 + x2 * S15)))))))
  );
}

/** Cosseno de a em [0°, 45°]. */
function cosOctant(a: number): number {
  const x = a * DEG_TO_RAD;
  const x2 = x * x;
  return (
    1 +
    x2 * (C2 + x2 * (C4 + x2 * (C6 + x2 * (C8 + x2 * (C10 + x2 * (C12 + x2 * (C14 + x2 * C16)))))))
  );
}

/**
 * Senos exatos dos ângulos notáveis (o double mais próximo do valor real). O polinômio daria
 * sin 30° = 0,49999999999999994 e sin 45° ≠ cos 45° por 1 ulp, o que quebraria a simetria da
 * mira a 45°.
 */
const SIN_30 = 0.5;
const SIN_45 = 0.7071067811865476;
const SIN_60 = 0.8660254037844386;

/** [seno, cosseno] de a em [0°, 90°): ângulos notáveis da tabela; complemento acima de 45°. */
function sinCosQuadrant(a: number): [number, number] {
  if (a === 0) return [0, 1];
  if (a === 30) return [SIN_30, SIN_60];
  if (a === 45) return [SIN_45, SIN_45];
  if (a === 60) return [SIN_60, SIN_30];
  if (a < 45) return [sinOctant(a), cosOctant(a)];
  const b = 90 - a;
  return [cosOctant(b), sinOctant(b)];
}

/** [seno, cosseno] de um ângulo qualquer em graus. NaN para ângulos não finitos. */
function sinCosDeg(degrees: number): [number, number] {
  if (!Number.isFinite(degrees)) return [Number.NaN, Number.NaN];
  let r = degrees % 360;
  if (r < 0) r += 360;
  const quadrant = Math.floor(r / 90);
  const [s, c] = sinCosQuadrant(r - quadrant * 90);
  // "+ 0" troca −0 por 0: os zeros exatos (sin 180°, cos 90°...) saem sempre positivos.
  switch (quadrant) {
    case 0:
      return [s + 0, c + 0];
    case 1:
      return [c + 0, -s + 0];
    case 2:
      return [-s + 0, -c + 0];
    default:
      return [-c + 0, s + 0];
  }
}

/** Seno de um ângulo em graus, idêntico em qualquer motor JavaScript. */
export function sinDeg(degrees: number): number {
  return sinCosDeg(degrees)[0];
}

/** Cosseno de um ângulo em graus, idêntico em qualquer motor JavaScript. */
export function cosDeg(degrees: number): number {
  return sinCosDeg(degrees)[1];
}
