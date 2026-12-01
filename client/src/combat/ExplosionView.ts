import * as Phaser from 'phaser';

/** Duração do clarão, em ms de tempo real (só apresentação). */
const FLASH_MS = 300;
const FLASH_COLOR = 0xffd27a;

/**
 * Clarão da explosão (R11.5): um círculo com o raio da explosão que cresce um pouco e some em
 * FLASH_MS. Usa tempo real e tweens do Phaser: não afeta a simulação.
 */
export class ExplosionView {
  private readonly scene: Phaser.Scene;
  private readonly parent: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    this.scene = scene;
    this.parent = parent;
  }

  play(x: number, y: number, radius: number): void {
    const flash = this.scene.add.circle(x, y, radius, FLASH_COLOR, 0.9);
    this.parent.add(flash);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 1.25,
      duration: FLASH_MS,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    });
  }
}
