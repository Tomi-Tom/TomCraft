/**
 * Phase 7.A — coverage for src/gameplay/systems/blockInteractionHelpers.ts.
 *
 * Pin the gameplay-load-bearing rules of the helper layer:
 *   - overlapsAABB: half-open block AABB vs entity AABB, including edge cases.
 *   - consumeDurability: respects creative mode and missing player.
 *   - isCreative: true only when the queried player has the creative tag set.
 *   - hasAdjacentSolid: returns true iff one of the 4 horizontal neighbours
 *     is a solid block (used as a "support check" for placing torches /
 *     ladders / wall items).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';
import { transforms } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories } from '../../gameplay/components/inventory';
import {
  overlapsAABB,
  hasAdjacentSolid,
  isCreative,
  consumeDurability,
} from '../../gameplay/systems/blockInteractionHelpers';
import { writeBlock } from '../../gameplay/systems/blockRaycast';
import { createDurabilitySystem } from '../../gameplay/systems/durabilitySystem';

const durabilitySystem = createDurabilitySystem();
function processDurabilityQueue(): void {
  durabilitySystem.update(0);
}

let bus: EventBus;
let cm: ChunkManager;
let world: EcsWorld;

beforeEach(() => {
  transforms.clear();
  playerTags.clear();
  inventories.clear();
  bus = new EventBus();
  cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));
  world = new EcsWorld();
});

describe('overlapsAABB — edge cases', () => {
  const col = { width: 0.6, height: 1.8 };

  it('returns true when entity exactly straddles a block face on +X edge', () => {
    // Entity centre half-width inside the block's +X face.
    expect(overlapsAABB(0, 0, 0, { x: 1.0, y: 0.5, z: 0.5 }, col)).toBe(true);
  });

  it('returns false when entity is exactly flush against +X face (no overlap)', () => {
    // tf.x - hw == bx + 1 → strict < fails → no overlap.
    const hw = col.width / 2;
    expect(overlapsAABB(0, 0, 0, { x: 1 + hw, y: 0.5, z: 0.5 }, col)).toBe(false);
  });

  it('returns false when feet sit exactly on top of the block (y == by + 1)', () => {
    // tf.y < by + 1 must be strict; standing on top = no overlap.
    expect(overlapsAABB(0, 0, 0, { x: 0.5, y: 1, z: 0.5 }, col)).toBe(false);
  });

  it('treats a thin entity collider correctly along Z', () => {
    const thin = { width: 0.1, height: 0.1 };
    expect(overlapsAABB(5, 5, 5, { x: 5.5, y: 5.05, z: 5.5 }, thin)).toBe(true);
    expect(overlapsAABB(5, 5, 5, { x: 5.5, y: 5.05, z: 7.0 }, thin)).toBe(false);
  });
});

describe('hasAdjacentSolid — neighbour lookup / support check', () => {
  it('returns false when all 4 horizontal neighbours are AIR', () => {
    expect(hasAdjacentSolid(8, 5, 8, cm)).toBe(false);
  });

  it('returns true when -X neighbour is STONE', () => {
    writeBlock(7, 5, 8, BlockType.STONE, cm);
    expect(hasAdjacentSolid(8, 5, 8, cm)).toBe(true);
  });

  it('returns true when +Z neighbour is DIRT', () => {
    writeBlock(8, 5, 9, BlockType.DIRT, cm);
    expect(hasAdjacentSolid(8, 5, 8, cm)).toBe(true);
  });

  it('does NOT count vertical (Y) neighbours as adjacent support', () => {
    // Block directly above and below — should not count for wall-mount support.
    writeBlock(8, 6, 8, BlockType.STONE, cm);
    writeBlock(8, 4, 8, BlockType.STONE, cm);
    expect(hasAdjacentSolid(8, 5, 8, cm)).toBe(false);
  });

  it('does NOT count a TALL_GRASS neighbour as solid (cross-sprite)', () => {
    writeBlock(7, 5, 8, BlockType.TALL_GRASS, cm);
    expect(hasAdjacentSolid(8, 5, 8, cm)).toBe(false);
  });

  it('does NOT count WATER as solid support', () => {
    writeBlock(7, 5, 8, BlockType.WATER, cm);
    writeBlock(9, 5, 8, BlockType.WATER, cm);
    expect(hasAdjacentSolid(8, 5, 8, cm)).toBe(false);
  });
});

describe('isCreative / consumeDurability — player-state gating', () => {
  function spawnPlayer(creative: boolean): number {
    const p = world.spawn();
    transforms.set(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(p, { creative });
    const slots: Array<{ type: number; count: number; durability?: number } | null> = new Array(
      36,
    ).fill(null);
    slots[0] = { type: BlockType.WOODEN_PICKAXE, count: 1, durability: 59 };
    inventories.set(p, { slots, size: 36 });
    return p;
  }

  it('isCreative returns false when no player exists', () => {
    expect(isCreative()).toBe(false);
  });

  it('isCreative reflects the player tag', () => {
    spawnPlayer(false);
    expect(isCreative()).toBe(false);
    playerTags.clear();
    transforms.clear();
    inventories.clear();
    spawnPlayer(true);
    expect(isCreative()).toBe(true);
  });

  it('consumeDurability is a no-op in creative mode', () => {
    const p = spawnPlayer(true);
    consumeDurability(0);
    processDurabilityQueue();
    const slot = inventories.get(p)?.slots[0];
    expect(slot?.durability).toBe(59);
  });

  it('consumeDurability decrements tool durability in survival', () => {
    const p = spawnPlayer(false);
    consumeDurability(0);
    processDurabilityQueue();
    const slot = inventories.get(p)?.slots[0];
    expect(slot?.durability).toBe(58);
  });

  it('consumeDurability is a silent no-op when no player exists', () => {
    expect(() => consumeDurability(0)).not.toThrow();
  });
});
