import * as Phaser from 'phaser';
import { CHARACTER_HEIGHT, aimDirection, type Fighter } from '@trincheira/shared';

/** Distância da mira até o centro do corpo, em px. */
const AIM_DISTANCE = 40;
const AIM_RADIUS = 4;
const AIM_COLOR = 0xff3b30;

/**
 * Mira do lutador controlado (R11.5): um círculo a AIM_DISTANCE px do centro do corpo, na
 * direção de aimDirection — a mesma função que o shared usa no disparo. Some sem lutador ou
 * com ele morto.
 */
export class AimView {
  private readonly marker: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    this.marker = scene.add.circle(0, 0, AIM_RADIUS).setStrokeStyle(2, AIM_COLOR);
    parent.add(this.marker);
    this.marker.setVisible(false);
  }

  update(fighter: Fighter | null): void {
    if (!fighter || !fighter.character.alive) {
      this.marker.setVisible(false);
      return;
    }
    const { character } = fighter;
    const direction = aimDirection(fighter.aim, character.facing);
    this.marker
      .setPosition(
        character.x + direction.x * AIM_DISTANCE,
        character.y - CHARACTER_HEIGHT / 2 + direction.y * AIM_DISTANCE,
      )
      .setVisible(true);
  }
}
