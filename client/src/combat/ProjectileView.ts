import * as Phaser from 'phaser';
import type { ProjectileState } from '@trincheira/shared';

const PROJECTILE_RADIUS = 3;
const PROJECTILE_COLOR = 0x111111;

/** Projétil em voo (R11.5): um círculo pequeno na posição do shared. Some sem projétil. */
export class ProjectileView {
  private readonly dot: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    this.dot = scene.add
      .circle(0, 0, PROJECTILE_RADIUS, PROJECTILE_COLOR)
      .setStrokeStyle(1, 0xffffff);
    parent.add(this.dot);
    this.dot.setVisible(false);
  }

  update(projectile: ProjectileState | null): void {
    if (!projectile) {
      this.dot.setVisible(false);
      return;
    }
    this.dot.setPosition(projectile.x, projectile.y).setVisible(true);
  }
}
