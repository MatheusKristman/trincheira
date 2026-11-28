import type * as Phaser from 'phaser';
import type { RgbaImage } from '@trincheira/shared';

/**
 * Lê os pixels RGBA de uma imagem já carregada no Phaser, desenhando-a num canvas 2D.
 * O alfa de um PNG é preservado exatamente; o terreno só depende dele (R3.1).
 */
export function imagePixels(scene: Phaser.Scene, key: string): RgbaImage {
  const source = scene.textures.get(key).getSourceImage();
  if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) {
    throw new Error(`imagePixels: a textura "${key}" não é uma imagem ou canvas`);
  }
  const { width, height } = source;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('imagePixels: canvas 2D indisponível');
  ctx.drawImage(source, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);
  return { width, height, data };
}
