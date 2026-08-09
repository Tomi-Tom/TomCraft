/**
 * Phase 7.A — coverage for src/gameplay/systems/redstoneHelpers.ts.
 *
 * These helpers wrap chunk-level redstone metadata and classify block
 * types into wires / components / signal sources. They MUST be pure,
 * deterministic, and clamp signals to the [0, 15] range.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { REDSTONE_MAX_SIGNAL } from '../../gameplay/data/redstoneConstants';
import {
  isRedstoneComponent,
  isRedstoneWire,
  isSignalSource,
  getAdjacentPositions,
  getRedstoneNeighbors,
  readWorldBlock,
  writeWorldBlock,
  getWorldSignal,
  setWorldSignal,
} from '../../gameplay/systems/redstoneHelpers';

function makeWorld(): ChunkManager {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));
  return cm;
}

describe('redstoneHelpers — block classification', () => {
  it('isRedstoneWire only matches redstone dust', () => {
    expect(isRedstoneWire(BlockType.REDSTONE_DUST)).toBe(true);
    expect(isRedstoneWire(BlockType.REDSTONE_TORCH)).toBe(false);
    expect(isRedstoneWire(BlockType.LEVER)).toBe(false);
    expect(isRedstoneWire(BlockType.STONE)).toBe(false);
    expect(isRedstoneWire(BlockType.AIR)).toBe(false);
  });

  it('isRedstoneComponent recognises wires, sources, and consumers', () => {
    const componentBlocks = [
      BlockType.REDSTONE_DUST,
      BlockType.REDSTONE_TORCH,
      BlockType.REDSTONE_TORCH_OFF,
      BlockType.LEVER,
      BlockType.BUTTON_STONE,
      BlockType.PRESSURE_PLATE_WOOD,
      BlockType.REPEATER,
      BlockType.REPEATER_ON,
      BlockType.COMPARATOR,
      BlockType.COMPARATOR_ON,
      BlockType.REDSTONE_LAMP,
      BlockType.REDSTONE_LAMP_ON,
      BlockType.PISTON,
      BlockType.STICKY_PISTON,
      BlockType.DISPENSER,
      BlockType.DROPPER,
      BlockType.POWERED_RAIL,
      BlockType.POWERED_RAIL_ON,
      BlockType.TNT,
    ];
    for (const b of componentBlocks) {
      expect(isRedstoneComponent(b)).toBe(true);
    }
    expect(isRedstoneComponent(BlockType.STONE)).toBe(false);
    expect(isRedstoneComponent(BlockType.AIR)).toBe(false);
    expect(isRedstoneComponent(BlockType.WOOD_OAK)).toBe(false);
  });

  it('isSignalSource flags only active emitters (not lamps / dust / off-states)', () => {
    expect(isSignalSource(BlockType.LEVER)).toBe(true);
    expect(isSignalSource(BlockType.BUTTON_STONE)).toBe(true);
    expect(isSignalSource(BlockType.BUTTON_WOOD)).toBe(true);
    expect(isSignalSource(BlockType.PRESSURE_PLATE_STONE)).toBe(true);
    expect(isSignalSource(BlockType.PRESSURE_PLATE_WOOD)).toBe(true);
    expect(isSignalSource(BlockType.REDSTONE_TORCH)).toBe(true);
    expect(isSignalSource(BlockType.REPEATER_ON)).toBe(true);
    expect(isSignalSource(BlockType.COMPARATOR_ON)).toBe(true);

    // Not sources
    expect(isSignalSource(BlockType.REDSTONE_TORCH_OFF)).toBe(false);
    expect(isSignalSource(BlockType.REPEATER)).toBe(false);
    expect(isSignalSource(BlockType.COMPARATOR)).toBe(false);
    expect(isSignalSource(BlockType.REDSTONE_DUST)).toBe(false);
    expect(isSignalSource(BlockType.REDSTONE_LAMP)).toBe(false);
    expect(isSignalSource(BlockType.REDSTONE_LAMP_ON)).toBe(false);
    expect(isSignalSource(BlockType.AIR)).toBe(false);
    expect(isSignalSource(BlockType.STONE)).toBe(false);
  });

  it('classification helpers are deterministic across repeated calls', () => {
    for (let i = 0; i < 5; i++) {
      expect(isRedstoneWire(BlockType.REDSTONE_DUST)).toBe(true);
      expect(isRedstoneComponent(BlockType.LEVER)).toBe(true);
      expect(isSignalSource(BlockType.LEVER)).toBe(true);
    }
  });
});

describe('redstoneHelpers — adjacency', () => {
  it('returns the six axis-aligned neighbours, no duplicates, no self', () => {
    const adj = getAdjacentPositions(10, 20, 30);
    expect(adj).toHaveLength(6);

    const expected = new Set([
      '11,20,30',
      '9,20,30',
      '10,21,30',
      '10,19,30',
      '10,20,31',
      '10,20,29',
    ]);
    const got = new Set(adj.map((p) => `${p.x},${p.y},${p.z}`));
    expect(got).toEqual(expected);
    expect(got.has('10,20,30')).toBe(false);
  });

  it('getRedstoneNeighbors filters out non-component / non-air blocks and y-out-of-bounds', () => {
    const cm = makeWorld();
    // Surround (5, 1, 5) with a mix: one wire, one stone, one air, plus y=-1 / y=top.
    writeWorldBlock(6, 1, 5, BlockType.REDSTONE_DUST, cm);
    writeWorldBlock(4, 1, 5, BlockType.STONE, cm);
    writeWorldBlock(5, 1, 6, BlockType.AIR, cm);
    writeWorldBlock(5, 1, 4, BlockType.LEVER, cm);
    // Use y=1 so y-1=0 is still valid; we test bounds with a separate call.

    const neighbors = getRedstoneNeighbors(5, 1, 5, cm);
    const keys = neighbors.map((p) => `${p.x},${p.y},${p.z}`);
    expect(keys).toContain('6,1,5'); // dust
    expect(keys).toContain('5,1,4'); // lever
    expect(keys).toContain('5,1,6'); // air
    expect(keys).not.toContain('4,1,5'); // stone is filtered

    // Bounds: when probing near y=0, the y=-1 neighbour must be dropped.
    const bottomNeighbors = getRedstoneNeighbors(5, 0, 5, cm);
    expect(bottomNeighbors.every((p) => p.y >= 0)).toBe(true);

    // Top edge: y=CHUNK_HEIGHT must be dropped.
    const topNeighbors = getRedstoneNeighbors(5, CHUNK_HEIGHT - 1, 5, cm);
    expect(topNeighbors.every((p) => p.y < CHUNK_HEIGHT)).toBe(true);
  });
});

describe('redstoneHelpers — world block read/write', () => {
  let cm: ChunkManager;
  beforeEach(() => {
    cm = makeWorld();
  });

  it('readWorldBlock returns AIR for missing chunks and out-of-y reads', () => {
    expect(readWorldBlock(0, 10, 0, cm)).toBe(BlockType.AIR);
    // Outside loaded chunk (chunk 1,0 not loaded)
    expect(readWorldBlock(20, 10, 0, cm)).toBe(BlockType.AIR);
    // Below world
    expect(readWorldBlock(0, -1, 0, cm)).toBe(BlockType.AIR);
    // Above world
    expect(readWorldBlock(0, CHUNK_HEIGHT, 0, cm)).toBe(BlockType.AIR);
  });

  it('writeWorldBlock then readWorldBlock round-trips', () => {
    writeWorldBlock(7, 12, 3, BlockType.REDSTONE_TORCH, cm);
    expect(readWorldBlock(7, 12, 3, cm)).toBe(BlockType.REDSTONE_TORCH);
  });

  it('writeWorldBlock on an unloaded chunk is a no-op (does not throw)', () => {
    expect(() => writeWorldBlock(200, 10, 200, BlockType.STONE, cm)).not.toThrow();
    expect(readWorldBlock(200, 10, 200, cm)).toBe(BlockType.AIR);
  });
});

describe('redstoneHelpers — signal storage invariants', () => {
  let cm: ChunkManager;
  beforeEach(() => {
    cm = makeWorld();
  });

  it('default signal is 0', () => {
    expect(getWorldSignal(3, 10, 3, cm)).toBe(0);
  });

  it('round-trips every legal value 0..15', () => {
    for (let s = 0; s <= REDSTONE_MAX_SIGNAL; s++) {
      setWorldSignal(2, 10, 2, s, cm);
      const got = getWorldSignal(2, 10, 2, cm);
      expect(got).toBe(s);
      // Invariant: stored signal is always in [0, 15].
      expect(got).toBeGreaterThanOrEqual(0);
      expect(got).toBeLessThanOrEqual(REDSTONE_MAX_SIGNAL);
    }
  });

  it('out-of-range signals are truncated to the 4-bit window', () => {
    setWorldSignal(0, 5, 0, 999, cm);
    const got = getWorldSignal(0, 5, 0, cm);
    expect(got).toBe(999 & 0xf);
    expect(got).toBeLessThanOrEqual(REDSTONE_MAX_SIGNAL);
  });

  it('getWorldSignal returns 0 for unloaded chunks and out-of-y bounds', () => {
    expect(getWorldSignal(200, 10, 200, cm)).toBe(0);
    expect(getWorldSignal(0, -1, 0, cm)).toBe(0);
    expect(getWorldSignal(0, CHUNK_HEIGHT, 0, cm)).toBe(0);
  });

  it('setWorldSignal on unloaded chunk / out-of-y is a no-op', () => {
    expect(() => setWorldSignal(200, 10, 200, 7, cm)).not.toThrow();
    expect(() => setWorldSignal(0, -1, 0, 7, cm)).not.toThrow();
    expect(() => setWorldSignal(0, CHUNK_HEIGHT, 0, 7, cm)).not.toThrow();
    expect(getWorldSignal(200, 10, 200, cm)).toBe(0);
  });
});
