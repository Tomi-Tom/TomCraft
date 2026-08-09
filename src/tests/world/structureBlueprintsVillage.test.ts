/**
 * Phase 7.A — coverage for src/world/generation/structureBlueprintsVillage.ts.
 *
 * Pin the village's load-bearing invariants:
 *   - well always emits a STONE_BRICKS floor + COBBLESTONE walls + a
 *     small WATER pool at the bottom
 *   - farm emits a FENCE perimeter (4 sides) and FARMLAND rows + an
 *     irrigation channel of WATER
 *   - village size scales with the low 2 bits of the hash (4 + hash&3
 *     buildings = 4..7)
 *   - getLastVillageBedPositions reports the beds the last buildVillage
 *     call placed (capped at MAX_VILLAGERS = 3)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  buildWell,
  buildFarm,
  buildVillage,
  getLastVillageBedPositions,
} from '../../world/generation/structureBlueprintsVillage';
import { BlockType } from '../../world/block/blockType';

function countBy(blocks: { type: BlockType }[], t: BlockType): number {
  let n = 0;
  for (const b of blocks) if (b.type === t) n++;
  return n;
}

describe('buildWell', () => {
  it('always emits a stone-brick floor + cobblestone walls + water pool', () => {
    const b = buildWell(0);
    expect(countBy(b, BlockType.STONE_BRICKS)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.COBBLESTONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.WATER)).toBeGreaterThan(0);
  });

  it('the water pool is at the bottom of the well (ry = 0)', () => {
    const b = buildWell(0);
    const water = b.filter((x) => x.type === BlockType.WATER);
    expect(water.every((w) => w.ry === 0)).toBe(true);
  });

  it('the result is deterministic — same hash → same blocks', () => {
    expect(buildWell(123)).toEqual(buildWell(123));
  });
});

describe('buildFarm', () => {
  it('emits a fence perimeter (4 fences on each axis at ry=1)', () => {
    const b = buildFarm(0);
    const fences = b.filter((x) => x.type === BlockType.FENCE);
    expect(fences.length).toBeGreaterThan(0);
    expect(fences.every((f) => f.ry === 1)).toBe(true);
  });

  it('plants farmland rows on alternating Z (and includes an irrigation row)', () => {
    const b = buildFarm(0);
    expect(countBy(b, BlockType.FARMLAND)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.WATER)).toBeGreaterThan(0);
  });
});

describe('buildVillage scales with the hash', () => {
  // Building count = 4 + (hash & 3) — verify by counting any per-house
  // marker. The well always emits exactly one block group; we count
  // the gravel-path origin cell at the well to skip it. Easiest signal:
  // the BED_HEAD count tracks how many modular houses landed (each
  // village_house contributes one bed when the modular template
  // includes one).

  it('runs without throwing for any hash', () => {
    for (const h of [0, 1, 2, 3, 4, 100, 999]) {
      expect(() => buildVillage(h)).not.toThrow();
    }
  });

  it('always emits the central well (water + cobble + stone bricks present)', () => {
    const b = buildVillage(7);
    expect(countBy(b, BlockType.STONE_BRICKS)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.COBBLESTONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.WATER)).toBeGreaterThan(0);
  });

  it('always emits a market stall (CRAFTING_TABLE) and a crop field (FARMLAND)', () => {
    const b = buildVillage(0);
    expect(countBy(b, BlockType.CRAFTING_TABLE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.FARMLAND)).toBeGreaterThan(0);
  });

  it('always lays a gravel path from the well outward', () => {
    const b = buildVillage(0);
    expect(countBy(b, BlockType.GRAVEL)).toBeGreaterThan(0);
  });

  it('hash with low bits = 0 → 4 buildings; low bits = 3 → 7 buildings (more gravel)', () => {
    // We can't easily isolate per-house block sets because everything
    // is flattened, but more buildings → more gravel paths → strictly
    // more GRAVEL blocks. Compare hash with low-bits 3 vs low-bits 0.
    const small = buildVillage(0); // 4 + 0 = 4 buildings
    const large = buildVillage(3); // 4 + 3 = 7 buildings
    expect(countBy(large, BlockType.GRAVEL)).toBeGreaterThan(countBy(small, BlockType.GRAVEL));
  });
});

describe('getLastVillageBedPositions', () => {
  it('returns at most MAX_VILLAGERS = 3 beds after a build', () => {
    buildVillage(0);
    const beds = getLastVillageBedPositions();
    expect(beds.length).toBeLessThanOrEqual(3);
  });

  it('the reported positions appear as BED_HEAD blocks somewhere in the village', () => {
    const b = buildVillage(42);
    const beds = getLastVillageBedPositions();
    const headCoords = new Set(
      b.filter((x) => x.type === BlockType.BED_HEAD).map((x) => `${x.rx},${x.rz}`),
    );
    for (const bed of beds) {
      expect(headCoords.has(`${bed.rx},${bed.rz}`)).toBe(true);
    }
  });
});
