import * as Phaser from 'phaser';
import type { Rect, Terrain } from '@trincheira/shared';
import { GRASS_DEPTH, SKY_BOTTOM, SKY_TOP, TRANSPARENT, fillColor, grassColor } from './palette.ts';

/** Lado dos blocos de textura. Uma explosão só redesenha (e reenvia à GPU) os blocos tocados. */
export const CHUNK_SIZE = 512;

interface Chunk {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly texture: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;
}

let nextViewId = 0;

/**
 * Envia o canvas do bloco à GPU. O refresh() do Phaser redefine o filtro pela config global
 * (LINEAR) e, em texturas de lado potência de 2 como os blocos, liga REPEAT nas bordas: juntos,
 * borram a grama e criam linhas nas divisas entre blocos (a borda amostra o lado oposto).
 * Por isso filtro e bordas são reaplicados a cada envio.
 */
function uploadChunk(texture: Phaser.Textures.CanvasTexture): void {
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  const clamp = Phaser.Textures.WrapMode.CLAMP_TO_EDGE;
  texture.source[0]?.setWrap(clamp, clamp);
}

/**
 * Desenha o terreno do shared em blocos de CanvasTexture (R6). Só apresentação: nunca altera o
 * terreno. A máscara de grama é calculada no reset, a partir do terreno inicial, para que as
 * bordas abertas por explosões apareçam sem grama (R6.3).
 */
export class TerrainView {
  /** Todos os objetos do mundo desenhados pela view (céu e blocos), para câmeras ignorarem. */
  readonly root: Phaser.GameObjects.Container;

  private readonly scene: Phaser.Scene;
  private readonly id = nextViewId++;
  private terrain: Terrain;
  private grass = new Uint8Array(0); // 0 = não é grama; d + 1 = grama na profundidade d
  private chunks: Chunk[] = [];
  private skyKey = '';

  constructor(scene: Phaser.Scene, terrain: Terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.root = scene.add.container(0, 0);
    this.reset(terrain);
  }

  /** Troca o terreno (novo mapa): recalcula a grama e desenha tudo. */
  reset(terrain: Terrain): void {
    this.terrain = terrain;
    this.destroyChildren();
    this.createSky();
    this.computeGrass();
    this.createChunks();
    for (const chunk of this.chunks) this.drawChunkRegion(chunk, 0, 0, chunk.width, chunk.height);
  }

  /** Redesenha só os blocos que intersectam o retângulo alterado. (R6.2) */
  redrawRect(rect: Rect): void {
    const x2 = rect.x + rect.width;
    const y2 = rect.y + rect.height;
    for (const chunk of this.chunks) {
      const left = Math.max(rect.x, chunk.x);
      const top = Math.max(rect.y, chunk.y);
      const right = Math.min(x2, chunk.x + chunk.width);
      const bottom = Math.min(y2, chunk.y + chunk.height);
      if (left >= right || top >= bottom) continue;
      this.drawChunkRegion(chunk, left - chunk.x, top - chunk.y, right - left, bottom - top);
    }
  }

  destroy(): void {
    this.destroyChildren();
    this.root.destroy();
  }

  private computeGrass(): void {
    const { width, height, cells } = this.terrain;
    this.grass = new Uint8Array(width * height);
    for (let x = 0; x < width; x++) {
      let depth = -1; // -1 = fora de uma faixa de grama
      for (let y = 0; y < height; y++) {
        const i = y * width + x;
        if (cells[i] !== 1) {
          depth = -1;
          continue;
        }
        // Superfície: sólido com vazio acima (ou topo do mapa) inicia uma faixa de grama.
        if (y === 0 || cells[i - width] !== 1) depth = 0;
        if (depth >= 0 && depth < GRASS_DEPTH) {
          this.grass[i] = depth + 1;
          depth++;
        }
      }
    }
  }

  private createSky(): void {
    // Um canvas de 1 px de largura com o gradiente, esticado para o tamanho do mapa. (R6.4)
    this.skyKey = `terrain-sky-${this.id}`;
    const { height, width } = this.terrain;
    const texture = this.scene.textures.createCanvas(this.skyKey, 1, height);
    if (!texture) throw new Error('não foi possível criar a textura do céu');
    const ctx = texture.getContext();
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, SKY_TOP);
    gradient.addColorStop(1, SKY_BOTTOM);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1, height);
    texture.refresh();
    const sky = this.scene.add.image(0, 0, this.skyKey).setOrigin(0).setDisplaySize(width, height);
    this.root.add(sky);
  }

  private createChunks(): void {
    const { width, height } = this.terrain;
    for (let y = 0; y < height; y += CHUNK_SIZE) {
      for (let x = 0; x < width; x += CHUNK_SIZE) {
        const w = Math.min(CHUNK_SIZE, width - x);
        const h = Math.min(CHUNK_SIZE, height - y);
        const key = `terrain-chunk-${this.id}-${x}-${y}`;
        const texture = this.scene.textures.createCanvas(key, w, h);
        if (!texture) throw new Error(`não foi possível criar a textura ${key}`);
        const image = this.scene.add.image(x, y, key).setOrigin(0);
        this.root.add(image);
        this.chunks.push({ x, y, width: w, height: h, texture, image });
      }
    }
  }

  /** Redesenha a região (rx, ry, rw, rh), em coordenadas locais do bloco, e envia à GPU. */
  private drawChunkRegion(chunk: Chunk, rx: number, ry: number, rw: number, rh: number): void {
    const { width, cells } = this.terrain;
    const ctx = chunk.texture.getContext();
    const imageData = ctx.createImageData(rw, rh);
    const pixels = new Uint32Array(imageData.data.buffer);
    for (let y = 0; y < rh; y++) {
      const wy = chunk.y + ry + y;
      for (let x = 0; x < rw; x++) {
        const wx = chunk.x + rx + x;
        const i = wy * width + wx;
        let color = TRANSPARENT;
        if (cells[i] === 1) {
          const g = this.grass[i] ?? 0;
          color = g > 0 ? grassColor(g - 1) : fillColor(wx, wy);
        }
        pixels[y * rw + x] = color;
      }
    }
    ctx.putImageData(imageData, rx, ry);
    uploadChunk(chunk.texture);
  }

  private destroyChildren(): void {
    for (const chunk of this.chunks) {
      chunk.image.destroy();
      this.scene.textures.remove(chunk.texture);
    }
    this.chunks = [];
    this.root.removeAll(true);
    if (this.skyKey && this.scene.textures.exists(this.skyKey)) {
      this.scene.textures.remove(this.skyKey);
    }
  }
}
