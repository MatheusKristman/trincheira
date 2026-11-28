import { describe, expect, it } from 'vitest';
import { isSolid } from '../terrain/terrain.ts';
import { asciiTerrain } from './asciiTerrain.ts';

describe('asciiTerrain', () => {
  const drawing = [
    '.....', //
    '..#..',
    '#...#',
    '#####',
  ];

  it('tem a largura e a altura do desenho', () => {
    const t = asciiTerrain(drawing);
    expect(t.width).toBe(5);
    expect(t.height).toBe(4);
  });

  it('marca sólido onde há # e vazio onde há .', () => {
    const t = asciiTerrain(drawing);
    drawing.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        expect(isSolid(t, x, y), `(${x}, ${y})`).toBe(row[x] === '#');
      }
    });
  });

  it('recusa linhas de tamanhos diferentes', () => {
    expect(() => asciiTerrain(['...', '..'])).toThrow(/linha 1/);
  });

  it('recusa caracteres desconhecidos', () => {
    expect(() => asciiTerrain(['.x.'])).toThrow(/caractere desconhecido 'x'/);
  });

  it('recusa desenho vazio', () => {
    expect(() => asciiTerrain([])).toThrow(/vazio/);
    expect(() => asciiTerrain([''])).toThrow(/vazio/);
  });
});
