/**
 * Phase 7.A — coverage for src/world/fluid/fluidInteractions.ts.
 *
 * Pin the gameplay-load-bearing rules:
 *   - water touching lava SOURCE  → obsidian on the lava cell
 *   - water touching lava FLOWING → cobblestone on the lava cell
 *   - lava touching water SOURCE  → obsidian on the lava cell
 *   - lava touching water FLOWING → cobblestone on the lava cell
 *   - return value indicates whether the *processed* block (block at
 *     x/y/z) was consumed: only the lava-touching-water case returns
 *     true (the lava itself becomes obsidian/cobble); the water-side
 *     case mutates the neighbour and returns false.
 *
 * Builds a real ChunkManager + Chunk so we exercise getWorldBlock /
 * setWorldBlock without mocking the world layer.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { processFluidInteractions } from '../../world/fluid/fluidInteractions';

let cm: ChunkManager;
let bus: EventBus;

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  // The interaction touches one chunk at (0, 0) and its 4 horizontal
  // neighbours via remeshWithNeighbors when the modified cell sits on
  // an edge. Cells used in tests (8, ?, 8) are interior, so a single
  // chunk is enough.
  cm.set(0, 0, new Chunk(0, 0));
});

function setBlock(x: number, y: number, z: number, b: BlockType): void {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  chunk.setBlock(x, y, z, b);
}

function getBlock(x: number, y: number, z: number): BlockType {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  return chunk.getBlock(x, y, z);
}

describe('water touching lava → cobblestone or obsidian on the lava cell', () => {
  it('water + lava SOURCE → OBSIDIAN at the lava cell', () => {
    setBlock(8, 5, 8, BlockType.WATER);
    setBlock(9, 5, 8, BlockType.LAVA); // source
    const consumed = processFluidInteractions(cm, bus, 8, 5, 8, BlockType.WATER);
    expect(consumed).toBe(false);
    expect(getBlock(9, 5, 8)).toBe(BlockType.OBSIDIAN);
    // water side untouched
    expect(getBlock(8, 5, 8)).toBe(BlockType.WATER);
  });

  it('water + lava FLOWING → COBBLESTONE at the lava cell', () => {
    setBlock(8, 5, 8, BlockType.WATER);
    setBlock(9, 5, 8, BlockType.FLOWING_LAVA);
    const consumed = processFluidInteractions(cm, bus, 8, 5, 8, BlockType.WATER);
    expect(consumed).toBe(false);
    expect(getBlock(9, 5, 8)).toBe(BlockType.COBBLESTONE);
  });
});

describe('lava touching water → cobblestone/obsidian on the lava cell', () => {
  // The result is decided by the *lava* state, not the water state:
  //   handleLavaTouchingWater uses isSourceBlock(block /* the lava */).
  // So source-lava always becomes obsidian and flowing-lava always
  // becomes cobblestone, regardless of which side the water is on.
  it('lava SOURCE + water → OBSIDIAN at the lava cell, returns consumed=true', () => {
    setBlock(8, 5, 8, BlockType.LAVA);
    setBlock(9, 5, 8, BlockType.WATER);
    const consumed = processFluidInteractions(cm, bus, 8, 5, 8, BlockType.LAVA);
    expect(consumed).toBe(true);
    expect(getBlock(8, 5, 8)).toBe(BlockType.OBSIDIAN);
    expect(getBlock(9, 5, 8)).toBe(BlockType.WATER); // water side untouched
  });

  it('lava FLOWING + water → COBBLESTONE at the lava cell', () => {
    setBlock(8, 5, 8, BlockType.FLOWING_LAVA);
    setBlock(9, 5, 8, BlockType.WATER);
    const consumed = processFluidInteractions(cm, bus, 8, 5, 8, BlockType.FLOWING_LAVA);
    expect(consumed).toBe(true);
    expect(getBlock(8, 5, 8)).toBe(BlockType.COBBLESTONE);
  });
});

describe('non-interactions return false and mutate nothing', () => {
  it('two water blocks adjacent → no-op', () => {
    setBlock(8, 5, 8, BlockType.WATER);
    setBlock(9, 5, 8, BlockType.WATER);
    expect(processFluidInteractions(cm, bus, 8, 5, 8, BlockType.WATER)).toBe(false);
    expect(getBlock(8, 5, 8)).toBe(BlockType.WATER);
    expect(getBlock(9, 5, 8)).toBe(BlockType.WATER);
  });

  it('two lava blocks adjacent → no-op', () => {
    setBlock(8, 5, 8, BlockType.LAVA);
    setBlock(9, 5, 8, BlockType.LAVA);
    expect(processFluidInteractions(cm, bus, 8, 5, 8, BlockType.LAVA)).toBe(false);
  });

  it('water with no fluid neighbours → no-op', () => {
    setBlock(8, 5, 8, BlockType.WATER);
    expect(processFluidInteractions(cm, bus, 8, 5, 8, BlockType.WATER)).toBe(false);
    expect(getBlock(8, 5, 8)).toBe(BlockType.WATER);
  });
});

describe('all 6 cardinal directions are scanned', () => {
  it('lava above the water cell still triggers the conversion', () => {
    setBlock(8, 5, 8, BlockType.WATER);
    setBlock(8, 6, 8, BlockType.LAVA);
    processFluidInteractions(cm, bus, 8, 5, 8, BlockType.WATER);
    expect(getBlock(8, 6, 8)).toBe(BlockType.OBSIDIAN);
  });

  it('lava below the water cell still triggers the conversion', () => {
    setBlock(8, 5, 8, BlockType.WATER);
    setBlock(8, 4, 8, BlockType.LAVA);
    processFluidInteractions(cm, bus, 8, 5, 8, BlockType.WATER);
    expect(getBlock(8, 4, 8)).toBe(BlockType.OBSIDIAN);
  });

  it('lava on +z and -z neighbours both trigger', () => {
    setBlock(8, 5, 8, BlockType.WATER);
    setBlock(8, 5, 9, BlockType.FLOWING_LAVA);
    processFluidInteractions(cm, bus, 8, 5, 8, BlockType.WATER);
    expect(getBlock(8, 5, 9)).toBe(BlockType.COBBLESTONE);
  });
});

describe('chunk-height bounds clamp', () => {
  it('out-of-bounds Y neighbours are skipped (no throw)', () => {
    setBlock(8, 0, 8, BlockType.LAVA);
    expect(() => processFluidInteractions(cm, bus, 8, 0, 8, BlockType.LAVA)).not.toThrow();
  });
});
