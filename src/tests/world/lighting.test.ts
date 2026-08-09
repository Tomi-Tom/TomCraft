/**
 * @file lighting.test.ts
 * @description Tests BFS block-light and sunlight propagation, occlusion, removal and determinism
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { propagateLight } from '../../world/lighting/lightMap';
import { CHUNK_HEIGHT } from '../../core/utils/constants';

describe('BFS Light Propagation', () => {
  let chunk: Chunk;

  /** Create an enclosed room (floor at y=0, ceiling at y=5) so sunlight is blocked */
  function buildRoom(): void {
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        chunk.setBlock(x, 0, z, BlockType.STONE);
        chunk.setBlock(x, 5, z, BlockType.STONE);
      }
    }
  }

  beforeEach(() => {
    chunk = new Chunk(0, 0);
  });

  it('torch emits light level 14 at placement', () => {
    buildRoom();
    chunk.setBlock(8, 1, 8, BlockType.TORCH);
    propagateLight(chunk);
    expect(chunk.getBlockLight(8, 1, 8)).toBe(14);
  });

  it('light decrements by 1 per block', () => {
    buildRoom();
    chunk.setBlock(8, 1, 8, BlockType.TORCH);
    propagateLight(chunk);
    expect(chunk.getBlockLight(8, 1, 8)).toBe(14);
    expect(chunk.getBlockLight(9, 1, 8)).toBe(13);
    expect(chunk.getBlockLight(10, 1, 8)).toBe(12);
    expect(chunk.getBlockLight(11, 1, 8)).toBe(11);
  });

  it('light does not pass through solid blocks', () => {
    buildRoom();
    chunk.setBlock(8, 1, 8, BlockType.TORCH);
    // Build a wall between torch and test position
    for (let y = 1; y <= 4; y++) {
      chunk.setBlock(9, y, 8, BlockType.STONE);
    }
    propagateLight(chunk);
    // Light at (10,1,8) must go around the wall — should be less than direct 12
    const directLight = chunk.getBlockLight(10, 1, 8);
    expect(directLight).toBeLessThan(12);
  });

  it('light passes through transparent blocks', () => {
    buildRoom();
    chunk.setBlock(8, 1, 8, BlockType.TORCH);
    chunk.setBlock(9, 1, 8, BlockType.GLASS);
    propagateLight(chunk);
    // Glass is transparent → light passes through normally
    expect(chunk.getBlockLight(10, 1, 8)).toBe(12);
  });

  it('removing torch clears light in affected area', () => {
    buildRoom();
    chunk.setBlock(8, 1, 8, BlockType.TORCH);
    propagateLight(chunk);
    expect(chunk.getBlockLight(8, 1, 8)).toBe(14);
    // Adjacent block should have light from torch
    expect(chunk.getBlockLight(9, 1, 8)).toBe(13);

    // Remove torch and re-propagate
    chunk.setBlock(8, 1, 8, BlockType.AIR);
    propagateLight(chunk);
    // No light sources in room → all dark
    expect(chunk.getBlockLight(8, 1, 8)).toBe(0);
    expect(chunk.getBlockLight(9, 1, 8)).toBe(0);
  });

  it('multiple light sources combine (max wins)', () => {
    buildRoom();
    chunk.setBlock(4, 1, 8, BlockType.TORCH);
    chunk.setBlock(12, 1, 8, BlockType.TORCH);
    propagateLight(chunk);
    // At midpoint (8,1,8), distance 4 from each → 14-4=10
    expect(chunk.getBlockLight(8, 1, 8)).toBe(10);
    // Near a torch
    expect(chunk.getBlockLight(4, 1, 8)).toBe(14);
  });

  it('sunlight fills from top of chunk down', () => {
    // No room — open sky with stone floor
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        chunk.setBlock(x, 0, z, BlockType.STONE);
      }
    }
    propagateLight(chunk);
    expect(chunk.getBlockLight(8, CHUNK_HEIGHT - 1, 8)).toBe(15);
    expect(chunk.getBlockLight(8, 10, 8)).toBe(15);
    expect(chunk.getBlockLight(8, 1, 8)).toBe(15);
    // Stone floor blocks sunlight
    expect(chunk.getBlockLight(8, 0, 8)).toBe(0);
  });

  it('sunlight blocked by solid roof', () => {
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        chunk.setBlock(x, 10, z, BlockType.STONE);
      }
    }
    propagateLight(chunk);
    expect(chunk.getBlockLight(8, 11, 8)).toBe(15);
    expect(chunk.getBlockLight(8, 9, 8)).toBeLessThan(15);
  });

  it('light map is deterministic', () => {
    buildRoom();
    chunk.setBlock(8, 1, 8, BlockType.TORCH);
    chunk.setBlock(4, 3, 4, BlockType.LANTERN);
    propagateLight(chunk);
    const result1 = new Uint8Array(chunk.blockLight);

    propagateLight(chunk);
    const result2 = new Uint8Array(chunk.blockLight);

    expect(result1).toEqual(result2);
  });

  it('lantern emits light level 15', () => {
    buildRoom();
    chunk.setBlock(8, 1, 8, BlockType.LANTERN);
    propagateLight(chunk);
    expect(chunk.getBlockLight(8, 1, 8)).toBe(15);
  });
});
