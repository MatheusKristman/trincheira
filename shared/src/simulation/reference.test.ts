import { describe, expect, it } from 'vitest';
import { terrainHash } from '../terrain/terrain.ts';
import {
  SHOT_REFERENCE_CHECKPOINT_EVERY,
  SHOT_REFERENCE_SCRIPT,
  SHOT_REFERENCE_TICKS,
  runShotReference,
} from './reference.ts';
import { simulationHash, type SimulationEvent, type SimulationState } from './simulation.ts';

// ATENÇÃO: estes hashes são o contrato de determinismo do tiro (R10.1, R10.3). Se um deles
// mudar, o tiro, a explosão ou o movimento mudaram de comportamento: replays e a sincronização
// entre cliente e servidor deixam de bater com versões anteriores. Só atualize junto com uma
// decisão registrada na spec (por exemplo, um ajuste de balanceamento anotado no design). A tecla
// V da cena de teste mostra os hashes no navegador, para comparar com estes.
export const SHOT_REFERENCE_HASH = '456498b7';
export const SHOT_REFERENCE_TERRAIN_HASH = '9e386413';
export const SHOT_CHECKPOINT_HASHES = [
  'bb457773',
  '19f3170f',
  'd7fe4d74',
  '5ae15fed',
  'fd0d6f3c',
  '7cba7dee',
  'fe93b4c1',
  'c5b8d2e1',
  '5dcf8d26',
  '456498b7',
];

describe('cenário de referência do tiro (R10.1, R10.3)', () => {
  it('estado final e terreno', () => {
    const { final, terrain } = runShotReference();
    expect(simulationHash(final)).toBe(SHOT_REFERENCE_HASH);
    expect(terrainHash(terrain)).toBe(SHOT_REFERENCE_TERRAIN_HASH);
  });

  it('checkpoints a cada 100 passos', () => {
    const { checkpoints } = runShotReference();
    expect(checkpoints).toHaveLength(SHOT_REFERENCE_TICKS / SHOT_REFERENCE_CHECKPOINT_EVERY);
    expect(checkpoints.map(simulationHash)).toEqual(SHOT_CHECKPOINT_HASHES);
  });

  it('rodar duas vezes dá exatamente o mesmo resultado (R10.1)', () => {
    const a = runShotReference();
    const b = runShotReference();
    expect(a.final).toEqual(b.final);
    expect(a.checkpoints).toEqual(b.checkpoints);
    expect(a.terrain.cells).toEqual(b.terrain.cells);
  });

  it('o roteiro está em ordem de passo e dentro do cenário', () => {
    const ticks = SHOT_REFERENCE_SCRIPT.map((e) => e.tick);
    expect(ticks).toEqual([...ticks].sort((a, b) => a - b));
    expect(Math.max(...ticks)).toBeLessThan(SHOT_REFERENCE_TICKS);
  });

  it('o roteiro exercita o tiro: acerto num alvo, dano próprio e projétil perdido', () => {
    const steps: { state: SimulationState; events: readonly SimulationEvent[] }[] = [];
    runShotReference((state, events) => steps.push({ state, events }));
    const events = steps.flatMap((s) => s.events);
    expect(events.filter((e) => e.type === 'fired')).toHaveLength(3);
    expect(events.filter((e) => e.type === 'explosion')).toHaveLength(2);
    expect(events).toContainEqual({ type: 'projectile-lost', reason: 'out-of-map' });

    const health = (s: SimulationState, i: number): number => s.fighters[i]?.character.health ?? 0;
    const final = steps.at(-1)?.state as SimulationState;
    // Atirador: dano próprio da explosão e depois dano de queda.
    expect(health(final, 0)).toBeLessThan(100);
    // Um alvo foi atingido e arremessado (mudou de posição).
    const first = steps[0]?.state as SimulationState;
    const moved = [1, 2].filter(
      (i) => final.fighters[i]?.character.x !== first.fighters[i]?.character.x,
    );
    expect(moved.length).toBeGreaterThanOrEqual(1);
    expect(moved.every((i) => health(final, i) < 100)).toBe(true);
    // Todos sobrevivem: o cenário não termina antes do fim.
    expect(final.fighters.every((f) => f.character.alive)).toBe(true);
  });
});
