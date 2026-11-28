import * as Phaser from 'phaser';
import { waterY, type World } from '@trincheira/shared';

/** Cor e opacidade provisórias da água (a arte final fica para depois). */
const WATER_COLOR = 0x2f6fd6;
const WATER_ALPHA = 0.6;
/** Linha mais clara na superfície da água, em px. */
const SURFACE_COLOR = 0x9cc8ff;
const SURFACE_ALPHA = 0.85;
const SURFACE_THICKNESS = 2;

/**
 * Desenha a água do World (R7.3): faixa azul semitransparente de waterY até o fundo do mapa,
 * por cima do terreno. Só apresentação: a regra da água está no shared (waterY, stepCharacter).
 */
export class WaterView {
  private readonly body: Phaser.GameObjects.Rectangle;
  private readonly surface: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, world: World) {
    this.body = scene.add.rectangle(0, 0, 1, 1, WATER_COLOR, WATER_ALPHA).setOrigin(0, 0);
    this.surface = scene.add
      .rectangle(0, 0, 1, SURFACE_THICKNESS, SURFACE_COLOR, SURFACE_ALPHA)
      .setOrigin(0, 0);
    parent.add([this.body, this.surface]);
    this.reset(world);
  }

  /** Redesenha para outro mundo (novo mapa ou outro nível de água). */
  reset(world: World): void {
    const { width, height } = world.terrain;
    const top = waterY(world);
    this.body.setPosition(0, top).setSize(width, Math.max(0, height - top));
    this.surface.setPosition(0, top).setSize(width, SURFACE_THICKNESS);
  }
}
