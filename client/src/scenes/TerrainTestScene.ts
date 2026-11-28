import * as Phaser from 'phaser';
import {
  DEFAULT_WATER_LEVEL,
  GAME_HEIGHT,
  GAME_WIDTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  carveCircle,
  generateTerrain,
  runReferenceScenario,
  terrainFromRgba,
  terrainHash,
  type Terrain,
  type World,
} from '@trincheira/shared';
import { TerrainView } from '../terrain/TerrainView.ts';
import { WaterView } from '../terrain/WaterView.ts';
import { imagePixels } from '../terrain/imagePixels.ts';

export const TERRAIN_TEST_SCENE = 'terrain-test';

/** Zoom que mostra o mapa inteiro (o mapa tem a mesma proporção da tela). */
const MIN_ZOOM = Math.min(GAME_WIDTH / MAP_WIDTH, GAME_HEIGHT / MAP_HEIGHT);

/** Zoom máximo da câmera. (R7.4) */
const MAX_ZOOM = 2;
/** Fator de zoom por passo da roda do mouse. */
const ZOOM_STEP = 1.1;
/** Raio da explosão do clique. (R7.2) */
const CLICK_EXPLOSION_RADIUS = 40;

/** Intervalo de atualização do FPS no HUD, em ms (duas vezes por segundo). (R7.7) */
const FPS_INTERVAL_MS = 500;

const CONTROLS_HELP =
  'clique: explosão · botão direito: mover · roda: zoom · N: novo mapa · I: imagem · V: referência';

/** Mapa de exemplo por imagem (gerado por tooling/make-sample-map.ts). (R7.6) */
const SAMPLE_MAP_KEY = 'sample-map';
const SAMPLE_MAP_URL = 'maps/sample-map.png';

/** Seed sorteada no cliente: aqui ela só escolhe o mapa, não decide resultado de jogo. */
function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** Seed vinda de ?seed=N, ou sorteada. */
function initialSeed(): number {
  const param = new URLSearchParams(window.location.search).get('seed');
  const parsed = param === null ? Number.NaN : Number(param);
  return Number.isInteger(parsed) ? parsed : randomSeed();
}

/**
 * Cena de teste do terreno (R7), só no modo de desenvolvimento: ?scene=terrain[&seed=N].
 * A câmera principal mostra o mundo; uma câmera de interface, sem zoom, mostra o HUD.
 */
export class TerrainTestScene extends Phaser.Scene {
  private terrain!: Terrain;
  /** Mundo da simulação: o terreno atual e a água padrão. (R7.1) */
  private world!: World;
  private view!: TerrainView;
  /** Objetos do mundo desenhados por cima do terreno (água; depois, o personagem). */
  private overlay!: Phaser.GameObjects.Container;
  private water!: WaterView;
  private hud!: Phaser.GameObjects.Text;
  private origin = '';
  private hash = '';
  private fps = 0;
  private dragFrom: { x: number; y: number } | null = null;

  constructor() {
    super(TERRAIN_TEST_SCENE);
  }

  preload(): void {
    this.load.image(SAMPLE_MAP_KEY, SAMPLE_MAP_URL);
  }

  create(): void {
    const seed = initialSeed();
    this.terrain = generateTerrain({ seed });
    this.origin = `seed ${seed}`;
    this.hash = terrainHash(this.terrain);
    this.view = new TerrainView(this, this.terrain);
    this.world = { terrain: this.terrain, waterLevel: DEFAULT_WATER_LEVEL };
    this.overlay = this.add.container(0, 0).setDepth(1);
    this.water = new WaterView(this, this.overlay, this.world);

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
    ui.ignore([this.view.root, this.overlay]);

    this.setupInput();
    this.time.addEvent({
      delay: FPS_INTERVAL_MS,
      loop: true,
      callback: () => {
        this.fps = Math.round(this.game.loop.actualFps);
        this.updateHud();
      },
    });
    this.updateHud();
  }

