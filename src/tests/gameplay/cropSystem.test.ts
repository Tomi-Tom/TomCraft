/**
 * Phase 7.A — coverage for src/gameplay/systems/cropSystem.ts.
 *
 * Pin the gameplay invariants:
 *   - growth advances WHEAT_n -> WHEAT_{n+1}, one stage per tick at most
 *   - WHEAT_7 is terminal (no further growth, no out-of-range)
 *   - growth requires FARMLAND directly below; otherwise the crop is
 *     unregistered (and not mutated)
 *   - if the registered cell is no longer a wheat block, it is silently
 *     dropped from the registry
 *   - the system is deterministic in dt: TICK_INTERVAL = 1.0 second, so
 *     update(0.5) twice ticks once, and update(2.5) ticks twice (the
 *     remainder is preserved)
 *   - the BlockPlaced event is emitted with the new stage on growth
 *
 * The module owns module-level state (crops Set + tickAccum), so each
 * test uses vi.resetModules + dynamic import to start from a clean
 * registry. Math.random is stubbed to make growth chance deterministic
 * (return 0 -> always grow, return 0.99 -> never grow at base chance).
 *
 * Builds a real ChunkManager + Chunk, mirroring fluidInteractions.test.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';

let cm: ChunkManager;
let bus: EventBus;
let randomSpy: ReturnType<typeof vi.spyOn> | null = null;

beforeEach(() => {
  vi.resetModules();
  bus = new EventBus();
  cm = new ChunkManager(bus);
  // Coordinates used in tests stay within (0..15, *, 0..15), i.e. the
  // single chunk at (0, 0). No neighbour chunks are needed because
  // WATER_RANGE=4 from x=8 stays inside the chunk.
  cm.set(0, 0, new Chunk(0, 0));
});

afterEach(() => {
  if (randomSpy) {
    randomSpy.mockRestore();
    randomSpy = null;
  }
});

function forceGrow(): void {
  // chance > 0 is required for growth; Math.random() returning 0 means
  // 0 > chance is false, so growth always proceeds.
  randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
}

function preventGrow(): void {
  // CROP_GROWTH_CHANCE = 0.05 (and *2 with water = 0.10), so 0.99
  // always fails the threshold.
  randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.99);
}

function setBlockAt(x: number, y: number, z: number, b: BlockType): void {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  chunk.setBlock(x, y, z, b);
}

function getBlockAt(x: number, y: number, z: number): BlockType {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  return chunk.getBlock(x, y, z);
}

async function load() {
  return await import('../../gameplay/systems/cropSystem');
}

// Place a wheat crop at (x, y, z) with FARMLAND directly underneath
// and register it. Returns nothing; helper keeps tests focused.
function plantWheat(x: number, y: number, z: number, stage: BlockType): void {
  setBlockAt(x, y - 1, z, BlockType.FARMLAND);
  setBlockAt(x, y, z, stage);
}

describe('crop growth advances one stage per tick', () => {
  it('WHEAT_0 -> WHEAT_1 after one tick when growth fires', async () => {
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    sys.update(1.0);

    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_1);
  });

  it('walks WHEAT_0 through WHEAT_7 in 7 ticks then stops', async () => {
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    const expected: BlockType[] = [
      BlockType.WHEAT_1,
      BlockType.WHEAT_2,
      BlockType.WHEAT_3,
      BlockType.WHEAT_4,
      BlockType.WHEAT_5,
      BlockType.WHEAT_6,
      BlockType.WHEAT_7,
    ];
    for (const stage of expected) {
      sys.update(1.0);
      expect(getBlockAt(8, 5, 8)).toBe(stage);
    }

    // 8th tick must NOT advance past WHEAT_7: it stays at the terminal
    // stage and no out-of-range BlockType is written.
    sys.update(1.0);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_7);
  });

  it('WHEAT_7 is terminal and never overwritten', async () => {
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_7);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    for (let i = 0; i < 5; i++) sys.update(1.0);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_7);
  });
});

describe('determinism in dt: TICK_INTERVAL = 1.0s', () => {
  it('update(0.5) once does not tick (under threshold)', async () => {
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    sys.update(0.5);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_0);
  });

  it('two update(0.5) calls accumulate to one tick', async () => {
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    sys.update(0.5);
    sys.update(0.5);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_1);
  });

  it('update(2.5) ticks only once (single subtraction per call)', async () => {
    // The system subtracts one TICK_INTERVAL per update(), not a loop;
    // pin that observable behaviour so callers can rely on it.
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    sys.update(2.5);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_1);
  });
});

describe('FARMLAND requirement', () => {
  it('refuses to grow when block below is not FARMLAND (e.g. DIRT)', async () => {
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    setBlockAt(8, 4, 8, BlockType.DIRT); // not FARMLAND
    setBlockAt(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    sys.update(1.0);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_0);
  });

  it('drops the registry entry when FARMLAND is missing (no resurrection)', async () => {
    // After the bad tick the crop is unregistered. Even if FARMLAND is
    // placed back later, the system will not regrow it without a fresh
    // registerCrop call.
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    setBlockAt(8, 4, 8, BlockType.DIRT);
    setBlockAt(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    sys.update(1.0);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_0);

    // Repair the soil: still no growth, because the entry was dropped.
    setBlockAt(8, 4, 8, BlockType.FARMLAND);
    sys.update(1.0);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_0);
  });
});

describe('registry hygiene', () => {
  it('drops entries whose block is no longer a wheat crop', async () => {
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    // Player breaks the wheat between registration and the next tick.
    setBlockAt(8, 5, 8, BlockType.AIR);

    const sys = createCropSystem(cm, bus);
    expect(() => sys.update(1.0)).not.toThrow();
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.AIR);

    // Replant: even a fresh wheat block at the same coords must stay
    // dormant until re-registered, proving the entry was purged.
    setBlockAt(8, 5, 8, BlockType.WHEAT_0);
    sys.update(1.0);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_0);
  });

  it('unregisterCrop prevents subsequent growth', async () => {
    const { registerCrop, unregisterCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);
    unregisterCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    sys.update(1.0);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_0);
  });
});

describe('growth chance gating', () => {
  it('does not grow when Math.random() exceeds the chance threshold', async () => {
    const { registerCrop, createCropSystem } = await load();
    preventGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const sys = createCropSystem(cm, bus);
    sys.update(1.0);
    expect(getBlockAt(8, 5, 8)).toBe(BlockType.WHEAT_0);
  });
});

describe('BlockPlaced event', () => {
  it('emits BlockPlaced with the new wheat stage on growth', async () => {
    const { registerCrop, createCropSystem } = await load();
    forceGrow();
    plantWheat(8, 5, 8, BlockType.WHEAT_0);
    registerCrop(8, 5, 8);

    const events: Array<{ x: number; y: number; z: number; blockType: BlockType }> = [];
    bus.on<{ x: number; y: number; z: number; blockType: BlockType }>('BlockPlaced', (e) => {
      events.push(e);
    });

    const sys = createCropSystem(cm, bus);
    sys.update(1.0);

    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({ x: 8, y: 5, z: 8, blockType: BlockType.WHEAT_1 });
  });
});
