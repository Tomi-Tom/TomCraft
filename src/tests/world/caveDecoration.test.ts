/**
 * Phase 7.A — coverage for the cave decoration passes in
 * src/world/generation/caveGenerator.ts.
 *
 * caves.test.ts already covers isCave + ravineRange. Untested before
 * this:
 *   - decorateCaves (water pools, stalactites, stalagmites)
 *   - dressCaveFloors (gravel/dirt over stone floors)
 *
 * We build small Chunks by hand with controlled stone/air patterns
 * so the passes have something to bite into.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { decorateCaves, dressCaveFloors } from '../../world/generation/caveGenerator';
import { NoiseGenerator } from '../../core/math/noise';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';

const noise = new NoiseGenerator(42);

let chunk: Chunk;
beforeEach(() => {
  chunk = new Chunk(0, 0);
});

/** Fill the whole chunk with STONE. */
function fillStone(): void {
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) chunk.setBlock(x, y, z, BlockType.STONE);
}

/** Carve a 1-block-tall horizontal cave at the given Y. */
function carveLayer(y: number): void {
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) chunk.setBlock(x, y, z, BlockType.AIR);
}

function countBlocks(t: BlockType): number {
  let n = 0;
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) if (chunk.getBlock(x, y, z) === t) n++;
  return n;
}

describe('decorateCaves — water pools below Y=15', () => {
  it('fills the carved cave floor with water when AIR sits on STONE below Y=15', () => {
    fillStone();
    carveLayer(10); // air layer, with stone above and below
    decorateCaves(chunk, noise);
    expect(countBlocks(BlockType.WATER)).toBeGreaterThan(0);
  });

  it('does NOT add water above Y=15 (the threshold is hard)', () => {
    fillStone();
    carveLayer(20);
    decorateCaves(chunk, noise);
    // any water added must have been below Y=15
    for (let y = 16; y < CHUNK_HEIGHT; y++)
      for (let z = 0; z < CHUNK_DEPTH; z++)
        for (let x = 0; x < CHUNK_WIDTH; x++)
          expect(chunk.getBlock(x, y, z)).not.toBe(BlockType.WATER);
  });

  it('does not fill cells whose Y is at or above WATER_Y=15', () => {
    fillStone();
    // air layer ABOVE the threshold — must remain dry
    carveLayer(16);
    decorateCaves(chunk, noise);
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++)
        expect(chunk.getBlock(x, 16, z)).not.toBe(BlockType.WATER);
  });
});

describe('decorateCaves — stalactites + stalagmites', () => {
  it('runs without throwing on an empty chunk', () => {
    expect(() => decorateCaves(chunk, noise)).not.toThrow();
  });

  it('does not modify a fully-stone chunk (no AIR pockets to decorate)', () => {
    fillStone();
    const before = countBlocks(BlockType.STONE);
    decorateCaves(chunk, noise);
    expect(countBlocks(BlockType.STONE)).toBe(before);
  });
});

describe('dressCaveFloors — replaces some stone floors with gravel/dirt', () => {
  it('does not throw on an all-stone chunk', () => {
    fillStone();
    expect(() => dressCaveFloors(chunk, noise)).not.toThrow();
  });

  it('replaces some stone floor cells under AIR with gravel or dirt', () => {
    fillStone();
    // Big air layer at Y=10 → gives 16×16 = 256 candidate floors at Y=9.
    carveLayer(10);
    dressCaveFloors(chunk, noise);
    const gravel = countBlocks(BlockType.GRAVEL);
    const dirt = countBlocks(BlockType.DIRT);
    // Noise(seed=42) over a 16×16 surface should hit > 0.4 or < -0.35
    // somewhere — strict check via either non-zero count.
    expect(gravel + dirt).toBeGreaterThan(0);
  });

  it('only modifies cells whose AIR sits directly on STONE (no other replacements)', () => {
    fillStone();
    carveLayer(10);
    // Replace one floor cell with DIRT manually — dress must skip it
    chunk.setBlock(5, 9, 5, BlockType.DIRT);
    dressCaveFloors(chunk, noise);
    // The DIRT at (5,9,5) stays DIRT regardless of noise
    expect(chunk.getBlock(5, 9, 5)).toBe(BlockType.DIRT);
  });

  it('is deterministic — same chunk + same noise = same result', () => {
    fillStone();
    carveLayer(10);
    dressCaveFloors(chunk, noise);
    const snapshot1 = countBlocks(BlockType.GRAVEL) + countBlocks(BlockType.DIRT);

    chunk = new Chunk(0, 0);
    fillStone();
    carveLayer(10);
    dressCaveFloors(chunk, noise);
    const snapshot2 = countBlocks(BlockType.GRAVEL) + countBlocks(BlockType.DIRT);
    expect(snapshot1).toBe(snapshot2);
  });
});