  /** Troca o mapa inteiro (novo terreno), mantendo a câmera. (R7.5, R5.1) */
  private loadTerrain(terrain: Terrain, origin: string): void {
    this.terrain = terrain;
    this.origin = origin;
    this.hash = terrainHash(terrain);
    this.view.reset(terrain);
    this.world = { terrain, waterLevel: DEFAULT_WATER_LEVEL };
    this.water.reset(this.world);
    this.updateHud();
  }

  private setupInput(): void {
    this.input.mouse?.disableContextMenu();

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) {
        this.dragFrom = { x: pointer.x, y: pointer.y };
      } else if (pointer.leftButtonDown()) {
        this.explodeAt(pointer);
      }
    });

    // Arrasto com o botão direito: move a câmera; os limites vêm de setBounds. (R7.3)
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.dragFrom || !pointer.rightButtonDown()) return;
      const camera = this.cameras.main;
      camera.scrollX -= (pointer.x - this.dragFrom.x) / camera.zoom;
      camera.scrollY -= (pointer.y - this.dragFrom.y) / camera.zoom;
      this.dragFrom = { x: pointer.x, y: pointer.y };
    });
    const stopDrag = () => {
      this.dragFrom = null;
    };
    this.input.on('pointerup', stopDrag);
    this.input.on('pointerupoutside', stopDrag);

    // N: novo mapa com seed sorteada (R7.5). I: mapa de exemplo por imagem (R7.6). V: cenário de referência, para comparar o hash
    // entre navegadores com REFERENCE_SCENARIO_HASH de shared/src/terrain/reference.test.ts (R5.1).
    this.input.keyboard?.on('keydown-N', () => {
      const seed = randomSeed();
      this.loadTerrain(generateTerrain({ seed }), `seed ${seed}`);
    });
    this.input.keyboard?.on('keydown-I', () => {
      const terrain = terrainFromRgba(imagePixels(this, SAMPLE_MAP_KEY));
      this.loadTerrain(terrain, 'imagem sample-map');
    });
    this.input.keyboard?.on('keydown-V', () => {
      this.loadTerrain(runReferenceScenario(), 'referência');
    });

    this.input.on(
      'wheel',
      (pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
        if (dy === 0) return;
        this.zoomAt(pointer.x, pointer.y, dy > 0 ? 1 / ZOOM_STEP : ZOOM_STEP);
      },
    );
  }

  /** Explosão de raio 40 no ponto do mapa sob o cursor, com a câmera atual. (R7.2, R6.2) */
  private explodeAt(pointer: Phaser.Input.Pointer): void {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const rect = carveCircle(this.terrain, point.x, point.y, CLICK_EXPLOSION_RADIUS);
    if (!rect) return; // nada mudou (céu ou área já vazia): hash e desenho continuam iguais
    this.view.redrawRect(rect);
    this.hash = terrainHash(this.terrain); // só quando o terreno muda: custa alguns ms
    this.updateHud();
  }

  /**
   * Zoom centrado no cursor, limitado a [MIN_ZOOM, MAX_ZOOM]. (R7.4)
   * A matriz da câmera só é atualizada na renderização, então o scroll novo é calculado pela
   * transformação da câmera (origem no centro): tela = (mundo - scroll - meio) * zoom + meio.
   */
  private zoomAt(screenX: number, screenY: number, factor: number): void {
    const camera = this.cameras.main;
    const oldZoom = camera.zoom;
    const newZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, oldZoom * factor));
    if (newZoom === oldZoom) return;
    const halfW = camera.width / 2;
    const halfH = camera.height / 2;
    const worldX = (screenX - halfW) / oldZoom + halfW + camera.scrollX;
    const worldY = (screenY - halfH) / oldZoom + halfH + camera.scrollY;
    camera.setZoom(newZoom);
    camera.scrollX = worldX - (screenX - halfW) / newZoom - halfW;
    camera.scrollY = worldY - (screenY - halfH) / newZoom - halfH;
  }

  private updateHud(): void {
    this.hud.setText([
      `mapa: ${this.origin}`,
      `hash: ${this.hash}`,
      `fps:  ${this.fps}`,
      CONTROLS_HELP,
    ]);
  }
}
