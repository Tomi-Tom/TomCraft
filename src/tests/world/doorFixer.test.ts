/**
 * Phase 7.A — coverage for src/world/generation/doorFixer.ts.
 *
 * Despite the legacy name, fixDoorRotations is a post-generation pass
 * that detects LADDER blocks placed by structures and writes their
 * rotation metadata based on adjacent solid walls.
 *
 * Pinned invariants:
 *   - rot 0 ↔ wall at -Z, rot 1 ↔ wall at +X,
 *     rot 2 ↔ wall at +Z, rot 3 ↔ wall at -X
 *   - wall-priority order is -Z, +X, +Z, -X (first match wins)
 *   - default rot = 0 when no adjacent solid is present
 *   - non-ladder blocks are never touched (rotation stays 0)
 *   - the scan range is y ∈ [1, CHUNK_HEIGHT-2]; ladders at y=0 and
 *     y=CHUNK_HEIGHT-1 are not visited (no rotation written)
 *   - idempotent: running the pass twice yields the same metadata
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { fixDoorRotations } from '../../world/generation/doorFixer';
import { getBlockRotation, setBlockRotation } from '../../world/block/blockMeta';
import { CHUNK_HEIGHT } from '../../core/utils/constants';

function newChunk(): Chunk {
  return new Chunk(0, 0);
}

describe('fixDoorRotations — wall-direction → rotation mapping', () => {
  it('wall at -Z assigns rotation 0 (faces +Z)', () => {
    const chunk = newChunk();
    chunk.setBlock(5, 5, 4, BlockType.STONE); // wall at z-1
    chunk.setBlock(5, 5, 5, BlockType.LADDER);
    fixDoorRotations(chunk);
    expect(getBlockRotation(chunk, 5, 5, 5)).toBe(0);
  });

  it('wall at +X assigns rotation 1 (faces -X)', () => {
    const chunk = newChunk();
    chunk.setBlock(6, 5, 5, BlockType.STONE); // wall at x+1
    chunk.setBlock(5, 5, 5, BlockType.LADDER);
    fixDoorRotations(chunk);
    expect(getBlockRotation(chunk, 5, 5, 5)).toBe(1);
  });

  it('wall at +Z assigns rotation 2 (faces -Z)', () => {
    const chunk = newChunk();
    chunk.setBlock(5, 5, 6, BlockType.STONE); // wall at z+1
    chunk.setBlock(5, 5, 5, BlockType.LADDER);
    fixDoorRotations(chunk);
    expect(getBlockRotation(chunk, 5, 5, 5)).toBe(2);
  });

  it('wall at -X assigns rotation 3 (faces +X)', () => {
    const chunk = newChunk();
    chunk.setBlock(4, 5, 5, BlockType.STONE); // wall at x-1
    chunk.setBlock(5, 5, 5, BlockType.LADDER);
    fixDoorRotations(chunk);
    expect(getBlockRotation(chunk, 5, 5, 5)).toBe(3);
  });
});

describe('fixDoorRotations — fallback + priority', () => {
  it('defaults to rotation 0 when no adjacent block is solid', () => {
    const chunk = newChunk();
    chunk.setBlock(5, 5, 5, BlockType.LADDER);
    // Pre-stamp a non-zero rotation to prove the pass overwrites it.
    setBlockRotation(chunk, 5, 5, 5, 2);
    fixDoorRotations(chunk);
    expect(getBlockRotation(chunk, 5, 5, 5)).toBe(0);
  });

  it('-Z wall wins over +X wall (priority order)', () => {
    const chunk = newChunk();
    chunk.setBlock(5, 5, 4, BlockType.STONE); // -Z
    chunk.setBlock(6, 5, 5, BlockType.STONE); // +X
    chunk.setBlock(5, 5, 5, BlockType.LADDER);
    fixDoorRotations(chunk);
    expect(getBlockRotation(chunk, 5, 5, 5)).toBe(0);
  });

  it('+X wall wins over -X wall when no -Z/+Z wall exists', () => {
    const chunk = newChunk();
    chunk.setBlock(6, 5, 5, BlockType.STONE); // +X
    chunk.setBlock(4, 5, 5, BlockType.STONE); // -X
    chunk.setBlock(5, 5, 5, BlockType.LADDER);
    fixDoorRotations(chunk);
    expect(getBlockRotation(chunk, 5, 5, 5)).toBe(1);
  });
});

describe('fixDoorRotations — no-op + non-ladder safety', () => {
  it('is a no-op on a chunk that contains no ladders', () => {
    const chunk = newChunk();
    chunk.setBlock(3, 3, 3, BlockType.STONE);
    chunk.setBlock(3, 4, 3, BlockType.STONE);
    chunk.setBlock(4, 4, 3, BlockType.STONE);
    fixDoorRotations(chunk);
    // Every meta byte must still be zero.
    for (let i = 0; i < chunk.meta.length; i++) {
      expect(chunk.meta[i]).toBe(0);
    }
  });

  it('does not write rotation onto neighbouring non-ladder blocks', () => {
    const chunk = newChunk();
    chunk.setBlock(5, 5, 4, BlockType.STONE);
    chunk.setBlock(5, 5, 5, BlockType.LADDER);
    chunk.setBlock(5, 5, 6, BlockType.STONE);
    fixDoorRotations(chunk);
    // Only the ladder cell holds a non-zero rotation.
    expect(getBlockRotation(chunk, 5, 5, 4)).toBe(0);
    expect(getBlockRotation(chunk, 5, 5, 6)).toBe(0);
    expect(getBlockRotation(chunk, 5, 5, 5)).toBe(0); // -Z wins → rot 0
  });
});

describe('fixDoorRotations — Y range + idempotence', () => {
  it('does not visit ladders at y=0 or y=CHUNK_HEIGHT-1', () => {
    const chunk = newChunk();
    // Both ladders have a +X wall → would otherwise become rot 1.
    chunk.setBlock(5, 0, 5, BlockType.LADDER);
    chunk.setBlock(6, 0, 5, BlockType.STONE);
    chunk.setBlock(5, CHUNK_HEIGHT - 1, 5, BlockType.LADDER);
    chunk.setBlock(6, CHUNK_HEIGHT - 1, 5, BlockType.STONE);
    // Pre-stamp rotation 3 to detect untouched cells.
    setBlockRotation(chunk, 5, 0, 5, 3);
    setBlockRotation(chunk, 5, CHUNK_HEIGHT - 1, 5, 3);
    fixDoorRotations(chunk);
    expect(getBlockRotation(chunk, 5, 0, 5)).toBe(3);
    expect(getBlockRotation(chunk, 5, CHUNK_HEIGHT - 1, 5)).toBe(3);
  });

  it('is idempotent: a second pass yields identical metadata', () => {
    const chunk = newChunk();
    chunk.setBlock(2, 5, 2, BlockType.STONE);
    chunk.setBlock(3, 5, 2, BlockType.LADDER); // -X wall at (2,5,2) → rot 3
    chunk.setBlock(8, 7, 9, BlockType.STONE);
    chunk.setBlock(8, 7, 8, BlockType.LADDER); // +Z wall at (8,7,9) → rot 2
    chunk.setBlock(10, 6, 10, BlockType.LADDER); // no wall → rot 0
    fixDoorRotations(chunk);
    const snapshot = new Uint8Array(chunk.meta);
    fixDoorRotations(chunk);
    expect(chunk.meta).toEqual(snapshot);
    // And the per-ladder rotations match the expected mapping.
    expect(getBlockRotation(chunk, 3, 5, 2)).toBe(3);
    expect(getBlockRotation(chunk, 8, 7, 8)).toBe(2);
    expect(getBlockRotation(chunk, 10, 6, 10)).toBe(0);
  });
});
