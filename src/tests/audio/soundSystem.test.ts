/** @vitest-environment jsdom */
/**
 * Phase 7.A.2 — coverage for the soundSystem event-bus wiring.
 *
 * Mocks the audio engine so we can assert which event triggers which
 * sound family without running real Web Audio. Mocks loadBuffer to
 * return null (cheap fallback path) and asserts on procedural fallbacks
 * + playSound call counts. Module-level state is reset per test via
 * vi.resetModules + dynamic import.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';

const playSoundMock = vi.fn();
const playProceduralBufferMock = vi.fn();
const loadBufferMock = vi.fn(() => Promise.resolve(null));

vi.mock('../../audio/audioEngine', () => ({
  getCtx: () => ({}),
  loadBuffer: loadBufferMock,
  playSound: playSoundMock,
  playProceduralBuffer: playProceduralBufferMock,
  generateNoise: () => ({}),
  generateTone: () => ({}),
  setMasterVolume: vi.fn(),
  setSfxVolume: vi.fn(),
  pauseAudio: vi.fn(),
  resumeAudio: vi.fn(),
  disposeAllSources: vi.fn(),
  BASE: '/assets/sounds/original',
  range: (from: number, to: number) => {
    const r: number[] = [];
    for (let i = from; i <= to; i++) r.push(i);
    return r;
  },
}));

// Bypass biome ambience and footsteps — they need real chunks/transforms.
vi.mock('../../audio/biomeAmbience', () => ({
  updateBiomeAmbience: vi.fn(),
}));
vi.mock('../../audio/ambientMusic', () => ({
  updateAmbientMusic: vi.fn(),
}));
vi.mock('../../audio/mobIdleSounds', () => ({
  updateMobIdles: vi.fn(),
}));

beforeEach(() => {
  vi.resetModules();
  playSoundMock.mockClear();
  playProceduralBufferMock.mockClear();
  loadBufferMock.mockClear();
});

const fakeChunks = {} as unknown as ChunkManager;

describe('initSoundSystem', () => {
  it('is idempotent — second init does not re-wire event listeners', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    initSoundSystem(bus, fakeChunks); // second call should no-op
    bus.emit('PlayerJump', undefined);
    // Only one handler firing
    expect(playSoundMock).toHaveBeenCalledTimes(1);
  });
});

describe('soundSystem event wiring', () => {
  it('PlayerJump triggers a cloth-step sound', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit('PlayerJump', undefined);
    expect(playSoundMock).toHaveBeenCalled();
    const callArgs = playSoundMock.mock.calls[0];
    expect(callArgs[3]).toBe('jump'); // channel
  });

  it('PlayerSwing plays a sweep sound on the swing channel', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit('PlayerSwing', undefined);
    expect(playSoundMock).toHaveBeenCalled();
    expect(playSoundMock.mock.calls[0][3]).toBe('swing');
  });

  it('Explosion plays at full volume', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit('Explosion', undefined);
    expect(playSoundMock).toHaveBeenCalled();
    expect(playSoundMock.mock.calls[0][1]).toBe(1.0);
  });

  it('PlayerLand uses fallbig for big falls', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit<{ fallDist: number }>('PlayerLand', { fallDist: 5 });
    expect(playSoundMock).toHaveBeenCalled();
    expect(playSoundMock.mock.calls[0][0][0]).toContain('fallbig');
  });

  it('PlayerLand uses fallsmall for small falls', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit<{ fallDist: number }>('PlayerLand', { fallDist: 1 });
    expect(playSoundMock).toHaveBeenCalled();
    expect(playSoundMock.mock.calls[0][0][0]).toContain('fallsmall');
  });

  it('PlayerLand from a tiny height stays silent', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit<{ fallDist: number }>('PlayerLand', { fallDist: 0.2 });
    expect(playSoundMock).not.toHaveBeenCalled();
  });

  it('OpenCraftingTable plays a procedural triangle UI tone', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit('OpenCraftingTable', undefined);
    expect(playProceduralBufferMock).toHaveBeenCalled();
    expect(playProceduralBufferMock.mock.calls[0][3]).toBe('uiOpen');
  });

  it('OpenChest plays the chestopen sample', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit('OpenChest', undefined);
    expect(playSoundMock).toHaveBeenCalled();
    expect(playSoundMock.mock.calls[0][0][0]).toContain('chestopen');
  });

  it('ItemPickedUp plays a pop on the pickup channel', async () => {
    const { initSoundSystem } = await import('../../audio/soundSystem');
    const bus = new EventBus();
    initSoundSystem(bus, fakeChunks);
    bus.emit('ItemPickedUp', undefined);
    expect(playSoundMock).toHaveBeenCalled();
    expect(playSoundMock.mock.calls[0][3]).toBe('pickup');
  });
});

describe('updateSoundSystem', () => {
  it('is a no-op before initialization', async () => {
    const { updateSoundSystem } = await import('../../audio/soundSystem');
    expect(() => updateSoundSystem(0.016)).not.toThrow();
  });
});
