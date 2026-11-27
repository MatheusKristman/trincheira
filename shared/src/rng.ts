/**
 * Gerador de números pseudoaleatórios determinístico (mulberry32).
 *
 * Usa só operações inteiras de 32 bits e uma divisão por 2^32, que são exatas em IEEE-754:
 * a mesma seed produz a mesma sequência em qualquer motor JavaScript (navegador ou Node).
 * Toda aleatoriedade de `shared/` deve vir daqui, nunca de `Math.random()`.
 */

/** Estado serializável do RNG. Dado simples: sobrevive a JSON.stringify/parse sem perda. */
export interface RngState {
  readonly algorithm: 'mulberry32';
  /** Inteiro sem sinal de 32 bits (0 a 2^32 - 1). */
  readonly state: number;
}

export interface Rng {
  /** Real em [0, 1). */
  next(): number;
  /** Inteiro em [min, max] (fechado). min e max devem ser inteiros; RangeError se min > max. */
  int(min: number, max: number): number;
  /** Real em [min, max). Se min === max, retorna min. RangeError se min > max. */
  range(min: number, max: number): number;
  /** Retrato do estado atual. Restaurá-lo continua a sequência exatamente deste ponto. */
  getState(): RngState;
}

const UINT32_RANGE = 0x100000000;
const UINT32_MAX = UINT32_RANGE - 1;
const MULBERRY32_INCREMENT = 0x6d2b79f5;

function createFromUint32(initialState: number): Rng {
  let state = initialState;

  const next = (): number => {
    state = (state + MULBERRY32_INCREMENT) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  };

  return {
    next,
    int(min, max) {
      if (!Number.isInteger(min) || !Number.isInteger(max)) {
        throw new RangeError(`int(min, max) exige inteiros; recebeu ${min} e ${max}`);
      }
      if (min > max) {
        throw new RangeError(`int(min, max): min (${min}) maior que max (${max})`);
      }
      const span = max - min + 1;
      if (span > UINT32_RANGE) {
        throw new RangeError(`int(min, max): intervalo maior que 2^32 (${span})`);
      }
      return min + Math.floor(next() * span);
    },
    range(min, max) {
      if (!Number.isFinite(min) || !Number.isFinite(max)) {
        throw new RangeError(`range(min, max) exige números finitos; recebeu ${min} e ${max}`);
      }
      if (min > max) {
        throw new RangeError(`range(min, max): min (${min}) maior que max (${max})`);
      }
      return min + next() * (max - min);
    },
    getState() {
      return Object.freeze({ algorithm: 'mulberry32', state });
    },
  };
}

/**
 * Cria um RNG a partir de uma seed inteira. A seed é normalizada para uint32 (`seed >>> 0`),
 * então seeds congruentes módulo 2^32 são equivalentes (ex.: -1 e 4294967295).
 * RangeError se a seed não for um inteiro finito.
 */
export function createRng(seed: number): Rng {
  if (!Number.isInteger(seed)) {
    throw new RangeError(`createRng(seed) exige um inteiro; recebeu ${seed}`);
  }
  return createFromUint32(seed >>> 0);
}

/** Recria um RNG a partir de um estado salvo. RangeError se o estado for inválido. */
export function restoreRng(saved: RngState): Rng {
  // O estado pode vir de JSON (rede, disco): valida em tempo de execução, não só pelo tipo.
  const candidate: unknown = saved;
  if (typeof candidate !== 'object' || candidate === null) {
    throw new RangeError('restoreRng: estado ausente ou não é um objeto');
  }
  const { algorithm, state } = candidate as Record<string, unknown>;
  if (algorithm !== 'mulberry32') {
    throw new RangeError(`restoreRng: algoritmo desconhecido (${String(algorithm)})`);
  }
  if (typeof state !== 'number' || !Number.isInteger(state) || state < 0 || state > UINT32_MAX) {
    throw new RangeError(`restoreRng: estado inválido (${String(state)})`);
  }
  return createFromUint32(state);
}
