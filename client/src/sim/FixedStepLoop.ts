import { FIXED_DT } from '@trincheira/shared';

/** Duração de um passo fixo, em ms. */
const STEP_MS = FIXED_DT * 1000;

/** Padrão de passos por quadro: acima disso, o tempo é descartado (evita a espiral da morte). */
const DEFAULT_MAX_STEPS_PER_FRAME = 5;

/**
 * Converte tempo real em passos fixos de FIXED_DT (ADR-004, R9.2). A simulação não depende do
 * FPS: a cada quadro, o tempo decorrido entra num acumulador, e `step` roda uma vez para cada
 * passo inteiro acumulado. A sobra fica para o quadro seguinte.
 *
 * Num quadro muito longo (aba em segundo plano, pausa no depurador), roda no máximo
 * `maxStepsPerFrame` passos e descarta o resto, para não travar tentando alcançar o tempo real.
 */
export class FixedStepLoop {
  private accumulator = 0;
  private readonly step: () => void;
  private readonly maxStepsPerFrame: number;

  constructor(step: () => void, maxStepsPerFrame = DEFAULT_MAX_STEPS_PER_FRAME) {
    this.step = step;
    this.maxStepsPerFrame = maxStepsPerFrame;
  }

  /** Avança `deltaMs` de tempo real. Devolve quantos passos rodou. */
  advance(deltaMs: number): number {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return 0;
    this.accumulator += deltaMs;
    let steps = 0;
    while (this.accumulator >= STEP_MS && steps < this.maxStepsPerFrame) {
      this.step();
      this.accumulator -= STEP_MS;
      steps++;
    }
    // Atingiu o limite: descarta os passos inteiros que sobraram e mantém só a fração.
    if (this.accumulator >= STEP_MS) this.accumulator %= STEP_MS;
    return steps;
  }

  /** Zera o acumulador (por exemplo, ao recriar o personagem). */
  reset(): void {
    this.accumulator = 0;
  }
}
