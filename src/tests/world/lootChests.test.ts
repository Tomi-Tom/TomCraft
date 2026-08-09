/**
 * Phase 7.A — coverage for src/world/generation/lootChests.ts.
 *
 * Deterministic chest loot generators. The contract these tests pin:
 *   - same seed → same 27-slot result (chunk regen must reproduce loot)
 *   - different seeds → different results (no degenerate hashing)
 *   - results always have exactly 27 slots
 *   - every non-null slot has count > 0
 *   - tier-tag entry point routes A/B/C through the legacy path and
 *     structure tags through the new path
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { generateChestLoot, generateStructureLoot } from '../../world/generation/lootChests';

describe('generateChestLoot — legacy A/B/C tiers', () => {
  it('always returns exactly 27 slots', () => {
    for (const tier of ['A', 'B', 'C'] as const) {
      const slots = generateChestLoot(tier, 12345);
      expect(slots.length).toBe(27);
    }
  });

  it('is deterministic — same (tier, seed) yields the same slot array', () => {
    const a = generateChestLoot('B', 9876);
    const b = generateChestLoot('B', 9876);
    expect(a).toEqual(b);
  });

  it('different seeds yield different layouts', () => {
    const a = generateChestLoot('B', 1);
    const b = generateChestLoot('B', 2);
    // not strictly guaranteed by the contract, but a degenerate hash
    // would surface as identical layouts here
    expect(a).not.toEqual(b);
  });

  it('every non-null slot has positive count', () => {
    for (const tier of ['A', 'B', 'C'] as const) {
      const slots = generateChestLoot(tier, 42);
      for (const s of slots) {
        if (s === null) continue;
        expect(s.count).toBeGreaterThan(0);
        expect(Number.isFinite(s.count)).toBe(true);
      }
    }
  });

  it('legacy tiers always place at least one item', () => {
    // generator targets 3-8 items, so at least 1 non-null slot
    for (const tier of ['A', 'B', 'C'] as const) {
      const slots = generateChestLoot(tier, 7);
      const nonNull = slots.filter((s) => s !== null);
      expect(nonNull.length).toBeGreaterThan(0);
    }
  });
});

describe('generateStructureLoot — village / dungeon / desert_temple / etc', () => {
  it('always returns exactly 27 slots', () => {
    expect(generateStructureLoot('village', 1).length).toBe(27);
    expect(generateStructureLoot('dungeon', 1).length).toBe(27);
  });

  it('is deterministic per (tag, seed)', () => {
    const a = generateStructureLoot('dungeon', 555);
    const b = generateStructureLoot('dungeon', 555);
    expect(a).toEqual(b);
  });

  it('different tags with the same seed yield different layouts', () => {
    const village = generateStructureLoot('village', 100);
    const dungeon = generateStructureLoot('dungeon', 100);
    expect(village).not.toEqual(dungeon);
  });

  it('every non-null slot has positive count', () => {
    const slots = generateStructureLoot('outpost', 314);
    for (const s of slots) {
      if (s === null) continue;
      expect(s.count).toBeGreaterThan(0);
    }
  });

  it('places between 4 and 8 items (3-5 common + 1-2 uncommon + 0-1 rare)', () => {
    // 50% rare drop chance means we sample several seeds
    for (const seed of [1, 2, 3, 4, 5, 100, 999]) {
      const slots = generateStructureLoot('cabin', seed);
      const nonNull = slots.filter((s) => s !== null).length;
      expect(nonNull).toBeGreaterThanOrEqual(4);
      expect(nonNull).toBeLessThanOrEqual(8);
    }
  });
});

describe('generateChestLoot routes structure tags to the new path', () => {
  it('passing a structure tag (e.g. "village") matches generateStructureLoot output', () => {
    const viaLegacy = generateChestLoot('village', 4242);
    const viaStructure = generateStructureLoot('village', 4242);
    expect(viaLegacy).toEqual(viaStructure);
  });
});
