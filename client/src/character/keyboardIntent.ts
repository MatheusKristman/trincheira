import * as Phaser from 'phaser';
import { NO_INTENT, type CharacterIntent } from '@trincheira/shared';

const { KeyCodes } = Phaser.Input.Keyboard;

/**
 * Teclado → CharacterIntent (R10.2, R10.3). O cliente só traduz teclas em intenções; quem decide
 * o movimento é o stepCharacter do shared.
 *
 * - Setas esquerda e direita: `walk` enquanto seguradas. As duas juntas se anulam.
 * - Enter e Backspace: pulo para frente e para trás, registrados na descida da tecla e
 *   consumidos pelo próximo `next()`, ou seja, valem para um único passo, mesmo que o quadro
 *   rode vários passos ou nenhum.
 *
 * As teclas são capturadas: o navegador não recebe o Backspace (voltar página) nem as setas
 * (rolar).
 */
export function createKeyboardIntent(scene: Phaser.Scene): { next(): CharacterIntent } {
  const keyboard = scene.input.keyboard;
  if (!keyboard) return { next: () => NO_INTENT };

  const left = keyboard.addKey(KeyCodes.LEFT, true);
  const right = keyboard.addKey(KeyCodes.RIGHT, true);
  const forward = keyboard.addKey(KeyCodes.ENTER, true);
  const backward = keyboard.addKey(KeyCodes.BACKSPACE, true);

  let pendingJump: CharacterIntent['jump'] = null;
  forward.on('down', () => {
    pendingJump = 'forward';
  });
  backward.on('down', () => {
    pendingJump = 'backward';
  });

  return {
    next(): CharacterIntent {
      const walk = (right.isDown ? 1 : 0) - (left.isDown ? 1 : 0);
      const jump = pendingJump;
      pendingJump = null;
      return { walk: walk === 0 ? 0 : walk > 0 ? 1 : -1, jump, face: null };
    },
  };
}
