import { describe, expect, it } from 'vitest';
import { MAP_HEIGHT, MAP_WIDTH } from '../constants.ts';
import { terrainFromRgba, type RgbaImage } from './fromRgba.ts';
import { isSolid } from './terrain.ts';

/** Imagem a partir de um desenho em texto: '#' = opaco (alfa 255), '.' = transparente. */
function imageFromArt(rows: string[]): RgbaImage {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const data = new Uint8ClampedArray(width * height * 4);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const i = (y * width + x) * 4;
      data[i] = 90; // cor qualquer: só o alfa importa
      data[i + 3] = ch === '#' ? 255 : 0;
    });
  });
  return { width, height, data };
}

describe('terrainFromRgba', () => {
  it('considera sólido alfa >= 128 e vazio o resto (R3.1)', () => {
    const data = new Uint8Array(4 * 4);
    [0, 127, 128, 255].forEach((alpha, i) => {
      data[i * 4 + 3] = alpha;
    });
    const t = terrainFromRgba({ width: 4, height: 1, data }, 4, 1);
    expect([0, 1, 2, 3].map((x) => isSolid(t, x, 0))).toEqual([false, false, true, true]);
  });

  it('ignora as cores: só o canal alfa decide', () => {
    const data = new Uint8Array([255, 255, 255, 0, 0, 0, 0, 200]);
    const t = terrainFromRgba({ width: 2, height: 1, data }, 2, 1);
    expect([isSolid(t, 0, 0), isSolid(t, 1, 0)]).toEqual([false, true]);
  });

  it('aceita Uint8Array e Uint8ClampedArray com o mesmo resultado', () => {
    const clamped = imageFromArt(['#.#', '.#.']);
    const plain = { ...clamped, data: new Uint8Array(clamped.data) };
    expect(terrainFromRgba(plain, 3, 2).cells).toEqual(terrainFromRgba(clamped, 3, 2).cells);
  });

  it('preserva cavernas e ilhas flutuantes (R3.3)', () => {
    const art = [
      '..........',
      '...###....', // ilha flutuante
      '..........',
      '#######...',
      '##.....###', // caverna
      '##.....###',
      '##########',
    ];
    const t = terrainFromRgba(imageFromArt(art), 10, 7);
    art.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        expect(isSolid(t, x, y), `(${x}, ${y})`).toBe(ch === '#');
      });
    });
  });

  it('usa 2560x1440 como tamanho esperado padrão', () => {
    const data = new Uint8ClampedArray(MAP_WIDTH * MAP_HEIGHT * 4);
    data[(MAP_HEIGHT - 1) * MAP_WIDTH * 4 + 3] = 255;
    const t = terrainFromRgba({ width: MAP_WIDTH, height: MAP_HEIGHT, data });
    expect(isSolid(t, 0, MAP_HEIGHT - 1)).toBe(true);
    expect(isSolid(t, 1, MAP_HEIGHT - 1)).toBe(false);
  });

  it('recusa imagem de tamanho diferente com o esperado e o recebido na mensagem (R3.2)', () => {
    const image = imageFromArt(['##', '##']);
    expect(() => terrainFromRgba(image)).toThrow(RangeError);
    expect(() => terrainFromRgba(image)).toThrow('esperado 2560x1440, recebido 2x2');
    expect(() => terrainFromRgba(image, 2, 3)).toThrow('esperado 2x3, recebido 2x2');
  });

  it('recusa dados incompletos (R3.2)', () => {
    const short = { width: 2, height: 2, data: new Uint8Array(15) };
    expect(() => terrainFromRgba(short, 2, 2)).toThrow(RangeError);
    expect(() => terrainFromRgba(short, 2, 2)).toThrow('esperado 16 bytes RGBA (2x2), recebido 15');
  });
});
