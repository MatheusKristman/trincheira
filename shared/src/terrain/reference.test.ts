import { describe, expect, it } from 'vitest';
import { carveCircle } from './carve.ts';
import { generateTerrain } from './generate.ts';
import { REFERENCE_EXPLOSIONS, REFERENCE_SEED, runReferenceScenario } from './reference.ts';
import { terrainHash } from './terrain.ts';

// ATENÇÃO: estes hashes são o contrato de determinismo do terreno (R5.3). Se um deles mudar,
// a geração ou a destruição mudaram de comportamento: mapas por seed, replays e a sincronização
// entre cliente e servidor deixam de bater com versões anteriores. Só atualize junto com uma
// decisão registrada na spec. A tecla V da cena de teste mostra o hash do cenário no navegador,
// para comparar com REFERENCE_SCENARIO_HASH (R5.1).
export const REFERENCE_SEED_HASH = '9939e173';
export const REFERENCE_SCENARIO_HASH = '6ec8dcde';

describe('hashes de referência do terreno (R5.1, R5.3)', () => {
  it('mapa gerado pela seed de referência', () => {
    expect(terrainHash(generateTerrain({ seed: REFERENCE_SEED }))).toBe(REFERENCE_SEED_HASH);
  });

  it('cenário completo: seed de referência + explosões', () => {
    expect(terrainHash(runReferenceScenario())).toBe(REFERENCE_SCENARIO_HASH);
  });

  it.each([
    [1, '18a0c0bf'],
    [987654321, '1c609979'],
  ])('mapa gerado pela seed %i', (seed, hash) => {
    expect(terrainHash(generateTerrain({ seed }))).toBe(hash);
  });

  it('aplicar a mesma sequência de explosões duas vezes dá o mesmo terreno (R5.1)', () => {
    expect(runReferenceScenario().cells).toEqual(runReferenceScenario().cells);
  });

  it('o cenário exercita a destruição: 13 das 20 explosões alteram o terreno', () => {
    const terrain = generateTerrain({ seed: REFERENCE_SEED });
    const changed = REFERENCE_EXPLOSIONS.filter(
      ({ x, y, radius }) => carveCircle(terrain, x, y, radius) !== null,
    );
    expect(REFERENCE_EXPLOSIONS).toHaveLength(20);
    expect(changed).toHaveLength(13);
  });
});
