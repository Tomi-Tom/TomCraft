/**
 * Phase 7.A — coverage for src/world/generation/structureLookup.ts.
 *
 * Pin the load-bearing invariants of the biome → blueprint dispatcher:
 *   - getBlueprint returns a non-empty array for every known biome at
 *     every level A/B/C (except MUSHROOM, which returns [] for B/C and
 *     also for A when the high byte of the hash is >= 12)
 *   - the level-A ruined-portal short-circuit: when ((hash >>> 8) & 0xff) < 12
 *     the dispatcher returns a buildRuinedPortal payload regardless of biome
 *   - the dispatcher is deterministic in the (biome, level, hash) triple
 *   - getStructureSize returns the documented dimensions per (biome, level)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { getBlueprint, getStructureSize } from '../../world/generation/structureLookup';
import { Biome } from '../../world/generation/biome';

// Hash with high byte >= 12 — disables the level-A ruined-portal short-circuit
// so we exercise the biome-specific A blueprint.
const HASH_NO_PORTAL = 0xff00;
// Hash with high byte < 12 — forces the level-A ruined-portal branch.
const HASH_PORTAL = 0x0005;

const BIOMES_WITH_BLUEPRINTS: Biome[] = [
  Biome.PLAINS,
  Biome.FOREST,
  Biome.BIRCH_FOREST,
  Biome.JUNGLE,
  Biome.TAIGA,
  Biome.SNOW,
  Biome.DESERT,
  Biome.MESA,
  Biome.MOUNTAIN,
  Biome.SWAMP,
  Biome.SAVANNA,
];

describe('getBlueprint — biome dispatcher', () => {
  it('returns a non-empty blueprint for every known biome at every level', () => {
    for (const biome of BIOMES_WITH_BLUEPRINTS) {
      for (const level of ['A', 'B', 'C'] as const) {
        const blocks = getBlueprint(biome, level, HASH_NO_PORTAL);
        expect(blocks.length).toBeGreaterThan(0);
      }
    }
  });

  it('is deterministic — same (biome, level, hash) → same blocks', () => {
    for (const biome of BIOMES_WITH_BLUEPRINTS) {
      for (const level of ['A', 'B', 'C'] as const) {
        const a = getBlueprint(biome, level, HASH_NO_PORTAL);
        const b = getBlueprint(biome, level, HASH_NO_PORTAL);
        expect(a).toEqual(b);
      }
    }
  });

  it('different hashes can yield different A blueprints (forest A picks witch hut vs lumber camp)', () => {
    // Forest A picks witch hut when (hash & 0x4) !== 0, lumber camp otherwise.
    // High byte stays >= 12 to skip the ruined-portal short-circuit.
    const witchHash = 0xff04; // bit 2 set
    const lumberHash = 0xff00; // bit 2 clear
    const witch = getBlueprint(Biome.FOREST, 'A', witchHash);
    const lumber = getBlueprint(Biome.FOREST, 'A', lumberHash);
    expect(witch).not.toEqual(lumber);
  });
});

describe('getBlueprint — MUSHROOM biome', () => {
  it('returns [] at level B for MUSHROOM (no village mapping)', () => {
    expect(getBlueprint(Biome.MUSHROOM, 'B', HASH_NO_PORTAL)).toEqual([]);
  });

  it('returns [] at level C for MUSHROOM (no village mapping)', () => {
    expect(getBlueprint(Biome.MUSHROOM, 'C', HASH_NO_PORTAL)).toEqual([]);
  });

  it('returns [] at level A for MUSHROOM when the ruined-portal short-circuit is skipped', () => {
    // High byte >= 12 disables the ruined-portal branch, so MUSHROOM A is empty.
    expect(getBlueprint(Biome.MUSHROOM, 'A', HASH_NO_PORTAL)).toEqual([]);
  });
});

describe('getBlueprint — level-A ruined-portal short-circuit', () => {
  it('returns a non-empty ruined-portal blueprint at level A when (hash >>> 8) & 0xff < 12, even for MUSHROOM', () => {
    const blocks = getBlueprint(Biome.MUSHROOM, 'A', HASH_PORTAL);
    expect(blocks.length).toBeGreaterThan(0);
  });

  it('the level-A short-circuit overrides the biome-specific A blueprint', () => {
    // For PLAINS the biome A is buildWell. With HASH_PORTAL the dispatcher
    // must return the ruined-portal payload, not the well payload.
    const portalA = getBlueprint(Biome.PLAINS, 'A', HASH_PORTAL);
    const wellA = getBlueprint(Biome.PLAINS, 'A', HASH_NO_PORTAL);
    expect(portalA).not.toEqual(wellA);
    expect(portalA.length).toBeGreaterThan(0);
  });

  it('only the A level is short-circuited — B and C still use the biome dispatcher even when the high byte is small', () => {
    // PLAINS B with HASH_PORTAL must be a real B blueprint (non-empty),
    // not the ruined portal.
    const plainsB = getBlueprint(Biome.PLAINS, 'B', HASH_PORTAL);
    const plainsC = getBlueprint(Biome.PLAINS, 'C', HASH_PORTAL);
    expect(plainsB.length).toBeGreaterThan(0);
    expect(plainsC.length).toBeGreaterThan(0);
  });
});

describe('getStructureSize', () => {
  it('returns [5, 5] for level A regardless of biome', () => {
    for (const biome of [...BIOMES_WITH_BLUEPRINTS, Biome.MUSHROOM]) {
      expect(getStructureSize(biome, 'A')).toEqual([5, 5]);
    }
  });

  it('returns [10, 10] for DESERT B and [8, 8] for every other biome at level B', () => {
    expect(getStructureSize(Biome.DESERT, 'B')).toEqual([10, 10]);
    for (const biome of BIOMES_WITH_BLUEPRINTS) {
      if (biome === Biome.DESERT) continue;
      expect(getStructureSize(biome, 'B')).toEqual([8, 8]);
    }
  });

  it('returns the documented per-biome dimensions at level C', () => {
    expect(getStructureSize(Biome.SNOW, 'C')).toEqual([28, 28]);
    expect(getStructureSize(Biome.DESERT, 'C')).toEqual([24, 24]);
    expect(getStructureSize(Biome.MESA, 'C')).toEqual([20, 20]);
    expect(getStructureSize(Biome.MOUNTAIN, 'C')).toEqual([24, 24]);
    expect(getStructureSize(Biome.FOREST, 'C')).toEqual([24, 24]);
    expect(getStructureSize(Biome.BIRCH_FOREST, 'C')).toEqual([24, 24]);
    expect(getStructureSize(Biome.TAIGA, 'C')).toEqual([24, 24]);
  });

  it('falls back to [32, 32] for any C-level biome without a specific override (PLAINS, JUNGLE, SWAMP, SAVANNA, MUSHROOM)', () => {
    for (const biome of [Biome.PLAINS, Biome.JUNGLE, Biome.SWAMP, Biome.SAVANNA, Biome.MUSHROOM]) {
      expect(getStructureSize(biome, 'C')).toEqual([32, 32]);
    }
  });

  it('always returns positive, finite, equal width and height', () => {
    for (const biome of [...BIOMES_WITH_BLUEPRINTS, Biome.MUSHROOM]) {
      for (const level of ['A', 'B', 'C'] as const) {
        const [w, h] = getStructureSize(biome, level);
        expect(w).toBeGreaterThan(0);
        expect(h).toBeGreaterThan(0);
        expect(Number.isFinite(w)).toBe(true);
        expect(Number.isFinite(h)).toBe(true);
        expect(w).toEqual(h);
      }
    }
  });
});
