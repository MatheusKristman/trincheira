import * as Phaser from 'phaser';
import { IDLE_INTENT, type PlayerIntent } from '@trincheira/shared';

const { KeyCodes } = Phaser.Input.Keyboard;

/**
 * Teclado → PlayerIntent (spec 002: R10.2, R10.3; spec 003: R11.1, R11.2). O cliente só traduz
 * teclas em intenções; quem decide o movimento e o tiro é o shared.
 *
 * - Setas esquerda e direita: `walk` enquanto seguradas. As duas juntas se anulam.
 * - Setas para cima e para baixo: `aim` enquanto seguradas. As duas juntas se anulam.
 * - Espaço: `fire` enquanto segurado. O shared conta a carga e detecta a soltura.
 * - Enter e Backspace: pulo para frente e para trás, registrados na descida da tecla e
 *   consumidos pelo próximo `next()`, ou seja, valem para um único passo, mesmo que o quadro
 *   rode vários passos ou nenhum.
 *
 * As teclas são capturadas: o navegador não recebe o Backspace (voltar página), as setas nem o
 * Espaço (rolar).
 */
export function createKeyboardIntent(scene: Phaser.Scene): { next(): PlayerIntent } {
  const keyboard = scene.input.keyboard;
  if (!keyboard) return { next: () => IDLE_INTENT };

  const left = keyboard.addKey(KeyCodes.LEFT, true);
  const right = keyboard.addKey(KeyCodes.RIGHT, true);
  const up = keyboard.addKey(KeyCodes.UP, true);
  const down = keyboard.addKey(KeyCodes.DOWN, true);
  const fire = keyboard.addKey(KeyCodes.SPACE, true);
  const forward = keyboard.addKey(KeyCodes.ENTER, true);
  const backward = keyboard.addKey(KeyCodes.BACKSPACE, true);

  let pendingJump: PlayerIntent['jump'] = null;
  forward.on('down', () => {
    pendingJump = 'forward';
  });
  backward.on('down', () => {
    pendingJump = 'backward';
  });

  const axis = (positive: Phaser.Input.Keyboard.Key, negative: Phaser.Input.Keyboard.Key) => {
    const value = (positive.isDown ? 1 : 0) - (negative.isDown ? 1 : 0);
    return value === 0 ? 0 : value > 0 ? 1 : -1;
  };

  return {
    next(): PlayerIntent {
      const jump = pendingJump;
      pendingJump = null;
      return {
        walk: axis(right, left),
        jump,
        face: null,
        aim: axis(up, down),
        fire: fire.isDown,
      };
    },
  };
}
