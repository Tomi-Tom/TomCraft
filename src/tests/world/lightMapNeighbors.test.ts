/**
 * Phase 7.A — coverage for cross-chunk bleed in lightMap.ts.
 *
 * The existing lighting.test.ts covers single-chunk propagation.
 * bleedFromNeighbors is the second half of the algorithm — it pushes
 * one-step-attenuated light from a neighbour's edge column into the
 * current chunk. This is the path that breaks every "torch placed at
 * a chunk seam" rendering bug, so it deserves dedicated coverage.
 *
 * Strategy: build two adjacent chunks, place a torch at the edge of
 * the donor chunk, propagate it, then propagate the receiver with the
 * donor as a neighbour. Light must bleed across.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { propagateLight } from '../../world/lighting/lightMap';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../../core/utils/constants';

const W = CHUNK_WIDTH - 1;
const D = CHUNK_DEPTH - 1;

function buildRoom(c: Chunk): void {
  for (let x = 0; x < CHUNK_WIDTH; x++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      c.setBlock(x, 0, z, BlockType.STONE);
      c.setBlock(x, 5, z, BlockType.STONE);
    }
  }
}

describe('cross-chunk light bleed (px / nx / pz / nz)', () => {
  let here: Chunk;
  let neighbor: Chunk;

  beforeEach(() => {
    here = new Chunk(0, 0);
    neighbor = new Chunk(0, 0);
    buildRoom(here);
    buildRoom(neighbor);
  });

  it('bleeds from the +x neighbour: light reaches x = W of "here"', () => {
    // Torch on neighbor's western edge (x=0) — the column that abuts here's east edge (x=W).
    neighbor.setBlock(0, 1, 8, BlockType.TORCH);
    propagateLight(neighbor);
    expect(neighbor.getBlockLight(0, 1, 8)).toBe(14);

    propagateLight(here, { px: neighbor });
    // here(W, 1, 8) should receive bled light. Strict invariant: > 0.
    expect(here.getBlockLight(W, 1, 8)).toBeGreaterThan(0);
    // Specifically, at the seam it should be neighbour - 1 = 13.
    expect(here.getBlockLight(W, 1, 8)).toBeGreaterThanOrEqual(12);
  });

  it('bleeds from the -x neighbour: light reaches x = 0 of "here"', () => {
    neighbor.setBlock(W, 1, 8, BlockType.TORCH);
    propagateLight(neighbor);
    propagateLight(here, { nx: neighbor });
    expect(here.getBlockLight(0, 1, 8)).toBeGreaterThanOrEqual(12);
  });

  it('bleeds from the +z neighbour: light reaches z = D of "here"', () => {
    neighbor.setBlock(8, 1, 0, BlockType.TORCH);
    propagateLight(neighbor);
    propagateLight(here, { pz: neighbor });
    expect(here.getBlockLight(8, 1, D)).toBeGreaterThanOrEqual(12);
  });

  it('bleeds from the -z neighbour: light reaches z = 0 of "here"', () => {
    neighbor.setBlock(8, 1, D, BlockType.TORCH);
    propagateLight(neighbor);
    propagateLight(here, { nz: neighbor });
    expect(here.getBlockLight(8, 1, 0)).toBeGreaterThanOrEqual(12);
  });

  it('omitted neighbours bleed nothing — no cross-talk', () => {
    neighbor.setBlock(0, 1, 8, BlockType.TORCH);
    propagateLight(neighbor);
    propagateLight(here); // no neighbours passed
    expect(here.getBlockLight(W, 1, 8)).toBe(0);
  });

  it('passing a neighbour with no light produces no bleed', () => {
    propagateLight(neighbor); // neighbour has no torch
    propagateLight(here, { px: neighbor });
    // here is fully enclosed → still 0 everywhere except sunlight columns
    expect(here.getBlockLight(W, 1, 8)).toBe(0);
  });

  it('blocker on the receiver edge stops the bleed at that cell', () => {
    neighbor.setBlock(0, 1, 8, BlockType.TORCH);
    propagateLight(neighbor);
    here.setBlock(W, 1, 8, BlockType.STONE); // wall on receiving cell
    propagateLight(here, { px: neighbor });
    expect(here.getBlockLight(W, 1, 8)).toBe(0);
  });
});

describe('bleed propagates inward via BFS, not just at the seam', () => {
  it('+x neighbour torch lights cells one and two steps inside "here"', () => {
    const here = new Chunk(0, 0);
    const neighbor = new Chunk(0, 0);
    buildRoom(here);
    buildRoom(neighbor);
    neighbor.setBlock(0, 1, 8, BlockType.TORCH);
    propagateLight(neighbor);
    propagateLight(here, { px: neighbor });

    const seam = here.getBlockLight(W, 1, 8);
    const oneIn = here.getBlockLight(W - 1, 1, 8);
    const twoIn = here.getBlockLight(W - 2, 1, 8);
    expect(seam).toBeGreaterThan(oneIn);
    expect(oneIn).toBeGreaterThan(twoIn);
    expect(twoIn).toBeGreaterThan(0);
  });
});
