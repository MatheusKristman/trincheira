import * as Phaser from 'phaser';
import {
  AIM_UNITS_PER_DEGREE,
  BAZOOKA,
  DEFAULT_WATER_LEVEL,
  GAME_HEIGHT,
  GAME_WIDTH,
  MAP_HEIGHT,
  MAP_WIDTH,
  WIND_MAX,
  characterHash,
  createFighter,
  createSimulation,
  explode,
  generateTerrain,
  placeCharacter,
  runCharacterReference,
  runReferenceScenario,
  runShotReference,
  simulationHash,
  stepSimulation,
  terrainFromRgba,
  terrainHash,
  type CharacterState,
  type DeathCause,
  type PlayerIntent,
  type Rect,
  type SimulationState,
  type Terrain,
  type World,
} from '@trincheira/shared';
import { CharacterView } from '../character/CharacterView.ts';
import { createKeyboardIntent } from '../character/keyboardIntent.ts';
import { AimView } from '../combat/AimView.ts';
import { ExplosionView } from '../combat/ExplosionView.ts';
import { PowerBarView } from '../combat/PowerBarView.ts';
import { ProjectileView } from '../combat/ProjectileView.ts';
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
/** Intervalo de atualização do FPS no HUD, em ms (duas vezes por segundo). (R7.7) */
const FPS_INTERVAL_MS = 500;

const CONTROLS_HELP = [
  'clique: explosão · botão direito: mover · roda: zoom · N: novo mapa · I: imagem · V: referência',
  'C: personagem · T: alvo · ←→: andar · ↑↓: mira · Espaço: tiro · Enter/Backspace: pular',
  'W: vento · F: centralizar',
];

/** Máximo de lutadores na cena: o de uma partida 2x2. (R11.3) */
const MAX_FIGHTERS = 8;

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

/** Vento para o HUD: seta no sentido e intensidade. (R11.6) */
function describeWind(wind: number): string {
  if (wind === 0) return 'vento 0';
  return `vento ${wind < 0 ? '←' : '→'} ${Math.abs(wind)}`;
}

