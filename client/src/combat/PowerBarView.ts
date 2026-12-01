import * as Phaser from 'phaser';
import { CHARACTER_HEIGHT, CHARGE_STEPS, type Fighter } from '@trincheira/shared';

const BAR_WIDTH = 30;
const BAR_HEIGHT = 4;
/** Distância entre a cabeça do lutador e a barra, em px. */
const BAR_GAP = 8;
const BACK_COLOR = 0x1d1d1d;
const FILL_COLOR = 0xffb020;

/**
 * Barra de força durante a carga (R11.5): acima do lutador, proporcional a
 * charge / CHARGE_STEPS. Some quando não há carga.
 */
export class PowerBarView {
  private readonly back: Phaser.GameObjects.Rectangle;
  private readonly fill: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    this.back = scene.add.rectangle(0, 0, BAR_WIDTH, BAR_HEIGHT, BACK_COLOR, 0.7).setOrigin(0, 0);
    this.fill = scene.add.rectangle(0, 0, BAR_WIDTH, BAR_HEIGHT, FILL_COLOR).setOrigin(0, 0);
    parent.add([this.back, this.fill]);
    this.update(null);
  }

  update(fighter: Fighter | null): void {
    const visible = fighter !== null && fighter.charge > 0;
    this.back.setVisible(visible);
    this.fill.setVisible(visible);
    if (!visible) return;
    const { character } = fighter;
    const left = character.x - BAR_WIDTH / 2;
    const top = character.y - CHARACTER_HEIGHT - BAR_GAP - BAR_HEIGHT;
    this.back.setPosition(left, top);
    this.fill
      .setPosition(left, top)
      .setSize((BAR_WIDTH * fighter.charge) / CHARGE_STEPS, BAR_HEIGHT);
  }
}
