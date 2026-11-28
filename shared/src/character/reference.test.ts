import { describe, expect, it } from 'vitest';
import { characterHash, type CharacterState } from './character.ts';
import {
  REFERENCE_CHECKPOINT_EVERY,
  REFERENCE_SCRIPT,
  REFERENCE_TICKS,
  runCharacterReference,
} from './reference.ts';

// ATENÇÃO: estes hashes são o contrato de determinismo do movimento (R9.1, R9.3). Se um deles
// mudar, o movimento mudou de comportamento: replays e a sincronização entre cliente e servidor
// deixam de bater com versões anteriores. Só atualize junto com uma decisão registrada na spec
// (por exemplo, um ajuste de balanceamento anotado no design). A tecla V da cena de teste mostra
// o hash final no navegador, para comparar com CHARACTER_REFERENCE_HASH.
export const CHARACTER_REFERENCE_HASH = '8204f6aa';
export const CHARACTER_CHECKPOINT_HASHES = [
  'a1a3301e',
  'abff9d9e',
  'dd4806d4',
  '7cff12f2',
  'ed4f0cdd',
  '141ca77e',
  '4525858a',
  'd96fa658',
  '8204f6aa',
];

describe('cenário de referência do personagem (R9.1, R9.3)', () => {
  it('estado final', () => {
    expect(characterHash(runCharacterReference().final)).toBe(CHARACTER_REFERENCE_HASH);
  });

  it('checkpoints a cada 100 passos', () => {
    const { checkpoints } = runCharacterReference();
    expect(checkpoints).toHaveLength(REFERENCE_TICKS / REFERENCE_CHECKPOINT_EVERY);
    expect(checkpoints.map(characterHash)).toEqual(CHARACTER_CHECKPOINT_HASHES);
  });

  it('rodar duas vezes dá exatamente o mesmo resultado (R9.1)', () => {
    expect(runCharacterReference()).toEqual(runCharacterReference());
  });

  it('o roteiro está em ordem de passo e dentro do cenário', () => {
    const ticks = REFERENCE_SCRIPT.map((e) => e.tick);
    expect(ticks).toEqual([...ticks].sort((a, b) => a - b));
    expect(Math.max(...ticks)).toBeLessThan(REFERENCE_TICKS);
  });

  it('o roteiro exercita o movimento: não é um cenário trivial', () => {
    const states: CharacterState[] = [];
    runCharacterReference((_, s) => states.push(s));
    expect(states).toHaveLength(REFERENCE_TICKS);
    const explosionTicks = REFERENCE_SCRIPT.filter((e) => e.explode).map((e) => e.tick);

    let walkedRight = false;
    let walkedLeft = false;
    let climbed = false;
    let descended = false;
    let jumps = 0;
    let fallsFromExplosion = 0;
    let damagingLandings = 0;
    let sideHits = 0;
    for (let t = 1; t < states.length; t++) {
      const prev = states[t - 1] as CharacterState;
      const s = states[t] as CharacterState;
      if (prev.grounded && s.grounded) {
        if (s.x > prev.x) walkedRight = true;
        if (s.x < prev.x) walkedLeft = true;
        if (s.x !== prev.x && s.y < prev.y) climbed = true;
        if (s.x !== prev.x && s.y > prev.y) descended = true;
      }
      if (prev.grounded && !s.grounded) {
        if (s.vy < 0) jumps++;
        else if (explosionTicks.includes(t)) fallsFromExplosion++;
      }
      if (!prev.grounded && s.grounded && s.health < prev.health) damagingLandings++;
      if (!prev.grounded && !s.grounded && prev.vx !== 0 && s.vx === 0) sideHits++;
    }
    expect({ walkedRight, walkedLeft, climbed, descended }).toEqual({
      walkedRight: true,
      walkedLeft: true,
      climbed: true,
      descended: true,
    });
    expect(jumps).toBe(3); // para frente, para trás e a tentativa de sair da cratera
    expect(fallsFromExplosion).toBe(1);
    expect(damagingLandings).toBeGreaterThanOrEqual(1);
    expect(sideHits).toBeGreaterThanOrEqual(1);
    expect(states.at(-1)).toMatchObject({ alive: true, health: 85 });
  });
});
