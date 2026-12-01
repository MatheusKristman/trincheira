import { describe, expect, it } from 'vitest';
import { cosDeg, sinDeg } from './trig.ts';

// Este arquivo usa Math.sin e Math.cos só para medir a precisão: exceção declarada em
// sharedDeterminismExceptions (eslint.config.js). A simulação nunca usa essas funções.

/** Todos os quartos de grau de −360° a 360° (as miras possíveis e mais). */
const QUARTER_DEGREES = Array.from({ length: 2881 }, (_, i) => (i - 1440) / 4);

/** Referência: reduz para (−180°, 180°] antes de converter, para o radiano ter pouco erro. */
function reference(degrees: number): [number, number] {
  let r = degrees % 360;
  if (r > 180) r -= 360;
  if (r <= -180) r += 360;
  const rad = (r * Math.PI) / 180;
  return [Math.sin(rad), Math.cos(rad)];
}

/** FNV-1a sobre os bits IEEE-754 de seno e cosseno de todos os quartos de grau. */
function tableHash(): string {
  const view = new DataView(new ArrayBuffer(8));
  let h = 0x811c9dc5;
  for (const d of QUARTER_DEGREES) {
    for (const value of [sinDeg(d), cosDeg(d)]) {
      view.setFloat64(0, value === 0 ? 0 : value, true);
      for (let i = 0; i < 8; i++) h = Math.imul(h ^ view.getUint8(i), 0x01000193) >>> 0;
    }
  }
  return h.toString(16).padStart(8, '0');
}

// ATENÇÃO: contrato de determinismo da mira. Se mudar, todas as trajetórias mudam.
const TRIG_TABLE_HASH = '81be7b98';

describe('sinDeg / cosDeg', () => {
  it('erro < 1e-15 contra Math.sin/Math.cos em todos os quartos de grau', () => {
    let worst = 0;
    for (const d of QUARTER_DEGREES) {
      const [s, c] = reference(d);
      worst = Math.max(worst, Math.abs(sinDeg(d) - s), Math.abs(cosDeg(d) - c));
    }
    expect(worst).toBeLessThan(1e-15);
  });

  it('valores exatos nos ângulos notáveis', () => {
    expect(sinDeg(0)).toBe(0);
    expect(cosDeg(0)).toBe(1);
    expect(sinDeg(30)).toBe(0.5);
    expect(cosDeg(60)).toBe(0.5);
    expect(sinDeg(45)).toBe(cosDeg(45));
    expect(sinDeg(90)).toBe(1);
    expect(cosDeg(90)).toBe(0);
    expect(sinDeg(180)).toBe(0);
    expect(cosDeg(180)).toBe(-1);
    expect(sinDeg(270)).toBe(-1);
    expect(cosDeg(270)).toBe(0);
    expect(sinDeg(-90)).toBe(-1);
    expect(sinDeg(360)).toBe(0);
    expect(cosDeg(360)).toBe(1);
  });

  it('simetrias: sin(−a) = −sin a, cos(−a) = cos a, cos(90° − a) = sin a', () => {
    for (const d of QUARTER_DEGREES) {
      expect(sinDeg(-d)).toBe(-sinDeg(d) + 0); // + 0 iguala −0 e 0
      expect(cosDeg(-d)).toBe(cosDeg(d));
      expect(cosDeg(90 - d)).toBe(sinDeg(d) + 0);
    }
  });

  it('é periódico em 360°', () => {
    for (const d of [0.25, 17.5, 45, 123.75, 300]) {
      expect(sinDeg(d + 360)).toBe(sinDeg(d));
      expect(cosDeg(d - 720)).toBe(cosDeg(d));
    }
  });

  it('devolve NaN para ângulos não finitos', () => {
    expect(sinDeg(Number.NaN)).toBeNaN();
    expect(cosDeg(Number.POSITIVE_INFINITY)).toBeNaN();
  });

  it('a tabela de saída é a congelada', () => {
    expect(tableHash()).toBe(TRIG_TABLE_HASH);
  });
});
