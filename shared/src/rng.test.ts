import { describe, expect, it } from 'vitest';
import { createRng, restoreRng, type Rng, type RngState } from './rng.ts';

function take(rng: Rng, count: number): number[] {
  return Array.from({ length: count }, () => rng.next());
}

describe('createRng', () => {
  it('produz a mesma sequência para a mesma seed (R5.1)', () => {
    expect(take(createRng(1234), 1000)).toEqual(take(createRng(1234), 1000));
  });

  it('produz sequências diferentes para seeds diferentes (R5.2)', () => {
    const pairs: Array<[number, number]> = [
      [0, 1],
      [1, 2],
      [42, 43],
      [0, -1],
      [123456789, 987654321],
    ];
    for (const [a, b] of pairs) {
      expect(take(createRng(a), 8)).not.toEqual(take(createRng(b), 8));
    }
  });

  // ATENÇÃO: estes valores de referência são o contrato do RNG (R5.3). Mudá-los quebra mapas
  // gerados por seed, replays e estados salvos. Só altere junto com uma decisão registrada na spec.
  it('reproduz a sequência de referência da seed 42 (R5.3)', () => {
    expect(take(createRng(42), 10)).toEqual([
      0.6011037519201636, 0.44829055899754167, 0.8524657934904099, 0.6697340414393693,
      0.17481389874592423, 0.5265925421845168, 0.2732279943302274, 0.6247446539346129,
      0.8654746483080089, 0.4723170551005751,
    ]);

    const rng = createRng(42);
    expect(Array.from({ length: 5 }, () => rng.int(1, 6))).toEqual([4, 3, 6, 5, 2]);
    expect(Array.from({ length: 3 }, () => rng.range(-10, 10))).toEqual([
      0.5318508436903358, -4.5354401133954525, 2.4948930786922574,
    ]);
  });

  it('normaliza seeds congruentes módulo 2^32 para a mesma sequência', () => {
    expect(take(createRng(-1), 10)).toEqual(take(createRng(4294967295), 10));
  });

  it('lança RangeError para seed não inteira', () => {
    for (const seed of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => createRng(seed)).toThrow(RangeError);
    }
  });
});

describe('intervalos (R5.4)', () => {
  it('next() fica sempre em [0, 1)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 10_000; i++) {
      const value = rng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('int(min, max) fica no intervalo fechado e atinge as duas pontas', () => {
    const rng = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const value = rng.int(1, 6);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
      seen.add(value);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('int(n, n) retorna n', () => {
    expect(createRng(7).int(3, 3)).toBe(3);
  });

  it('int aceita intervalos negativos', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rng.int(-5, -2);
      expect(value).toBeGreaterThanOrEqual(-5);
      expect(value).toBeLessThanOrEqual(-2);
    }
  });

  it('range(min, max) fica em [min, max)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 10_000; i++) {
      const value = rng.range(-2.5, 4);
      expect(value).toBeGreaterThanOrEqual(-2.5);
      expect(value).toBeLessThan(4);
    }
  });

  it('range(n, n) retorna n', () => {
    expect(createRng(7).range(2.5, 2.5)).toBe(2.5);
  });
});

describe('erros de intervalo (R5.5)', () => {
  it('lança RangeError quando min > max', () => {
    const rng = createRng(7);
    expect(() => rng.int(5, 1)).toThrow(RangeError);
    expect(() => rng.range(2, 1)).toThrow(RangeError);
  });

  it('lança RangeError para limites inválidos', () => {
    const rng = createRng(7);
    expect(() => rng.int(1.5, 3)).toThrow(RangeError);
    expect(() => rng.int(0, 0x100000000)).toThrow(RangeError);
    expect(() => rng.range(Number.NaN, 1)).toThrow(RangeError);
    expect(() => rng.range(0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('não avança a sequência quando lança erro', () => {
    const rng = createRng(7);
    expect(() => rng.int(5, 1)).toThrow(RangeError);
    expect(rng.next()).toBe(createRng(7).next());
  });
});

describe('estado salvável', () => {
  it('representa o estado como dado simples serializável em JSON (R5.6)', () => {
    const rng = createRng(42);
    take(rng, 5);
    const state = rng.getState();
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    expect(Object.keys(state).sort()).toEqual(['algorithm', 'state']);
  });

  it('continua exatamente a mesma sequência após salvar e restaurar via JSON (R5.7)', () => {
    const original = createRng(99);
    take(original, 137);
    const saved: RngState = JSON.parse(JSON.stringify(original.getState()));
    const restored = restoreRng(saved);

    expect(take(restored, 500)).toEqual(take(original, 500));
    expect(restored.int(0, 100)).toBe(original.int(0, 100));
    expect(restored.range(-1, 1)).toBe(original.range(-1, 1));
  });

  it('getState() devolve um retrato que não altera o RNG', () => {
    const rng = createRng(42);
    const state = rng.getState();
    expect(Object.isFrozen(state)).toBe(true);
    expect(() => {
      (state as { state: number }).state = 0;
    }).toThrow(TypeError);
    expect(rng.next()).toBe(createRng(42).next());
  });

  it('lança RangeError ao restaurar um estado inválido', () => {
    const invalid: unknown[] = [
      null,
      undefined,
      42,
      {},
      { algorithm: 'xoshiro', state: 1 },
      { algorithm: 'mulberry32' },
      { algorithm: 'mulberry32', state: -1 },
      { algorithm: 'mulberry32', state: 0x100000000 },
      { algorithm: 'mulberry32', state: 1.5 },
      { algorithm: 'mulberry32', state: '1' },
    ];
    for (const value of invalid) {
      expect(() => restoreRng(value as RngState)).toThrow(RangeError);
    }
  });
});
