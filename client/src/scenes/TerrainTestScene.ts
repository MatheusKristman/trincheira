import * as Phaser from 'phaser';
import {
  DEFAULT_WATER_LEVEL,
  GAME_HEIGHT,
  GAME_WIDTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  carveCircle,
  characterHash,
  generateTerrain,
  placeCharacter,
  runCharacterReference,
  runReferenceScenario,
  stepCharacter,
  terrainFromRgba,
  terrainHash,
  type CharacterIntent,
  type CharacterState,
  type DeathCause,
  type Terrain,
  type World,
} from '@trincheira/shared';
import { CharacterView } from '../character/CharacterView.ts';
import { createKeyboardIntent } from '../character/keyboardIntent.ts';
import { FixedStepLoop } from '../sim/FixedStepLoop.ts';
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

const CONTROLS_HELP = [
  'clique: explosão · botão direito: mover · roda: zoom · N: novo mapa · I: imagem · V: referência',
  'C: personagem sob o cursor · setas: andar · Enter/Backspace: pular · F: centralizar',
];

const DEATH_CAUSE_LABELS: Readonly<Record<DeathCause, string>> = {
  fall: 'queda',
  water: 'água',
  'out-of-map': 'fora do mapa',
  explosion: 'explosão',
};

/** Estado do personagem para o HUD: no chão, no ar ou morto (causa). (R10.5) */
function describeState(state: CharacterState): string {
  if (!state.alive)
    return `morto (${state.deathCause ? DEATH_CAUSE_LABELS[state.deathCause] : '?'})`;
  return state.grounded ? 'no chão' : 'no ar';
}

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
  /** Personagem de teste: o estado vem só do shared; o cliente desenha e envia intenções. */
  private character: CharacterState | null = null;
  private characterView: CharacterView | null = null;
  private characterHashText = '';
  private characterError = '';
  /** Hash do cenário de referência do personagem, mostrado depois da tecla V. (R9.1) */
  private characterReferenceHash = '';
  private keyboard!: { next(): CharacterIntent };
  private loop!: FixedStepLoop;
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

    this.keyboard = createKeyboardIntent(this);
    this.loop = new FixedStepLoop(() => this.stepCharacterOnce());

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
    this.removeCharacter();
    this.characterReferenceHash = '';
    this.updateHud();
  }

  /**
   * A cada quadro: o tempo real vira passos fixos, e cada passo chama o stepCharacter do shared
   * com a intenção do teclado (R9.2, R10.2, R10.3). O cliente só desenha o resultado.
   */
  update(_time: number, delta: number): void {
    if (!this.character) return;
    this.loop.advance(delta);
    this.characterView?.update(this.character);
    // O texto do HUD só é refeito quando o estado muda (refazer o texto a cada quadro custa caro).
    const hash = characterHash(this.character);
    if (hash !== this.characterHashText) {
      this.characterHashText = hash;
      this.updateHud();
    }
  }

  private stepCharacterOnce(): void {
    if (this.character) {
      this.character = stepCharacter(this.character, this.keyboard.next(), this.world);
    }
  }

  /** C: posiciona (ou reposiciona) o personagem na coluna sob o cursor. (R10.1, R2) */
  private placeCharacterAtPointer(): void {
    const pointer = this.input.activePointer;
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    try {
      this.character = placeCharacter(this.world, Math.floor(point.x));
      this.characterError = '';
    } catch (error) {
      this.characterError = error instanceof Error ? error.message : String(error);
      this.updateHud();
      return;
    }
    // Começa do zero: sem sobra de tempo nem pulo pendente de antes.
    this.loop.reset();
    this.keyboard.next();
    this.characterView ??= new CharacterView(this, this.overlay);
    this.characterView.update(this.character);
    this.characterHashText = characterHash(this.character);
    this.updateHud();
  }

  private removeCharacter(): void {
    this.character = null;
    this.characterView?.destroy();
    this.characterView = null;
    this.characterHashText = '';
    this.characterError = '';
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
      // Cenário de referência do personagem: compare com CHARACTER_REFERENCE_HASH de
      // shared/src/character/reference.test.ts, em cada navegador (R9.1).
      this.characterReferenceHash = characterHash(runCharacterReference().final);
      this.updateHud();
    });

    // C: personagem sob o cursor (R10.1). F: centraliza a câmera nele; o arrasto continua livre.
    this.input.keyboard?.on('keydown-C', () => this.placeCharacterAtPointer());
    this.input.keyboard?.on('keydown-F', () => {
      if (this.character) this.cameras.main.centerOn(this.character.x, this.character.y - 10);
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
    const lines = [`mapa: ${this.origin}`, `hash: ${this.hash}`, `fps:  ${this.fps}`];
    if (this.character) {
      const c = this.character;
      lines.push(
        `personagem: vida ${c.health}/${c.params.maxHealth} · ${describeState(c)} · ` +
          `hash ${this.characterHashText}`,
      );
    } else {
      lines.push('personagem: nenhum (C sobre o mapa)');
    }
    if (this.characterError) lines.push(`erro: ${this.characterError}`);
    if (this.characterReferenceHash) lines.push(`ref. personagem ${this.characterReferenceHash}`);
    this.hud.setText([...lines, ...CONTROLS_HELP]);
  }
}
