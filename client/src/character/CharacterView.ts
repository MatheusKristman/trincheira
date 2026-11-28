import * as Phaser from 'phaser';
import { CHARACTER_HEIGHT, CHARACTER_WIDTH, type CharacterState } from '@trincheira/shared';

/** Cores provisórias (a arte final fica para depois). */
const BODY_COLOR = 0xf2c14e;
const DEAD_COLOR = 0x8a8a8a;
const OUTLINE_COLOR = 0x1d1d1d;
const EYE_COLOR = 0x1d1d1d;
const EYE_SIZE = 3;
/** Distância do olho até a borda do corpo e até o topo, em px. */
const EYE_INSET_X = 2;
const EYE_INSET_Y = 4;

/**
 * Desenho provisório do personagem (R10.4): a caixa de colisão 12x20 e um "olho" do lado para o
 * qual ele está virado. Cinza quando morto. Só apresentação: desenha o estado que recebe.
 */
export class CharacterView {
  private readonly body: Phaser.GameObjects.Rectangle;
  private readonly eye: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    this.body = scene.add
      .rectangle(0, 0, CHARACTER_WIDTH, CHARACTER_HEIGHT, BODY_COLOR)
      .setOrigin(0, 0)
      .setStrokeStyle(1, OUTLINE_COLOR);
    this.eye = scene.add.rectangle(0, 0, EYE_SIZE, EYE_SIZE, EYE_COLOR).setOrigin(0, 0);
    parent.add([this.body, this.eye]);
  }

  update(state: CharacterState): void {
    // A caixa ocupa as colunas floor(x - 6) .. +11 e as linhas floor(y) - 20 .. floor(y) - 1,
    // como na colisão do shared: o desenho mostra exatamente os pixels que colidem.
    const left = Math.floor(state.x - CHARACTER_WIDTH / 2);
    const top = Math.floor(state.y) - CHARACTER_HEIGHT;
    this.body.setPosition(left, top).setFillStyle(state.alive ? BODY_COLOR : DEAD_COLOR);
    const eyeX =
      state.facing === 1 ? left + CHARACTER_WIDTH - EYE_INSET_X - EYE_SIZE : left + EYE_INSET_X;
    this.eye.setPosition(eyeX, top + EYE_INSET_Y);
  }

  destroy(): void {
    this.body.destroy();
    this.eye.destroy();
  }
}
