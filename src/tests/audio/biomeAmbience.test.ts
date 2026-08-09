/**
 * Phase 7.A — coverage for src/audio/biomeAmbience.ts.
 *
 * The module owns module-level state (timer, currentBiome,
 * nextPlayTime). Tests use vi.resetModules + dynamic import so each
 * test sees a fresh state. Audio engine is fully mocked — we count
 * playProceduralBuffer calls instead of running real Web Audio.
 *
 * What we pin:
 *   - changing biome resets the timer (does not carry over)
 *   - calls accumulate dt and trigger after nextPlayTime ≥ minInterval
 *   - day vs night profile selection (PLAINS swaps to crickets/owls)
 *   - unknown biomes are silent
 *   - multiple plays happen over a long simulated dt budget
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const playProceduralBufferMock = vi.fn();

vi.mock('../../audio/audioEngine', () => ({
  getCtx: () => ({}),
  generateNoise: () => ({}),
  generateTone: () => ({}),
  playProceduralBuffer: playProceduralBufferMock,
}));

beforeEach(() => {
  vi.resetModules();
  playProceduralBufferMock.mockReset();
});

async function load() {
  return await import('../../audio/biomeAmbience');
}

describe('updateBiomeAmbience — cooldown + biome switching', () => {
  it('does not play immediately on first call (waits for the initial 2-5s)', async () => {
    const { updateBiomeAmbience } = await load();
    updateBiomeAmbience(0.016, 'FOREST', false);
    expect(playProceduralBufferMock).not.toHaveBeenCalled();
  });

  it('eventually plays after enough simulated dt accumulates', async () => {
    const { updateBiomeAmbience } = await load();
    // Pump many seconds. nextPlayTime is at most 5s on first init,
    // then reseeded to forest's [6, 15] range, but a single 30s
    // budget is enough to fire at least once.
    for (let i = 0; i < 60; i++) updateBiomeAmbience(0.5, 'FOREST', false);
    expect(playProceduralBufferMock).toHaveBeenCalled();
  });

  it('switching biome resets the cooldown and forces a fresh wait', async () => {
    const { updateBiomeAmbience } = await load();
    // Burn enough time in FOREST to be on the verge of firing.
    for (let i = 0; i < 60; i++) updateBiomeAmbience(0.5, 'FOREST', false);
    const callsAfterForest = playProceduralBufferMock.mock.calls.length;

    // Switch to DESERT — internal timer must reset; one tiny dt
    // afterwards must NOT trigger a play.
    updateBiomeAmbience(0.016, 'DESERT', false);
    expect(playProceduralBufferMock.mock.calls.length).toBe(callsAfterForest);
  });

  it('unknown biome stays silent regardless of dt', async () => {
    const { updateBiomeAmbience } = await load();
    for (let i = 0; i < 100; i++) updateBiomeAmbience(1, 'NETHER', false);
    expect(playProceduralBufferMock).not.toHaveBeenCalled();
  });
});

describe('day vs night profile selection', () => {
  it('PLAINS at night uses the night profile (crickets / owls trigger)', async () => {
    const { updateBiomeAmbience } = await load();
    for (let i = 0; i < 80; i++) updateBiomeAmbience(0.5, 'PLAINS', true);
    expect(playProceduralBufferMock).toHaveBeenCalled();
    // The night profile has shorter intervals (5-12s), so fire count
    // over a 40s budget should be ≥ 2.
    expect(playProceduralBufferMock.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('JUNGLE has no night override → falls back to day profile', async () => {
    const { updateBiomeAmbience } = await load();
    for (let i = 0; i < 80; i++) updateBiomeAmbience(0.5, 'JUNGLE', true);
    expect(playProceduralBufferMock).toHaveBeenCalled();
  });
});

describe('audio context guard', () => {
  it('returns silently when getCtx throws (audio not yet initialised)', async () => {
    vi.resetModules();
    playProceduralBufferMock.mockReset();
    vi.doMock('../../audio/audioEngine', () => ({
      getCtx: () => {
        throw new Error('not ready');
      },
      generateNoise: () => ({}),
      generateTone: () => ({}),
      playProceduralBuffer: playProceduralBufferMock,
    }));
    const { updateBiomeAmbience } = await import('../../audio/biomeAmbience');
    for (let i = 0; i < 50; i++) updateBiomeAmbience(1, 'FOREST', false);
    expect(playProceduralBufferMock).not.toHaveBeenCalled();
    vi.doUnmock('../../audio/audioEngine');
  });
});
