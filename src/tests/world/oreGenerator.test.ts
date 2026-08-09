/**
 * Phase 7.A — coverage for src/world/generation/oreGenerator.ts.
 *
 * Pure noise lookup: per-ore Y range + threshold. The depth bands are
 * the gameplay-load-bearing invariant — diamonds must never spawn
 * above Y 16, gold above Y 30, iron above Y 40, coal above Y 48.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { NoiseGenerator } from '../../core/math/noise';
import { testOre } from '../../world/generation/oreGenerator';
import { BlockType } from '../../world/block/blockType';

const noise = new NoiseGenerator(42);

describe('depth-band invariants (no ore outside its declared Y range)', () => {
  it('diamonds never spawn above Y 16', () => {
    for (let y = 16; y < 60; y++) {
      for (let x = 0; x < 30; x++) {
        for (let z = 0; z < 30; z++) {
          expect(testOre(x, y, z, noise)).not.toBe(BlockType.DIAMOND_ORE);
        }
      }
    }
  });

  it('gold never spawns above Y 30 or below Y 5', () => {
    const sample = (y: number) => {
      for (let x = 0; x < 30; x++) {
        for (let z = 0; z < 30; z++) {
          expect(testOre(x, y, z, noise)).not.toBe(BlockType.GOLD_ORE);
        }
      }
    };
    for (let y = 0; y < 5; y++) sample(y);
    for (let y = 30; y < 50; y++) sample(y);
  });

  it('iron never spawns above Y 40 or below Y 5', () => {
    const sample = (y: number) => {
      for (let x = 0; x < 30; x++) {
        for (let z = 0; z < 30; z++) {
          expect(testOre(x, y, z, noise)).not.toBe(BlockType.IRON_ORE);
        }
      }
    };
    for (let y = 0; y < 5; y++) sample(y);
    for (let y = 40; y < 60; y++) sample(y);
  });

  it('coal never spawns above Y 48', () => {
    for (let y = 48; y < 60; y++) {
      for (let x = 0; x < 30; x++) {
        for (let z = 0; z < 30; z++) {
          expect(testOre(x, y, z, noise)).not.toBe(BlockType.COAL_ORE);
        }
      }
    }
  });
});

describe('determinism + return shape', () => {
  it('returns null for a column above all ore bands', () => {
    expect(testOre(0, 100, 0, noise)).toBeNull();
  });

  it('same noise + coords yields the same ore decision', () => {
    for (let y = 0; y < 20; y++) {
      const a = testOre(7, y, 11, noise);
      const b = testOre(7, y, 11, noise);
      expect(a).toBe(b);
    }
  });

  it('returns one of the four registered ores or null (never bogus type)', () => {
    const valid = new Set([
      BlockType.COAL_ORE,
      BlockType.IRON_ORE,
      BlockType.GOLD_ORE,
      BlockType.DIAMOND_ORE,
      null,
    ]);
    for (let x = 0; x < 20; x++) {
      for (let y = 0; y < 50; y++) {
        for (let z = 0; z < 20; z++) {
          expect(valid.has(testOre(x, y, z, noise))).toBe(true);
        }
      }
    }
  });
});

describe('ore density sanity (full chunk sample at depth)', () => {
  it('produces some diamond ore in the diamond band over a large sample', () => {
    let count = 0;
    for (let x = 0; x < 50; x++) {
      for (let y = 0; y < 16; y++) {
        for (let z = 0; z < 50; z++) {
          if (testOre(x, y, z, noise) === BlockType.DIAMOND_ORE) count++;
        }
      }
    }
    // 50×16×50 = 40,000 samples — diamond is rare (threshold 0.91) but
    // we expect a non-zero count from a properly-seeded noise field.
    expect(count).toBeGreaterThan(0);
  });

  it('produces more coal than diamond at the depths where they overlap', () => {
    let coal = 0,
      diamond = 0;
    for (let x = 0; x < 30; x++) {
      for (let y = 0; y < 16; y++) {
        for (let z = 0; z < 30; z++) {
          const ore = testOre(x, y, z, noise);
          if (ore === BlockType.COAL_ORE) coal++;
          else if (ore === BlockType.DIAMOND_ORE) diamond++;
        }
      }
    }
    // Coal threshold 0.72 is much lower than diamond 0.91 → coal should
    // dominate. Also, coal is checked before diamond in the for-loop,
    // so any cell that qualifies for coal short-circuits.
    expect(coal).toBeGreaterThan(diamond);
  });
});
