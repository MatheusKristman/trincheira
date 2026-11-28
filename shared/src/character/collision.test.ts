import { describe, expect, it } from 'vitest';
import { asciiTerrain } from '../testing/asciiTerrain.ts';
import { SOLID, createTerrain, type Terrain } from '../terrain/terrain.ts';
import { boxCollides, isSupported } from './collision.ts';
import { CHARACTER_HEIGHT, CHARACTER_WIDTH } from './constants.ts';

/** Terreno vazio 40x40 com um único pixel sólido em (px, py). */
function withPixel(px: number, py: number): Terrain {
  const t = createTerrain(40, 40);
  t.cells[py * t.width + px] = SOLID;
  return t;
}

// Pés em (20, 30): a caixa ocupa as colunas 14..25 e as linhas 10..29.
const X = 20;
const Y = 30;

describe('boxCollides', () => {
  it('usa a caixa de 12x20 do design', () => {
    expect(CHARACTER_WIDTH).toBe(12);
    expect(CHARACTER_HEIGHT).toBe(20);
  });

  it('caixa livre num terreno vazio', () => {
    expect(boxCollides(createTerrain(40, 40), X, Y)).toBe(false);
  });

  it('colide com um pixel em cada canto da caixa', () => {
    for (const [px, py] of [
      [14, 10],
      [25, 10],
      [14, 29],
      [25, 29],
    ] as const) {
      expect(boxCollides(withPixel(px, py), X, Y), `(${px}, ${py})`).toBe(true);
    }
  });

  it('não colide com pixels encostados do lado de fora', () => {
    for (const [px, py] of [
      [13, 20], // esquerda
      [26, 20], // direita
      [20, 9], // acima da cabeça
      [20, 30], // abaixo dos pés
    ] as const) {
      expect(boxCollides(withPixel(px, py), X, Y), `(${px}, ${py})`).toBe(false);
    }
  });

  it('usa floor nas coordenadas fracionárias', () => {
    // x = 10,9: colunas floor(4,9) = 4 até 15. y = 30,5: linhas 10..29.
    expect(boxCollides(withPixel(4, 20), 10.9, 30.5)).toBe(true);
    expect(boxCollides(withPixel(3, 20), 10.9, 30.5)).toBe(false);
    expect(boxCollides(withPixel(15, 20), 10.9, 30.5)).toBe(true);
    expect(boxCollides(withPixel(16, 20), 10.9, 30.5)).toBe(false);
    expect(boxCollides(withPixel(10, 29), 10.9, 30.5)).toBe(true);
    expect(boxCollides(withPixel(10, 30), 10.9, 30.5)).toBe(false);
  });

  it('trata como vazio o que fica fora do mapa', () => {
    const t = createTerrain(40, 40);
    t.cells.fill(SOLID);
    // Totalmente fora: à esquerda, à direita, acima e abaixo.
    expect(boxCollides(t, -10, Y)).toBe(false);
    expect(boxCollides(t, 50, Y)).toBe(false);
    expect(boxCollides(t, X, -1)).toBe(false);
    expect(boxCollides(t, X, 61)).toBe(false);
  });

  it('colide com a parte que fica dentro do mapa', () => {
    // Só a coluna 0 é sólida; a caixa com x = 0 ocupa as colunas -6..5.
    const t = asciiTerrain(Array.from({ length: 40 }, () => '#' + '.'.repeat(39)));
    expect(boxCollides(t, 0, Y)).toBe(true);
    expect(boxCollides(t, -5, Y)).toBe(true); // colunas -11..0
    expect(boxCollides(t, -5.5, Y)).toBe(false); // colunas -12..-1
    // Topo do mapa: pés em y = 5, caixa nas linhas -15..4.
    expect(boxCollides(withPixel(20, 4), X, 5)).toBe(true);
    expect(boxCollides(withPixel(20, 0), X, 1)).toBe(true);
    expect(boxCollides(withPixel(20, 0), X, 0)).toBe(false);
  });
});

describe('isSupported', () => {
  const floor = asciiTerrain([...Array.from({ length: 30 }, () => '.'.repeat(40)), '#'.repeat(40)]);

  it('tem apoio com chão logo abaixo dos pés', () => {
    expect(boxCollides(floor, X, 30)).toBe(false);
    expect(isSupported(floor, X, 30)).toBe(true);
  });

  it('não tem apoio com 1 px de folga', () => {
    expect(isSupported(floor, X, 29)).toBe(false);
  });

  it('não tem apoio sem chão', () => {
    expect(isSupported(createTerrain(40, 40), X, Y)).toBe(false);
  });

  it('se apoia em um único pixel sob a borda do corpo', () => {
    expect(isSupported(withPixel(25, 30), X, Y)).toBe(true);
    expect(isSupported(withPixel(26, 30), X, Y)).toBe(false);
  });
});
