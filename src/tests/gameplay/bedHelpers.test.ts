/** @vitest-environment jsdom */
/**
 * Phase 7.A — coverage for src/gameplay/systems/bedHelpers.ts.
 *
 * Pin the gameplay-load-bearing rules:
 *   - tryPlaceBed places BED_HEAD at (px,py,pz) and BED_FOOT one cell forward
 *     in the direction the player faces (rotation 0..3 → +Z, +X, -Z, -X).
 *   - placement refused (returns false, mutates nothing) when the foot cell
 *     is non-AIR or when the player's AABB overlaps the foot cell.
 *   - both halves carry the same rotation in chunk meta.
 *   - breakBedPartner clears the matching neighbour from either half, using
 *     the rotation meta to find it; no-op when the neighbour is missing.
 *
 * Builds a real ChunkManager + Chunk so we exercise the same readBlock /
 * writeBlock / writeMeta path used at runtime.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { tryPlaceBed, breakBedPartner } from '../../gameplay/systems/bedHelpers';
import { readBlock, readMeta, writeBlock } from '../../gameplay/systems/blockRaycast';
import { colliders } from '../../gameplay/components/collider';

type PlayerRef = { entity: number; tf: { x: number; y: number; z: number; ry?: number } };

const NEVER_OVERLAPS = (): boolean => false;
const ALWAYS_OVERLAPS = (): boolean => true;

let cm: ChunkManager;
let bus: EventBus;

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  // Single chunk at (0,0). Local cells (4..12, *, 4..12) keep both bed
  // halves inside this chunk for every rotation.
  cm.set(0, 0, new Chunk(0, 0));
  colliders.clear();
});

function makePlayer(entity: number, ry: number): PlayerRef {
  return { entity, tf: { x: -100, y: -100, z: -100, ry } };
}

describe('tryPlaceBed — placement', () => {
  it('rot 0 (yaw=0): HEAD at click cell, FOOT one cell at +Z, returns true', () => {
    const player = makePlayer(1, 0);
    const ok = tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS);
    expect(ok).toBe(true);
    expect(readBlock(8, 10, 8, cm)).toBe(BlockType.BED_HEAD);
    expect(readBlock(8, 10, 9, cm)).toBe(BlockType.BED_FOOT);
  });

  it('rot 1 (yaw=-PI/2): FOOT one cell at +X', () => {
    const player = makePlayer(2, -Math.PI / 2);
    expect(tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS)).toBe(true);
    expect(readBlock(8, 10, 8, cm)).toBe(BlockType.BED_HEAD);
    expect(readBlock(9, 10, 8, cm)).toBe(BlockType.BED_FOOT);
  });

  it('rot 2 (yaw=PI): FOOT one cell at -Z', () => {
    const player = makePlayer(3, Math.PI);
    expect(tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS)).toBe(true);
    expect(readBlock(8, 10, 8, cm)).toBe(BlockType.BED_HEAD);
    expect(readBlock(8, 10, 7, cm)).toBe(BlockType.BED_FOOT);
  });

  it('rot 3 (yaw=PI/2): FOOT one cell at -X', () => {
    const player = makePlayer(4, Math.PI / 2);
    expect(tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS)).toBe(true);
    expect(readBlock(8, 10, 8, cm)).toBe(BlockType.BED_HEAD);
    expect(readBlock(7, 10, 8, cm)).toBe(BlockType.BED_FOOT);
  });

  it('writes the same rotation meta on both halves', () => {
    const player = makePlayer(5, -Math.PI / 2); // rot 1
    expect(tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS)).toBe(true);
    expect(readMeta(8, 10, 8, cm)).toBe(1);
    expect(readMeta(9, 10, 8, cm)).toBe(1);
  });
});

describe('tryPlaceBed — refusal', () => {
  it('returns false and writes nothing when the foot cell is occupied', () => {
    writeBlock(8, 10, 9, BlockType.STONE, cm);
    const player = makePlayer(6, 0); // rot 0 → foot at (8,10,9)
    const ok = tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS);
    expect(ok).toBe(false);
    // head cell stayed AIR, foot cell stayed STONE
    expect(readBlock(8, 10, 8, cm)).toBe(BlockType.AIR);
    expect(readBlock(8, 10, 9, cm)).toBe(BlockType.STONE);
  });

  it('returns false when the player AABB overlaps the foot cell', () => {
    const player = makePlayer(7, 0);
    // overlapsAABB only consulted when the player has a collider component.
    colliders.set(player.entity, { width: 0.6, height: 1.8, depth: 0.6 });
    const ok = tryPlaceBed(8, 10, 8, player, cm, ALWAYS_OVERLAPS);
    expect(ok).toBe(false);
    expect(readBlock(8, 10, 8, cm)).toBe(BlockType.AIR);
    expect(readBlock(8, 10, 9, cm)).toBe(BlockType.AIR);
  });

  it('ignores overlapsAABB when the player has no collider component', () => {
    const player = makePlayer(8, 0);
    // No collider set → overlap check skipped, ALWAYS_OVERLAPS is never called.
    const ok = tryPlaceBed(8, 10, 8, player, cm, ALWAYS_OVERLAPS);
    expect(ok).toBe(true);
    expect(readBlock(8, 10, 8, cm)).toBe(BlockType.BED_HEAD);
    expect(readBlock(8, 10, 9, cm)).toBe(BlockType.BED_FOOT);
  });
});

describe('breakBedPartner', () => {
  it('breaking the HEAD half clears the FOOT neighbour', () => {
    const player = makePlayer(9, 0); // rot 0 → foot at +Z
    expect(tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS)).toBe(true);
    // Caller is responsible for clearing the broken cell itself; this helper
    // only handles the partner.
    breakBedPartner(8, 10, 8, BlockType.BED_HEAD, cm);
    expect(readBlock(8, 10, 9, cm)).toBe(BlockType.AIR);
  });

  it('breaking the FOOT half clears the HEAD neighbour', () => {
    const player = makePlayer(10, 0); // rot 0 → foot at +Z
    expect(tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS)).toBe(true);
    // Foot sits at (8,10,9) with rot meta 0; breakBedPartner should walk back
    // to the head at (8,10,9) - (0,0,1) = (8,10,8).
    breakBedPartner(8, 10, 9, BlockType.BED_FOOT, cm);
    expect(readBlock(8, 10, 8, cm)).toBe(BlockType.AIR);
  });

  it('uses rotation meta to find the partner across all 4 rotations', () => {
    const cases: Array<{ ry: number; foot: [number, number, number] }> = [
      { ry: 0, foot: [8, 10, 9] },
      { ry: -Math.PI / 2, foot: [9, 10, 8] },
      { ry: Math.PI, foot: [8, 10, 7] },
      { ry: Math.PI / 2, foot: [7, 10, 8] },
    ];
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      if (!c) continue;
      // Fresh chunk per iteration so the previous bed never bleeds through.
      cm.set(0, 0, new Chunk(0, 0));
      const player = makePlayer(20 + i, c.ry);
      expect(tryPlaceBed(8, 10, 8, player, cm, NEVER_OVERLAPS)).toBe(true);
      breakBedPartner(8, 10, 8, BlockType.BED_HEAD, cm);
      expect(readBlock(c.foot[0], c.foot[1], c.foot[2], cm)).toBe(BlockType.AIR);
    }
  });

  it('is a no-op when the partner cell does not actually hold the matching half', () => {
    // No bed placed; cell (8,10,9) is AIR. breakBedPartner from a fake HEAD
    // must not overwrite anything (and especially must not throw).
    writeBlock(8, 10, 9, BlockType.STONE, cm);
    breakBedPartner(8, 10, 8, BlockType.BED_HEAD, cm);
    expect(readBlock(8, 10, 9, cm)).toBe(BlockType.STONE);
  });
});
