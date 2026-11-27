import * as Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, TICK_RATE, createRng } from '@trincheira/shared';

/**
 * Cena de prova da fundação: mostra valores vindos de @trincheira/shared.
 * O valor de RNG(42) deve ser igual ao primeiro valor de referência em shared/src/rng.test.ts,
 * o que confirma no navegador que o RNG é determinístico (R5.3).
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    const rngSample = createRng(42).next();
    const lines = [
      'Trincheira',
      `${GAME_WIDTH}x${GAME_HEIGHT} @ ${TICK_RATE} Hz`,
      `RNG(42): ${rngSample}`,
    ];

    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, lines, {
        fontFamily: 'monospace',
        fontSize: '32px',
        color: '#e8e6e3',
        align: 'center',
      })
      .setOrigin(0.5);

    // Borda da área lógica, para visualizar a escala e o centralizado.
    this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH - 4, GAME_HEIGHT - 4)
      .setStrokeStyle(4, 0x6b8a99);
  }
}
