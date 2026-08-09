/**
 * @file fluid.test.ts
 * @description Tests fluid level storage on chunks, replaceable blocks and fluid update scheduling
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk, FLUID_LEVEL_MAX } from '../../world/chunk/chunk';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { EventBus } from '../../core/events/eventBus';
import { BlockType } from '../../world/block/blockType';
import { getFluidLevel, setFluidLevel, canFluidReplace } from '../../world/fluid/fluidUtils';
import { onBlockChangedForFluids, scheduleFluidUpdate } from '../../world/fluid/fluidSimulation';

function makeSetup() {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  const chunk = new Chunk(0, 0);
  cm.set(0, 0, chunk);
  return { bus, cm, chunk };
}

describe('FLUID_LEVEL_MAX', () => {
  it('is a positive number', () => {
    expect(FLUID_LEVEL_MAX).toBeGreaterThan(0);
  });

  it('equals 8', () => {
    expect(FLUID_LEVEL_MAX).toBe(8);
  });
});

describe('setFluidLevel / getFluidLevel round-trip', () => {
  it('reads back the same level that was written', () => {
    const { cm } = makeSetup();
    setFluidLevel(cm, 5, 10, 3, 5);
    expect(getFluidLevel(cm, 5, 10, 3)).toBe(5);
  });

  it('reads level 0 for an untouched position', () => {
    const { cm } = makeSetup();
    expect(getFluidLevel(cm, 0, 0, 0)).toBe(0);
  });

  it('can store FLUID_LEVEL_MAX', () => {
    const { cm } = makeSetup();
    setFluidLevel(cm, 0, 0, 0, FLUID_LEVEL_MAX);
    expect(getFluidLevel(cm, 0, 0, 0)).toBe(FLUID_LEVEL_MAX);
  });

  it('can store level 1', () => {
    const { cm } = makeSetup();
    setFluidLevel(cm, 1, 2, 3, 1);
    expect(getFluidLevel(cm, 1, 2, 3)).toBe(1);
  });

  it('overwrites a previous level', () => {
    const { cm } = makeSetup();
    setFluidLevel(cm, 4, 4, 4, 7);
    setFluidLevel(cm, 4, 4, 4, 2);
    expect(getFluidLevel(cm, 4, 4, 4)).toBe(2);
  });

  it('stores levels independently for different positions', () => {
    const { cm } = makeSetup();
    setFluidLevel(cm, 0, 0, 0, 3);
    setFluidLevel(cm, 1, 0, 0, 6);
    expect(getFluidLevel(cm, 0, 0, 0)).toBe(3);
    expect(getFluidLevel(cm, 1, 0, 0)).toBe(6);
  });
});

describe('fluid level stored in chunk data', () => {
  it('is reflected directly on the chunk', () => {
    const { cm, chunk } = makeSetup();
    setFluidLevel(cm, 7, 20, 7, 4);
    expect(chunk.getFluidLevel(7, 20, 7)).toBe(4);
  });

  it('marks the chunk dirty after setFluidLevel', () => {
    const { cm, chunk } = makeSetup();
    chunk.clearDirty();
    setFluidLevel(cm, 0, 0, 0, 3);
    expect(chunk.isDirty).toBe(true);
  });

  it('returns 0 when the chunk does not exist', () => {
    const bus = new EventBus();
    const cm = new ChunkManager(bus);
    // chunk at (0,0) never added
    expect(getFluidLevel(cm, 0, 0, 0)).toBe(0);
  });

  it('setFluidLevel is a no-op when the chunk does not exist', () => {
    const bus = new EventBus();
    const cm = new ChunkManager(bus);
    // should not throw
    expect(() => setFluidLevel(cm, 0, 0, 0, 5)).not.toThrow();
  });

  it('returns 0 for out-of-bounds y', () => {
    const { cm } = makeSetup();
    expect(getFluidLevel(cm, 0, -1, 0)).toBe(0);
    expect(getFluidLevel(cm, 0, 9999, 0)).toBe(0);
  });
});

describe('canFluidReplace', () => {
  it('returns true for AIR', () => {
    expect(canFluidReplace(BlockType.AIR)).toBe(true);
  });

  it('returns false for STONE', () => {
    expect(canFluidReplace(BlockType.STONE)).toBe(false);
  });

  it('returns false for DIRT', () => {
    expect(canFluidReplace(BlockType.DIRT)).toBe(false);
  });

  it('returns true for TALL_GRASS', () => {
    expect(canFluidReplace(BlockType.TALL_GRASS)).toBe(true);
  });
});

describe('onBlockChangedForFluids', () => {
  it('does not throw when called on an AIR block', () => {
    const { cm } = makeSetup();
    expect(() => onBlockChangedForFluids(cm, 5, 10, 5)).not.toThrow();
  });

  it('does not throw when called on a WATER source block', () => {
    const { cm, chunk } = makeSetup();
    chunk.setBlock(5, 10, 5, BlockType.WATER);
    expect(() => onBlockChangedForFluids(cm, 5, 10, 5)).not.toThrow();
  });

  it('does not throw when called on a STONE block', () => {
    const { cm, chunk } = makeSetup();
    chunk.setBlock(5, 10, 5, BlockType.STONE);
    expect(() => onBlockChangedForFluids(cm, 5, 10, 5)).not.toThrow();
  });

  it('does not throw when neighbors are out of chunk bounds', () => {
    const { cm } = makeSetup();
    // near edge where neighbor chunk does not exist
    expect(() => onBlockChangedForFluids(cm, 0, 10, 0)).not.toThrow();
  });
});

describe('scheduleFluidUpdate', () => {
  it('does not throw when scheduling an update', () => {
    expect(() => scheduleFluidUpdate(5, 10, 5, 8)).not.toThrow();
  });

  it('does not throw when scheduling the same position twice', () => {
    expect(() => {
      scheduleFluidUpdate(1, 1, 1, 4);
      scheduleFluidUpdate(1, 1, 1, 4);
    }).not.toThrow();
  });
});
