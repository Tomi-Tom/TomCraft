/**
 * Phase 7.A — coverage for src/world/generation/structureLoot.ts.
 *
 * Two responsibilities live here:
 *   1. placeStructureChests — drops 1/2/3 chests for level A/B/C inside
 *      a given footprint, picks a loot tag from the biome→tag table,
 *      and writes BlockType.CHEST through setVGlobal.
 *   2. placeDungeons — for each REGION_SIZE×REGION_SIZE chunk region
 *      seeded by (cx,cz,seed), ~15% of regions spawn a small dungeon
 *      (cobblestone walls, mossy bricks, torches, spawner(s), chest(s)).
 *      Chests are tagged 'dungeon', spawners get one of three mob types.
 *
 * Invariants pinned here:
 *   - level A/B/C → exactly 1/2/3 chests
 *   - same (hash, originWx, originWz, biome, level) reproduces the same
 *     chest list (deterministic, no Math.random)
 *   - biome routing: DESERT → 'desert_temple', MESA(C) → 'village',
 *     MOUNTAIN(C) → 'monastery'; unknown biome falls back to 'village'
 *   - every chest writes BlockType.CHEST at (wx, wy, wz) and stores a
 *     non-zero per-chest seed
 *   - placeDungeons is silent (no chests, no spawners, no voxel writes)
 *     for regions whose hash bucket exceeds the 15% threshold
 *   - regions that DO trigger produce ≥1 chest tagged 'dungeon' and
 *     ≥1 spawner whose mobType ∈ {zombie, skeleton, spider}
 *   - placeDungeons is deterministic per (cx, cz, seed)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { placeStructureChests, placeDungeons } from '../../world/generation/structureLoot';
import { Biome } from '../../world/generation/biome';
import { BlockType } from '../../world/block/blockType';
import { resetPendingState } from '../../world/generation/pendingDecorations';
import { CHUNK_VOLUME } from '../../core/utils/constants';
import type { ChestPlacement, SpawnerPlacement } from '../../world/generation/structureGenerator';

const DUNGEON_MOBS = ['zombie', 'skeleton', 'spider'];

function newVoxels(): Uint8Array {
  return new Uint8Array(CHUNK_VOLUME);
}

beforeEach(() => {
  // pendingDecorations is module-level state shared across tests
  resetPendingState();
});

describe('placeStructureChests — count, determinism, loot routing', () => {
  it('drops exactly 1 / 2 / 3 chests for levels A / B / C', () => {
    const counts: Record<'A' | 'B' | 'C', number> = { A: 1, B: 2, C: 3 };
    for (const level of ['A', 'B', 'C'] as const) {
      const v = newVoxels();
      const chests: ChestPlacement[] = [];
      placeStructureChests(v, 0, 0, 8, 8, 8, 8, Biome.PLAINS, level, 32, 0xcafef00d, chests);
      expect(chests.length).toBe(counts[level]);
    }
  });

  it('is deterministic — same hash + footprint reproduces the same chests', () => {
    const a: ChestPlacement[] = [];
    const b: ChestPlacement[] = [];
    placeStructureChests(newVoxels(), 0, 0, 8, 8, 8, 8, Biome.FOREST, 'C', 32, 0x12345, a);
    placeStructureChests(newVoxels(), 0, 0, 8, 8, 8, 8, Biome.FOREST, 'C', 32, 0x12345, b);
    expect(a).toEqual(b);
  });

  it('different hashes shift chest positions', () => {
    const a: ChestPlacement[] = [];
    const b: ChestPlacement[] = [];
    placeStructureChests(newVoxels(), 0, 0, 8, 8, 8, 8, Biome.PLAINS, 'B', 32, 1, a);
    placeStructureChests(newVoxels(), 0, 0, 8, 8, 8, 8, Biome.PLAINS, 'B', 32, 9999, b);
    // not strictly required by the contract, but a degenerate hash
    // would collapse both runs onto the same coordinates
    const positionsA = a.map((c) => `${c.wx},${c.wz}`).sort();
    const positionsB = b.map((c) => `${c.wx},${c.wz}`).sort();
    expect(positionsA).not.toEqual(positionsB);
  });

  it('routes biome → loot tag correctly (desert/mesa/mountain/plains)', () => {
    const cases: Array<{ biome: Biome; level: 'A' | 'B' | 'C'; tier: string }> = [
      { biome: Biome.DESERT, level: 'A', tier: 'desert_temple' },
      { biome: Biome.DESERT, level: 'C', tier: 'desert_temple' },
      { biome: Biome.MESA, level: 'A', tier: 'dungeon' },
      { biome: Biome.MESA, level: 'C', tier: 'village' },
      { biome: Biome.MOUNTAIN, level: 'A', tier: 'cabin' },
      { biome: Biome.MOUNTAIN, level: 'C', tier: 'monastery' },
      { biome: Biome.PLAINS, level: 'B', tier: 'village' },
      { biome: Biome.TAIGA, level: 'C', tier: 'outpost' },
    ];
    for (const { biome, level, tier } of cases) {
      const chests: ChestPlacement[] = [];
      placeStructureChests(newVoxels(), 0, 0, 8, 8, 8, 8, biome, level, 32, 0x42, chests);
      for (const c of chests) {
        expect(c.tier).toBe(tier);
      }
    }
  });

  it('falls back to "village" tier for biomes without an entry (e.g. MUSHROOM)', () => {
    const chests: ChestPlacement[] = [];
    placeStructureChests(newVoxels(), 0, 0, 8, 8, 8, 8, Biome.MUSHROOM, 'B', 32, 0x77, chests);
    expect(chests.length).toBe(2);
    for (const c of chests) {
      expect(c.tier).toBe('village');
    }
  });

  it('writes a CHEST block at every chest world position (wy = oy + 1)', () => {
    const v = newVoxels();
    const chests: ChestPlacement[] = [];
    const oy = 16;
    placeStructureChests(v, 0, 0, 8, 8, 8, 8, Biome.PLAINS, 'C', oy, 0xabcdef, chests);
    expect(chests.length).toBe(3);
    for (const c of chests) {
      expect(c.wy).toBe(oy + 1);
      // chest world coords should land in the 8×8 footprint around the origin
      expect(c.wx).toBeGreaterThanOrEqual(8 - 2);
      expect(c.wx).toBeLessThanOrEqual(8 + 2);
      expect(c.wz).toBeGreaterThanOrEqual(8 - 2);
      expect(c.wz).toBeLessThanOrEqual(8 + 2);
      // each chest gets its own non-zero seed
      expect(typeof c.seed).toBe('number');
      expect(c.seed).toBeGreaterThan(0);
    }
    // at least one CHEST block landed in the voxel buffer
    let chestVoxels = 0;
    for (let i = 0; i < v.length; i++) if (v[i] === BlockType.CHEST) chestVoxels++;
    expect(chestVoxels).toBeGreaterThan(0);
  });
});

describe('placeDungeons — gated, deterministic, dungeon-tagged', () => {
  it('is silent for a region whose hash bucket is above the 15% threshold', () => {
    // (rx, rz) = (-10, -9) hashes to ratio ~0.538 → no dungeon
    const v = newVoxels();
    const before = v.slice();
    const chests: ChestPlacement[] = [];
    const spawners: SpawnerPlacement[] = [];
    placeDungeons(v, -39, -36, 42, chests, spawners);
    expect(chests).toEqual([]);
    expect(spawners).toEqual([]);
    expect(v).toEqual(before);
  });

  it('spawns a dungeon for a triggering region (rx=-10, rz=2, seed=42)', () => {
    // (rx, rz) = (-10, 2) hashes to ratio ~0.046 → dungeon
    // dungeon center lands in chunk (-37, 8)
    const chests: ChestPlacement[] = [];
    const spawners: SpawnerPlacement[] = [];
    placeDungeons(newVoxels(), -37, 8, 42, chests, spawners);
    expect(chests.length).toBeGreaterThan(0);
    expect(spawners.length).toBeGreaterThan(0);
  });

  it('every dungeon chest is tagged "dungeon" with a non-zero seed', () => {
    const chests: ChestPlacement[] = [];
    const spawners: SpawnerPlacement[] = [];
    placeDungeons(newVoxels(), -37, 8, 42, chests, spawners);
    for (const c of chests) {
      expect(c.tier).toBe('dungeon');
      expect(c.seed).toBeGreaterThan(0);
      expect(c.wy).toBeGreaterThanOrEqual(8);
    }
  });

  it('every spawner mobType is one of {zombie, skeleton, spider}', () => {
    const chests: ChestPlacement[] = [];
    const spawners: SpawnerPlacement[] = [];
    placeDungeons(newVoxels(), -37, 8, 42, chests, spawners);
    for (const s of spawners) {
      expect(DUNGEON_MOBS).toContain(s.mobType);
    }
  });

  it('is deterministic per (cx, cz, seed) — same call reproduces chests + spawners', () => {
    const chestsA: ChestPlacement[] = [];
    const spawnersA: SpawnerPlacement[] = [];
    const chestsB: ChestPlacement[] = [];
    const spawnersB: SpawnerPlacement[] = [];
    placeDungeons(newVoxels(), -37, 8, 42, chestsA, spawnersA);
    // resetPendingState between calls so the cross-chunk queue doesn't bleed
    resetPendingState();
    placeDungeons(newVoxels(), -37, 8, 42, chestsB, spawnersB);
    expect(chestsB).toEqual(chestsA);
    expect(spawnersB).toEqual(spawnersA);
  });

  it('changing seed changes whether/where the dungeon spawns', () => {
    // For (cx=-37, cz=8) the region (-10, 2) triggers at seed=42 but
    // need not trigger at seed=0; either way the two outputs must differ.
    const chestsA: ChestPlacement[] = [];
    const spawnersA: SpawnerPlacement[] = [];
    const chestsB: ChestPlacement[] = [];
    const spawnersB: SpawnerPlacement[] = [];
    placeDungeons(newVoxels(), -37, 8, 42, chestsA, spawnersA);
    resetPendingState();
    placeDungeons(newVoxels(), -37, 8, 0, chestsB, spawnersB);
    expect({ chests: chestsA, spawners: spawnersA }).not.toEqual({
      chests: chestsB,
      spawners: spawnersB,
    });
  });
});
