/**
 * @file pathfinding.test.ts
 * @description Tests A* pathfinding on flat ground, around walls, step-ups, dead ends and length limits
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { findPath } from '../../gameplay/systems/pathfinding';
import { Chunk } from '../../world/chunk/chunk';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { EventBus } from '../../core/events/eventBus';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../../core/utils/constants';

function makeWorld(): ChunkManager {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  const chunk = new Chunk(0, 0);
  // Fill y=0 with STONE (ground), rest is AIR by default
  for (let x = 0; x < CHUNK_WIDTH; x++)
    for (let z = 0; z < CHUNK_DEPTH; z++) chunk.setBlock(x, 0, z, BlockType.STONE);
  cm.set(0, 0, chunk);
  return cm;
}

describe('A* Pathfinding', () => {
  it('finds direct path on flat ground', () => {
    const cm = makeWorld();
    const path = findPath(1, 1, 1, 5, 1, 1, cm);
    expect(path).not.toBeNull();
    const p = path as NonNullable<typeof path>;
    expect(p.length).toBeGreaterThan(0);
    expect(p[p.length - 1]).toEqual({ x: 5, y: 1, z: 1 });
  });

  it('navigates around a wall', () => {
    const cm = makeWorld();
    const chunk = cm.get(0, 0) as Chunk;
    // Place wall at x=3, z=0-5, y=1-3
    for (let z = 0; z < 6; z++)
      for (let y = 1; y < 4; y++) chunk.setBlock(3, y, z, BlockType.STONE);
    const path = findPath(1, 1, 2, 5, 1, 2, cm);
    expect(path).not.toBeNull();
    const p = path as NonNullable<typeof path>;
    // Path should go around the wall (no node at x=3 within z=0..5)
    expect(p.some((n) => n.x === 3 && n.z >= 0 && n.z <= 5)).toBe(false);
  });

  it('handles one-block step up', () => {
    const cm = makeWorld();
    const chunk = cm.get(0, 0) as Chunk;
    // Raise ground from x=3 onward so there's a step-up
    for (let x = 3; x < 8; x++) chunk.setBlock(x, 1, 1, BlockType.STONE);
    const path = findPath(1, 1, 1, 5, 2, 1, cm);
    expect(path).not.toBeNull();
  });

  it('returns null when no path exists', () => {
    const cm = makeWorld();
    const chunk = cm.get(0, 0) as Chunk;
    // Surround target with walls
    for (let x = 4; x <= 6; x++)
      for (let z = 0; z <= 2; z++)
        for (let y = 1; y < 4; y++) chunk.setBlock(x, y, z, BlockType.STONE);
    const path = findPath(1, 1, 1, 5, 1, 1, cm);
    expect(path).toBeNull();
  });

  it('respects max path length', () => {
    const cm = makeWorld();
    const path = findPath(0, 1, 0, 15, 1, 0, cm, 5);
    expect(path).toBeNull(); // too far for max 5
  });

  it('handles path to adjacent block', () => {
    const cm = makeWorld();
    const path = findPath(1, 1, 1, 2, 1, 1, cm);
    expect(path).not.toBeNull();
    const p = path as NonNullable<typeof path>;
    expect(p.length).toBe(1);
  });
});
