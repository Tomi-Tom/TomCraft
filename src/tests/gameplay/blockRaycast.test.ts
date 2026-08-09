/**
 * Phase 7.A — coverage for src/gameplay/systems/blockRaycast.ts.
 *
 * Pin the gameplay-load-bearing rules:
 *   - ddaRaycast finds the nearest solid (or cross-sprite) block along
 *     the ray and returns the world coordinates plus the face normal
 *     (nx, ny, nz) of the side the ray entered through.
 *   - returns null when no hit within REACH_DISTANCE.
 *   - traverses AIR without stopping.
 *   - transparent-but-solid blocks (GLASS) DO stop the ray (isSolid).
 *   - cross-sprite plants (TALL_GRASS) DO stop the ray (isCrossSprite).
 *   - readBlock / writeBlock / readMeta / writeMeta round-trip via the
 *     ChunkManager and gracefully no-op on unloaded chunks.
 *
 * Builds a real ChunkManager + Chunk so we exercise worldToChunk /
 * worldToLocal without mocking the world layer.
 *
 * Note on the camera convention used by rayDir(pitch, yaw):
 *   yaw=0,        pitch=0  → ray = (0, 0, -1)  [looking -Z]
 *   yaw=Math.PI,  pitch=0  → ray = (0, 0, +1)  [looking +Z]
 *   yaw=-Math.PI/2, pitch=0 → ray = (+1, 0, 0) [looking +X]
 *   yaw=Math.PI/2,  pitch=0 → ray = (-1, 0, 0) [looking -X]
 *   yaw=0, pitch=+Math.PI/2 → ray = (0, +1, 0) [looking up]
 *   yaw=0, pitch=-Math.PI/2 → ray = (0, -1, 0) [looking down]
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import {
  ddaRaycast,
  readBlock,
  writeBlock,
  readMeta,
  writeMeta,
} from '../../gameplay/systems/blockRaycast';
import { REACH_DISTANCE } from '../../core/utils/constants';

let cm: ChunkManager;
let bus: EventBus;

function getChunk(cx: number, cz: number): Chunk {
  const chunk = cm.get(cx, cz);
  if (!chunk) throw new Error(`chunk (${cx},${cz}) missing`);
  return chunk;
}

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  // Tests use world coords near (8, 5..10, 8) which sit in chunk (0, 0).
  // Some +X / -X ray tests reach into x>=16, so also load (1, 0).
  cm.set(0, 0, new Chunk(0, 0));
  cm.set(1, 0, new Chunk(1, 0));
});

describe('ddaRaycast — basic axis-aligned hits', () => {
  it('finds a STONE block straight ahead along -Z and returns +Z face normal', () => {
    // Eye at (8.5, 5.5, 10.5) looking -Z, target STONE at (8, 5, 8).
    getChunk(0, 0).setBlock(8, 5, 8, BlockType.STONE);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 10.5 }, 0, 0, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.x).toBe(8);
    expect(hit.y).toBe(5);
    expect(hit.z).toBe(8);
    // Ray entered through the +Z face of the stone block.
    expect(hit.nx).toBe(0);
    expect(hit.ny).toBe(0);
    expect(hit.nz).toBe(1);
  });

  it('finds a block straight ahead along +Z (yaw = PI) and returns -Z face normal', () => {
    getChunk(0, 0).setBlock(8, 5, 10, BlockType.STONE);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 8.5 }, 0, Math.PI, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.x).toBe(8);
    expect(hit.z).toBe(10);
    expect(hit.nz).toBe(-1);
    expect(hit.nx).toBe(0);
    expect(hit.ny).toBe(0);
  });

  it('looking straight down hits the +Y (top) face of the block below', () => {
    getChunk(0, 0).setBlock(8, 4, 8, BlockType.STONE);
    const hit = ddaRaycast({ x: 8.5, y: 6.5, z: 8.5 }, -Math.PI / 2, 0, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.x).toBe(8);
    expect(hit.y).toBe(4);
    expect(hit.z).toBe(8);
    expect(hit.ny).toBe(1);
    expect(hit.nx).toBe(0);
    expect(hit.nz).toBe(0);
  });

  it('looking straight up hits the -Y (bottom) face of the block above', () => {
    getChunk(0, 0).setBlock(8, 10, 8, BlockType.STONE);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 8.5 }, Math.PI / 2, 0, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.y).toBe(10);
    expect(hit.ny).toBe(-1);
  });

  it('looking +X (yaw = -PI/2) hits the -X face of the target block', () => {
    getChunk(0, 0).setBlock(12, 5, 8, BlockType.STONE);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 8.5 }, 0, -Math.PI / 2, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.x).toBe(12);
    expect(hit.nx).toBe(-1);
    expect(hit.ny).toBe(0);
    expect(hit.nz).toBe(0);
  });
});

describe('ddaRaycast — range and AIR traversal', () => {
  it('returns null when no block exists within REACH_DISTANCE', () => {
    // Empty chunk, fire any direction.
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 8.5 }, 0, 0, cm);
    expect(hit).toBeNull();
  });

  it('returns null when the only block is well past REACH_DISTANCE', () => {
    // REACH_DISTANCE is 6; place a block ~10 away.
    getChunk(0, 0).setBlock(8, 5, 0, BlockType.STONE);
    expect(REACH_DISTANCE).toBeLessThan(10);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 10.5 }, 0, 0, cm);
    expect(hit).toBeNull();
  });

  it('passes through several AIR blocks and stops at the first solid', () => {
    // Two candidates along -Z; nearer wins.
    getChunk(0, 0).setBlock(8, 5, 9, BlockType.STONE); // ~1.5 away
    getChunk(0, 0).setBlock(8, 5, 7, BlockType.STONE); // ~3.5 away
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 10.5 }, 0, 0, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.z).toBe(9);
  });
});

describe('ddaRaycast — block-type semantics', () => {
  it('treats GLASS (transparent + solid) as a hit', () => {
    getChunk(0, 0).setBlock(8, 5, 8, BlockType.GLASS);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 10.5 }, 0, 0, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.z).toBe(8);
  });

  it('treats TALL_GRASS (cross-sprite, non-solid) as a hit', () => {
    getChunk(0, 0).setBlock(8, 5, 8, BlockType.TALL_GRASS);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 10.5 }, 0, 0, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.x).toBe(8);
    expect(hit.y).toBe(5);
    expect(hit.z).toBe(8);
  });

  it('does NOT stop on WATER (non-solid, non-cross-sprite fluid)', () => {
    // A water column in front, then nothing → no hit.
    getChunk(0, 0).setBlock(8, 5, 9, BlockType.WATER);
    getChunk(0, 0).setBlock(8, 5, 8, BlockType.WATER);
    getChunk(0, 0).setBlock(8, 5, 7, BlockType.WATER);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 10.5 }, 0, 0, cm);
    expect(hit).toBeNull();
  });

  it('passes through WATER and stops on the STONE behind it', () => {
    getChunk(0, 0).setBlock(8, 5, 9, BlockType.WATER);
    getChunk(0, 0).setBlock(8, 5, 8, BlockType.STONE);
    const hit = ddaRaycast({ x: 8.5, y: 5.5, z: 10.5 }, 0, 0, cm);
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(hit.z).toBe(8);
    expect(hit.nz).toBe(1);
  });
});

describe('readBlock / writeBlock — chunk round-trip', () => {
  it('writeBlock + readBlock round-trips a single cell in chunk (0,0)', () => {
    writeBlock(8, 5, 8, BlockType.DIRT, cm);
    expect(readBlock(8, 5, 8, cm)).toBe(BlockType.DIRT);
  });

  it('readBlock returns AIR for an unloaded chunk (no throw)', () => {
    // chunk (-1, 0) is not loaded by beforeEach.
    expect(readBlock(-1, 5, 8, cm)).toBe(BlockType.AIR);
  });

  it('writeBlock on an unloaded chunk is a silent no-op', () => {
    expect(() => writeBlock(-32, 5, 8, BlockType.STONE, cm)).not.toThrow();
    expect(readBlock(-32, 5, 8, cm)).toBe(BlockType.AIR);
  });

  it('writeBlock + readBlock work across the chunk (0,0) → (1,0) boundary', () => {
    // x=16 lives in chunk (1, 0) at local x=0.
    writeBlock(16, 5, 8, BlockType.COBBLESTONE, cm);
    expect(readBlock(16, 5, 8, cm)).toBe(BlockType.COBBLESTONE);
    // Confirm via the underlying chunk too.
    expect(getChunk(1, 0).getBlock(0, 5, 8)).toBe(BlockType.COBBLESTONE);
  });
});

describe('readMeta / writeMeta — rotation round-trip', () => {
  it('round-trips rotation 0..3 on a loaded chunk', () => {
    writeBlock(8, 5, 8, BlockType.PLANKS_OAK, cm);
    for (const rot of [0, 1, 2, 3]) {
      writeMeta(8, 5, 8, rot, cm);
      expect(readMeta(8, 5, 8, cm)).toBe(rot);
    }
  });

  it('readMeta returns 0 for an unloaded chunk and writeMeta no-ops', () => {
    expect(readMeta(-100, 5, 8, cm)).toBe(0);
    expect(() => writeMeta(-100, 5, 8, 2, cm)).not.toThrow();
    expect(readMeta(-100, 5, 8, cm)).toBe(0);
  });
});
