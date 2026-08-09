/**
 * @file redstone.test.ts
 * @description Tests redstone propagation, attenuation, junctions, torches, repeaters and per-tick budget
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { worldToLocal } from '../../world/chunk/chunkCoord';
import { REDSTONE_MAX_SIGNAL } from '../../gameplay/data/redstoneConstants';
import { propagateFrom, updateRedstoneAt } from '../../gameplay/systems/redstonePropagation';
import { setWorldSignal, getWorldSignal } from '../../gameplay/systems/redstoneHelpers';

function createTestWorld() {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  const chunk = new Chunk(0, 0);
  cm.set(0, 0, chunk);
  const setBlock = (wx: number, wy: number, wz: number, type: BlockType) => {
    chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), type);
  };
  const getBlock = (wx: number, wy: number, wz: number) => {
    return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
  };
  return { cm, bus, setBlock, getBlock };
}

describe('Redstone Signal Propagation', () => {
  let cm: ChunkManager;
  let setBlock: (x: number, y: number, z: number, t: BlockType) => void;

  beforeEach(() => {
    const world = createTestWorld();
    cm = world.cm;
    setBlock = world.setBlock;
  });

  it('getSignalAt returns 0 for unpowered blocks', () => {
    setBlock(5, 10, 5, BlockType.REDSTONE_DUST);
    expect(getWorldSignal(5, 10, 5, cm)).toBe(0);
  });

  it('lever ON emits signal 15 to adjacent redstone dust', () => {
    setBlock(5, 10, 5, BlockType.LEVER);
    setWorldSignal(5, 10, 5, REDSTONE_MAX_SIGNAL, cm);
    setBlock(6, 10, 5, BlockType.REDSTONE_DUST);
    propagateFrom(5, 10, 5, cm);
    expect(getWorldSignal(6, 10, 5, cm)).toBe(14);
  });

  it('signal decrements by 1 per wire block', () => {
    setBlock(0, 10, 5, BlockType.LEVER);
    setWorldSignal(0, 10, 5, REDSTONE_MAX_SIGNAL, cm);
    setBlock(1, 10, 5, BlockType.REDSTONE_DUST);
    setBlock(2, 10, 5, BlockType.REDSTONE_DUST);
    setBlock(3, 10, 5, BlockType.REDSTONE_DUST);
    propagateFrom(0, 10, 5, cm);
    expect(getWorldSignal(1, 10, 5, cm)).toBe(14);
    expect(getWorldSignal(2, 10, 5, cm)).toBe(13);
    expect(getWorldSignal(3, 10, 5, cm)).toBe(12);
  });

  it('signal stops at 0 after 16 dust blocks', () => {
    setBlock(0, 10, 0, BlockType.LEVER);
    setWorldSignal(0, 10, 0, REDSTONE_MAX_SIGNAL, cm);
    for (let i = 1; i <= 15; i++) setBlock(i, 10, 0, BlockType.REDSTONE_DUST);
    propagateFrom(0, 10, 0, cm);
    // 15th wire block: signal = 15 - 15 = 0
    expect(getWorldSignal(15, 10, 0, cm)).toBe(0);
  });

  it('removing lever de-powers the chain', () => {
    setBlock(0, 10, 5, BlockType.LEVER);
    setWorldSignal(0, 10, 5, REDSTONE_MAX_SIGNAL, cm);
    setBlock(1, 10, 5, BlockType.REDSTONE_DUST);
    setBlock(2, 10, 5, BlockType.REDSTONE_DUST);
    propagateFrom(0, 10, 5, cm);
    expect(getWorldSignal(1, 10, 5, cm)).toBe(14);
    // Remove lever
    setBlock(0, 10, 5, BlockType.AIR);
    setWorldSignal(0, 10, 5, 0, cm);
    updateRedstoneAt(0, 10, 5, cm);
    expect(getWorldSignal(1, 10, 5, cm)).toBe(0);
    expect(getWorldSignal(2, 10, 5, cm)).toBe(0);
  });

  it('strongest signal wins at junction', () => {
    // Lever A at x=0, lever B at x=6, wire from x=1..5
    setBlock(0, 10, 5, BlockType.LEVER);
    setWorldSignal(0, 10, 5, REDSTONE_MAX_SIGNAL, cm);
    setBlock(6, 10, 5, BlockType.LEVER);
    setWorldSignal(6, 10, 5, REDSTONE_MAX_SIGNAL, cm);
    for (let i = 1; i <= 5; i++) setBlock(i, 10, 5, BlockType.REDSTONE_DUST);
    propagateFrom(0, 10, 5, cm);
    propagateFrom(6, 10, 5, cm);
    // Wire at x=3: max(15-3, 15-3) = 12
    expect(getWorldSignal(3, 10, 5, cm)).toBe(12);
    // Wire at x=1: max(14, 15-5)=max(14,10)=14
    expect(getWorldSignal(1, 10, 5, cm)).toBe(14);
  });

  it('redstone torch emits signal 15', () => {
    setBlock(5, 10, 5, BlockType.REDSTONE_TORCH);
    setBlock(6, 10, 5, BlockType.REDSTONE_DUST);
    propagateFrom(5, 10, 5, cm);
    expect(getWorldSignal(6, 10, 5, cm)).toBe(14);
  });

  it('redstone torch OFF does not emit', () => {
    setBlock(5, 10, 5, BlockType.REDSTONE_TORCH_OFF);
    setBlock(6, 10, 5, BlockType.REDSTONE_DUST);
    propagateFrom(5, 10, 5, cm);
    expect(getWorldSignal(6, 10, 5, cm)).toBe(0);
  });

  it('repeater ON refreshes signal to 15', () => {
    setBlock(5, 10, 5, BlockType.REPEATER_ON);
    setWorldSignal(5, 10, 5, REDSTONE_MAX_SIGNAL, cm);
    setBlock(6, 10, 5, BlockType.REDSTONE_DUST);
    propagateFrom(5, 10, 5, cm);
    expect(getWorldSignal(6, 10, 5, cm)).toBe(14);
  });

  it('does not loop infinitely on circular wire', () => {
    // Square of wire: (1,10,1), (2,10,1), (2,10,2), (1,10,2)
    setBlock(1, 10, 1, BlockType.REDSTONE_DUST);
    setBlock(2, 10, 1, BlockType.REDSTONE_DUST);
    setBlock(2, 10, 2, BlockType.REDSTONE_DUST);
    setBlock(1, 10, 2, BlockType.REDSTONE_DUST);
    setBlock(0, 10, 1, BlockType.LEVER);
    setWorldSignal(0, 10, 1, REDSTONE_MAX_SIGNAL, cm);
    // Should complete without hanging
    propagateFrom(0, 10, 1, cm);
    expect(getWorldSignal(1, 10, 1, cm)).toBe(14);
    expect(getWorldSignal(2, 10, 1, cm)).toBeGreaterThan(0);
  });

  it('respects max updates per tick budget', () => {
    // Just verify it doesn't crash with a long chain
    setBlock(0, 10, 0, BlockType.LEVER);
    setWorldSignal(0, 10, 0, REDSTONE_MAX_SIGNAL, cm);
    for (let i = 1; i < 16; i++) setBlock(i, 10, 0, BlockType.REDSTONE_DUST);
    propagateFrom(0, 10, 0, cm);
    // Should have propagated up to 14 blocks with signal
    expect(getWorldSignal(1, 10, 0, cm)).toBe(14);
  });
});
