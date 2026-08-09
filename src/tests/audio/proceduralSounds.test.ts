/**
 * Phase 7.A — coverage for src/audio/proceduralSounds.ts.
 *
 * The module caches one AudioBuffer per (material × dig|step) and one
 * each for place/hit. Tests use the audio engine mock to assert:
 *   - first call generates a buffer (generateNoise / generateTone fire)
 *   - second call hits the cache (no new generateNoise call)
 *   - playProceduralBuffer is forwarded with the right channel name
 *   - place/hit buffers are also cached after the first call
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

function fakeBuffer(): AudioBuffer {
  const data = new Float32Array(1024);
  return {
    length: 1024,
    sampleRate: 44100,
    getChannelData: () => data,
  } as unknown as AudioBuffer;
}
const generateNoiseMock = vi.fn(fakeBuffer);
const generateToneMock = vi.fn(fakeBuffer);
const playProceduralBufferMock = vi.fn();

vi.mock('../../audio/audioEngine', () => ({
  getCtx: () => ({
    createBuffer: () => ({
      length: 1024,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(1024),
    }),
    sampleRate: 44100,
  }),
  generateNoise: generateNoiseMock,
  generateTone: generateToneMock,
  playProceduralBuffer: playProceduralBufferMock,
}));

beforeEach(() => {
  vi.resetModules();
  generateNoiseMock.mockClear();
  generateToneMock.mockClear();
  playProceduralBufferMock.mockClear();
});

async function load() {
  return await import('../../audio/proceduralSounds');
}

describe('playProceduralDig — caches one buffer per material', () => {
  it('first call generates a buffer; second call hits the cache', async () => {
    const { playProceduralDig } = await load();
    playProceduralDig('stone');
    expect(generateNoiseMock).toHaveBeenCalledTimes(1);
    playProceduralDig('stone');
    // still one — second call must reuse the cached buffer
    expect(generateNoiseMock).toHaveBeenCalledTimes(1);
    expect(playProceduralBufferMock).toHaveBeenCalledTimes(2);
  });

  it('different materials each get their own cached buffer', async () => {
    const { playProceduralDig } = await load();
    playProceduralDig('stone');
    playProceduralDig('wood');
    playProceduralDig('grass');
    expect(generateNoiseMock).toHaveBeenCalledTimes(3);
  });

  it('forwards to playProceduralBuffer with the "dig" channel', async () => {
    const { playProceduralDig } = await load();
    playProceduralDig('stone');
    expect(playProceduralBufferMock).toHaveBeenCalledWith(expect.anything(), 0.7, 0.1, 'dig');
  });

  it('wood mixes a tone in (generateTone called once)', async () => {
    const { playProceduralDig } = await load();
    playProceduralDig('wood');
    expect(generateToneMock).toHaveBeenCalledTimes(1);
  });

  it('stone has no tone mix (generateTone not called)', async () => {
    const { playProceduralDig } = await load();
    playProceduralDig('stone');
    expect(generateToneMock).not.toHaveBeenCalled();
  });

  it('unknown material falls back to stone params (no throw)', async () => {
    const { playProceduralDig } = await load();
    expect(() =>
      playProceduralDig('mystery' as unknown as Parameters<typeof playProceduralDig>[0]),
    ).not.toThrow();
    expect(playProceduralBufferMock).toHaveBeenCalled();
  });
});

describe('playProceduralStep', () => {
  it('caches per material and uses the "step" channel', async () => {
    const { playProceduralStep } = await load();
    playProceduralStep('grass');
    playProceduralStep('grass');
    expect(generateNoiseMock).toHaveBeenCalledTimes(1);
    expect(playProceduralBufferMock).toHaveBeenCalledWith(expect.anything(), 0.3, 0.12, 'step');
  });

  it('dig and step caches are independent', async () => {
    const { playProceduralDig, playProceduralStep } = await load();
    playProceduralDig('stone');
    playProceduralStep('stone');
    // both fire — separate caches
    expect(generateNoiseMock).toHaveBeenCalledTimes(2);
  });
});

describe('playProceduralPlace / playProceduralHit', () => {
  it('place buffer is generated once then reused', async () => {
    const { playProceduralPlace } = await load();
    playProceduralPlace();
    playProceduralPlace();
    playProceduralPlace();
    expect(generateNoiseMock).toHaveBeenCalledTimes(1);
    expect(playProceduralBufferMock).toHaveBeenCalledWith(expect.anything(), 0.5, 0.08, 'dig');
  });

  it('hit buffer is generated once then reused, channel "hurt"', async () => {
    const { playProceduralHit } = await load();
    playProceduralHit();
    playProceduralHit();
    expect(generateNoiseMock).toHaveBeenCalledTimes(1);
    expect(playProceduralBufferMock).toHaveBeenCalledWith(expect.anything(), 0.6, 0.1, 'hurt');
  });
});
