import * as Phaser from 'phaser';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  generateTerrain,
  terrainHash,
  type Terrain,
} from '@trincheira/shared';
import { TerrainView } from '../terrain/TerrainView.ts';

export const TERRAIN_TEST_SCENE = 'terrain-test';

/** Zoom que mostra o mapa inteiro (o mapa tem a mesma proporção da tela). */
const MIN_ZOOM = Math.min(GAME_WIDTH / MAP_WIDTH, GAME_HEIGHT / MAP_HEIGHT);

/** Seed vinda de ?seed=N, ou sorteada (o cliente pode sortear: a seed só escolhe o mapa). */
function initialSeed(): number {
  const param = new URLSearchParams(window.location.search).get('seed');
  const parsed = param === null ? Number.NaN : Number(param);
  if (Number.isInteger(parsed)) return parsed;
  return Math.floor(Math.random() * 2 ** 31);
}

/**
 * Cena de teste do terreno (R7), só no modo de desenvolvimento: ?scene=terrain[&seed=N].
 * A câmera principal mostra o mundo; uma câmera de interface, sem zoom, mostra o HUD.
 */
export class TerrainTestScene extends Phaser.Scene {
  private terrain!: Terrain;
  private view!: TerrainView;
  private hud!: Phaser.GameObjects.Text;
  private origin = '';

  constructor() {
    super(TERRAIN_TEST_SCENE);
  }

  create(): void {
    const seed = initialSeed();
    this.terrain = generateTerrain({ seed });
    this.origin = `seed ${seed}`;
    this.view = new TerrainView(this, this.terrain);

    const world = this.cameras.main;
    world.setBounds(0, 0, MAP_WIDTH, MAP_HEIGHT);
    world.setZoom(MIN_ZOOM);
    world.centerOn(MAP_WIDTH / 2, MAP_HEIGHT / 2);

    this.hud = this.add
      .text(12, 10, '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
        padding: { x: 8, y: 6 },
      })
      .setDepth(10);
    const ui = this.cameras.add(0, 0, GAME_WIDTH, GAME_HEIGHT);
    world.ignore(this.hud);
    ui.ignore(this.view.root);

    this.updateHud();
  }

  private updateHud(): void {
    this.hud.setText([`mapa: ${this.origin}`, `hash: ${terrainHash(this.terrain)}`]);
  }
}