/** Vento sorteado no cliente: só escolhe o valor de entrada da simulação. (R11.4) */
function randomWind(): number {
  return Math.floor(Math.random() * (2 * WIND_MAX + 1)) - WIND_MAX;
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
  /** Objetos do mundo desenhados por cima do terreno (água, lutadores). */
  private overlay!: Phaser.GameObjects.Container;
  private effects!: Phaser.GameObjects.Container;
  private water!: WaterView;
  /**
   * Simulação da cena: o estado vem só do shared (stepSimulation); o cliente desenha e envia as
   * intenções do lutador controlado. Os alvos ficam sem intenção. (ADR-005)
   */
  private sim: SimulationState = createSimulation([]);
  /** Índice do lutador controlado pelo teclado, ou null. */
  private controlled: number | null = null;
  /** Um desenho por lutador, na mesma ordem. */
  private fighterViews: CharacterView[] = [];
  private aimView!: AimView;
  private powerBar!: PowerBarView;
  private projectileView!: ProjectileView;
  private explosionView!: ExplosionView;
  private simHashText = '';
  private fighterError = '';
  /** Hash do cenário de referência do personagem, mostrado depois da tecla V. (R9.1) */
  private characterReferenceHash = '';
  /** Hashes da referência do tiro (estado / terreno), mostrados depois da tecla V. (R10.1) */
  private shotReferenceHashes = '';
  private keyboard!: { next(): PlayerIntent };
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
    // Camada própria, acima dos lutadores: mira, barra, projétil e clarão. (R11.5)
    const effects = this.add.container(0, 0).setDepth(2);
    this.aimView = new AimView(this, effects);
    this.powerBar = new PowerBarView(this, effects);
    this.projectileView = new ProjectileView(this, effects);
    this.explosionView = new ExplosionView(this, effects);
    this.effects = effects;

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
    ui.ignore([this.view.root, this.overlay, this.effects]);

    this.keyboard = createKeyboardIntent(this);
    this.loop = new FixedStepLoop(() => this.stepSimulationOnce());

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
    this.removeFighters();
    this.characterReferenceHash = '';
    this.shotReferenceHashes = '';
    this.updateHud();
  }

  /**
   * A cada quadro: o tempo real vira passos fixos, e cada passo chama o stepSimulation do shared
   * com a intenção do teclado para o lutador controlado (ADR-004, ADR-005). O cliente só desenha.
   */
  update(_time: number, delta: number): void {
    if (this.sim.fighters.length === 0) return;
    this.loop.advance(delta);
    this.drawSimulation();
    // O texto do HUD só é refeito quando o estado muda (refazer o texto a cada quadro custa caro).
    const hash = simulationHash(this.sim);
    if (hash !== this.simHashText) {
      this.simHashText = hash;
      this.updateHud();
    }
  }

  /** Desenha o estado atual: lutadores, mira e barra do controlado, projétil. */
  private drawSimulation(): void {
    this.sim.fighters.forEach((fighter, i) => this.fighterViews[i]?.update(fighter.character));
    const controlled =
      this.controlled === null ? null : (this.sim.fighters[this.controlled] ?? null);
    this.aimView.update(controlled);
    this.powerBar.update(controlled);
    this.projectileView.update(this.sim.projectile);
  }

  /** Explosão vinda da simulação ou do clique: redesenha o terreno e mostra o clarão. */
  private showExplosion(x: number, y: number, radius: number, rect: Rect | null): void {
    this.explosionView.play(x, y, radius);
    if (!rect) return;
    this.view.redrawRect(rect);
    this.hash = terrainHash(this.terrain); // só quando o terreno muda: custa alguns ms
  }

  private stepSimulationOnce(): void {
    const intents: (PlayerIntent | undefined)[] = [];
    if (this.controlled !== null) intents[this.controlled] = this.keyboard.next();
    const { state, events } = stepSimulation(this.sim, intents, this.world);
    this.sim = state;
    for (const event of events) {
      if (event.type === 'explosion')
        this.showExplosion(event.x, event.y, event.radius, event.rect);
    }
  }

  /**
   * C: cria ou reposiciona o lutador controlado na coluna sob o cursor (spec 002: R10.1).
   * T: cria um alvo sem controle (R11.3). No máximo MAX_FIGHTERS lutadores.
   */
  private placeFighterAtPointer(kind: 'controlled' | 'target'): void {
    const pointer = this.input.activePointer;
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const replacing = kind === 'controlled' && this.controlled !== null;
    if (!replacing && this.sim.fighters.length >= MAX_FIGHTERS) {
      this.fighterError = `máximo de ${MAX_FIGHTERS} lutadores na cena`;
      this.updateHud();
      return;
    }
    let character: CharacterState;
    try {
      character = placeCharacter(this.world, Math.floor(point.x));
    } catch (error) {
      this.fighterError = error instanceof Error ? error.message : String(error);
      this.updateHud();
      return;
    }
    this.fighterError = '';
    const fighter = createFighter(character);
    const fighters = [...this.sim.fighters];
    if (replacing && this.controlled !== null) {
      fighters[this.controlled] = fighter;
    } else {
      fighters.push(fighter);
      this.fighterViews.push(new CharacterView(this, this.overlay));
      if (kind === 'controlled') this.controlled = fighters.length - 1;
    }
    this.sim = { ...this.sim, fighters };
    if (kind === 'controlled') {
      // Começa do zero: sem sobra de tempo nem pulo pendente de antes.
      this.loop.reset();
      this.keyboard.next();
    }
    this.drawSimulation();
    this.simHashText = simulationHash(this.sim);
    this.updateHud();
  }

  /** Troca de mapa: remove lutadores e projétil, mantendo o vento. */
  private removeFighters(): void {
    this.sim = createSimulation([], this.sim.wind);
    this.controlled = null;
    for (const view of this.fighterViews) view.destroy();
    this.fighterViews = [];
    this.drawSimulation();
    this.simHashText = '';
    this.fighterError = '';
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
      // Cenário de referência do tiro: compare com SHOT_REFERENCE_HASH e
      // SHOT_REFERENCE_TERRAIN_HASH de shared/src/simulation/reference.test.ts (R10.1).
      const shot = runShotReference();
      this.shotReferenceHashes = `${simulationHash(shot.final)} / ${terrainHash(shot.terrain)}`;
      this.updateHud();
    });

    // C: lutador controlado sob o cursor. T: alvo. W: vento novo para os próximos disparos.
    // F: centraliza a câmera no controlado; o arrasto continua livre.
    this.input.keyboard?.on('keydown-C', () => this.placeFighterAtPointer('controlled'));
    this.input.keyboard?.on('keydown-T', () => this.placeFighterAtPointer('target'));
    this.input.keyboard?.on('keydown-W', () => {
      this.sim = { ...this.sim, wind: randomWind() };
      this.updateHud();
    });
    this.input.keyboard?.on('keydown-F', () => {
      const fighter = this.controlled === null ? undefined : this.sim.fighters[this.controlled];
      if (fighter) this.cameras.main.centerOn(fighter.character.x, fighter.character.y - 10);
    });

    this.input.on(
      'wheel',
      (pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
        if (dy === 0) return;
        this.zoomAt(pointer.x, pointer.y, dy > 0 ? 1 / ZOOM_STEP : ZOOM_STEP);
      },
    );
  }

  /**
   * Clique: explosão completa da bazuca no ponto sob o cursor — cratera, dano e empurrão nos
   * lutadores (R11.7). Só na cena de teste: numa partida, explosões vêm só da simulação.
   */
  private explodeAt(pointer: Phaser.Input.Pointer): void {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const characters = this.sim.fighters.map((f) => f.character);
    const result = explode(characters, this.world, point.x, point.y, BAZOOKA);
    this.sim = {
      ...this.sim,
      fighters: this.sim.fighters.map((f, i) => ({
        ...f,
        character: result.characters[i] ?? f.character,
      })),
    };
    this.showExplosion(point.x, point.y, BAZOOKA.explosionRadius, result.rect);
    this.drawSimulation();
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
    const controlled = this.controlled === null ? undefined : this.sim.fighters[this.controlled];
    const aim = controlled ? `mira ${controlled.aim / AIM_UNITS_PER_DEGREE}°` : 'mira -';
    lines.push(`${describeWind(this.sim.wind)} · ${aim} · simulação ${this.simHashText || '-'}`);
    if (this.sim.fighters.length === 0) lines.push('lutadores: nenhum (C ou T sobre o mapa)');
    this.sim.fighters.forEach((f, i) => {
      const c = f.character;
      const role = i === this.controlled ? 'controlado' : 'alvo';
      lines.push(`#${i + 1} ${role}: vida ${c.health}/${c.params.maxHealth} · ${describeState(c)}`);
    });
    if (this.fighterError) lines.push(`erro: ${this.fighterError}`);
    if (this.characterReferenceHash) lines.push(`ref. personagem ${this.characterReferenceHash}`);
    if (this.shotReferenceHashes) lines.push(`ref. tiro ${this.shotReferenceHashes}`);
    this.hud.setText([...lines, ...CONTROLS_HELP]);
  }
}
