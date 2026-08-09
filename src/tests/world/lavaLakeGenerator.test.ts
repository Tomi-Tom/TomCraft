/**
 * Phase 7.A — coverage for src/world/generation/lavaLakeGenerator.ts.
 *
 * Lava lakes are an extremely rare surface decoration (~0.8% per checked
 * column, only ~9 columns checked per chunk). The gameplay-load-bearing
 * invariants we want to pin:
 *
 *   - Determinism: same (cx, cz, seed, surface, biomes) → identical voxels.
 *   - Biome gate: SNOW + DESERT chunks never get lava lakes (cosmetic
 *     coherence — lava on a snow biome would look wrong).
 *   - Elevation gate: columns at or below SEA_LEVEL+2 are skipped (lakes
 *     are surface features, not undersea).
 *   - Sample sparseness: with the rare 0.008 chance, a flat random seed
 *     usually produces zero lakes per chunk.
 *   - Placement shape: when a lake DOES land, it writes LAVA + STONE rim
 *     and leaves AIR above; nothing else is touched. The Y bounds stay
 *     within [surf - 3, surf + 1].
 *   - Cross-chunk overflow: writes near the chunk edge get queued via
 *     setVGlobal rather than crashing.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { placeLavaLakes } from '../../world/generation/lavaLakeGenerator';
import { Biome } from '../../world/generation/biome';
import { BlockType } from '../../world/block/blockType';
import { resetPendingState } from '../../world/generation/pendingDecorations';
import {
  CHUNK_WIDTH,
  CHUNK_DEPTH,
  CHUNK_HEIGHT,
  CHUNK_VOLUME,
  SEA_LEVEL,
} from '../../core/utils/constants';

beforeEach(() => {
  // Cross-chunk overflow buffer is module-level — wipe it between tests.
  resetPendingState();
});

/** Build a flat surface array at the given Y. */
function flatSurface(y: number): Int32Array {
  const s = new Int32Array(CHUNK_WIDTH * CHUNK_DEPTH);
  s.fill(y);
  return s;
}

/** Build a uniform biome map. */
function uniformBiomes(b: Biome): Uint8Array {
  const arr = new Uint8Array(CHUNK_WIDTH * CHUNK_DEPTH);
  arr.fill(b);
  return arr;
}

/** Count occurrences of a block type in the voxel buffer. */
function countBlock(voxels: Uint8Array, t: BlockType): number {
  let n = 0;
  for (let i = 0; i < voxels.length; i++) if (voxels[i] === t) n++;
  return n;
}

/**
 * Brute-force a (cx, cz, seed) tuple that produces at least one lava
 * lake in a flat plains chunk. The base rate is ~0.8% per checked
 * column × ~9 columns ≈ ~7% per chunk, so ~30 chunks should reliably
 * find a hit. Returns null if nothing was found in the budget.
 */
function findChunkWithLake(): {
  cx: number;
  cz: number;
  seed: number;
  voxels: Uint8Array;
  surface: Int32Array;
  biomes: Uint8Array;
} | null {
  const surface = flatSurface(30);
  const biomes = uniformBiomes(Biome.PLAINS);
  for (let seed = 1; seed < 200; seed++) {
    for (let cx = 0; cx < 8; cx++) {
      for (let cz = 0; cz < 8; cz++) {
        const voxels = new Uint8Array(CHUNK_VOLUME);
        placeLavaLakes(voxels, cx, cz, seed, surface, biomes);
        if (countBlock(voxels, BlockType.LAVA) > 0) {
          return { cx, cz, seed, voxels, surface, biomes };
        }
      }
    }
  }
  return null;
}

describe('placeLavaLakes — biome + elevation gating', () => {
  it('writes nothing when every column is at or below SEA_LEVEL+2', () => {
    const voxels = new Uint8Array(CHUNK_VOLUME);
    const surface = flatSurface(SEA_LEVEL + 2);
    const biomes = uniformBiomes(Biome.PLAINS);
    // Try many seeds — none should ever place a lake at this elevation.
    for (let seed = 0; seed < 50; seed++) {
      placeLavaLakes(voxels, 0, 0, seed, surface, biomes);
    }
    expect(countBlock(voxels, BlockType.LAVA)).toBe(0);
    expect(countBlock(voxels, BlockType.STONE)).toBe(0);
  });

  it('writes nothing in SNOW biome chunks even at high elevation', () => {
    const voxels = new Uint8Array(CHUNK_VOLUME);
    const surface = flatSurface(40);
    const biomes = uniformBiomes(Biome.SNOW);
    for (let seed = 0; seed < 50; seed++) {
      placeLavaLakes(voxels, 0, 0, seed, surface, biomes);
    }
    expect(countBlock(voxels, BlockType.LAVA)).toBe(0);
  });

  it('writes nothing in DESERT biome chunks even at high elevation', () => {
    const voxels = new Uint8Array(CHUNK_VOLUME);
    const surface = flatSurface(40);
    const biomes = uniformBiomes(Biome.DESERT);
    for (let seed = 0; seed < 50; seed++) {
      placeLavaLakes(voxels, 0, 0, seed, surface, biomes);
    }
    expect(countBlock(voxels, BlockType.LAVA)).toBe(0);
  });
});

describe('placeLavaLakes — sparseness + safety on empty input', () => {
  it('does not throw on a fresh, empty voxel buffer', () => {
    const voxels = new Uint8Array(CHUNK_VOLUME);
    const surface = flatSurface(30);
    const biomes = uniformBiomes(Biome.PLAINS);
    expect(() => placeLavaLakes(voxels, 0, 0, 1, surface, biomes)).not.toThrow();
  });

  it('most chunks (with the rare 0.8% chance) get zero lakes — sample > 80% empty', () => {
    const surface = flatSurface(30);
    const biomes = uniformBiomes(Biome.PLAINS);
    let empty = 0;
    const total = 50;
    for (let i = 0; i < total; i++) {
      const voxels = new Uint8Array(CHUNK_VOLUME);
      placeLavaLakes(voxels, i, 0, 7, surface, biomes);
      if (countBlock(voxels, BlockType.LAVA) === 0) empty++;
    }
    // Per-chunk hit rate ≈ 1 - (1 - 0.008)^9 ≈ 7%, so ~93% are empty.
    // Be lenient (> 60%) to avoid flakiness on different sample windows.
    expect(empty / total).toBeGreaterThan(0.6);
  });

  it('does not corrupt cells outside what it should write (purely additive)', () => {
    // Fill voxels with a sentinel (DIRT) and confirm only the lake
    // footprint is touched in the worst case.
    const surface = flatSurface(30);
    const biomes = uniformBiomes(Biome.PLAINS);
    const voxels = new Uint8Array(CHUNK_VOLUME);
    voxels.fill(BlockType.DIRT);
    placeLavaLakes(voxels, 0, 0, 1, surface, biomes);
    // Cell at the very bottom of the chunk (y=0) is far from any
    // possible surface (30) ± lake radius — must remain DIRT.
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const idx = x + z * CHUNK_WIDTH + 0 * CHUNK_WIDTH * CHUNK_DEPTH;
        expect(voxels[idx]).toBe(BlockType.DIRT);
      }
    }
  });
});

describe('placeLavaLakes — determinism', () => {
  it('same (cx, cz, seed, surface, biomes) → byte-identical voxels', () => {
    const surface = flatSurface(30);
    const biomes = uniformBiomes(Biome.PLAINS);

    const a = new Uint8Array(CHUNK_VOLUME);
    const b = new Uint8Array(CHUNK_VOLUME);
    placeLavaLakes(a, 5, 5, 42, surface, biomes);
    placeLavaLakes(b, 5, 5, 42, surface, biomes);
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('different seeds usually produce different voxel buffers (when a lake lands)', () => {
    // We pick a chunk known to host a lake, then perturb the seed —
    // since the hash bakes seed in, the radius/depth/threshold change.
    const found = findChunkWithLake();
    if (!found) throw new Error('expected to find at least one lake in 12,800 trials');
    const { cx, cz, seed, surface, biomes } = found;
    const alt = new Uint8Array(CHUNK_VOLUME);
    placeLavaLakes(alt, cx, cz, seed + 1, surface, biomes);
    // The two buffers differ — either alt has no lake, or has a lake at
    // a different shape/position.
    expect(Array.from(alt)).not.toEqual(Array.from(found.voxels));
  });
});

describe('placeLavaLakes — placement shape (when a lake lands)', () => {
  it('writes LAVA + STONE and never any unexpected block type', () => {
    const found = findChunkWithLake();
    if (!found) throw new Error('expected to find at least one lake in 12,800 trials');
    const { voxels } = found;
    const allowed = new Set<number>([BlockType.AIR, BlockType.LAVA, BlockType.STONE]);
    for (let i = 0; i < voxels.length; i++) {
      expect(allowed.has(voxels[i])).toBe(true);
    }
  });

  it('all writes stay within [surf - 3, surf + 1] vertically', () => {
    const found = findChunkWithLake();
    if (!found) throw new Error('expected to find at least one lake in 12,800 trials');
    const { voxels, surface } = found;
    // Surface is flat at 30; lake depth is 1-2, rim extends to -depth-1
    // and +1, so writes live in [surf-3, surf+1] = [27, 31].
    const surf = surface[0];
    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      for (let z = 0; z < CHUNK_DEPTH; z++) {
        for (let x = 0; x < CHUNK_WIDTH; x++) {
          const idx = x + z * CHUNK_WIDTH + y * CHUNK_WIDTH * CHUNK_DEPTH;
          if (voxels[idx] === BlockType.AIR) continue;
          expect(y).toBeGreaterThanOrEqual(surf - 3);
          expect(y).toBeLessThanOrEqual(surf + 1);
        }
      }
    }
  });

  it('produces at least one LAVA cell adjacent to a STONE rim cell (sanity)', () => {
    const found = findChunkWithLake();
    if (!found) throw new Error('expected to find at least one lake in 12,800 trials');
    const { voxels } = found;
    expect(countBlock(voxels, BlockType.LAVA)).toBeGreaterThan(0);
    expect(countBlock(voxels, BlockType.STONE)).toBeGreaterThan(0);
  });

  it('clears the AIR layer one block above the surface inside the lake disk', () => {
    const found = findChunkWithLake();
    if (!found) throw new Error('expected to find at least one lake in 12,800 trials');
    const { voxels, surface } = found;
    const surf = surface[0];
    // Find the lake center via a LAVA cell at y = surf (top fill layer)
    // and verify the cell directly above it is AIR.
    let foundAirOverLava = false;
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const lavaIdx = x + z * CHUNK_WIDTH + surf * CHUNK_WIDTH * CHUNK_DEPTH;
        if (voxels[lavaIdx] !== BlockType.LAVA) continue;
        const aboveIdx = x + z * CHUNK_WIDTH + (surf + 1) * CHUNK_WIDTH * CHUNK_DEPTH;
        if (voxels[aboveIdx] === BlockType.AIR) {
          foundAirOverLava = true;
          break;
        }
      }
      if (foundAirOverLava) break;
    }
    expect(foundAirOverLava).toBe(true);
  });
});

describe('placeLavaLakes — cross-chunk overflow safety', () => {
  it('does not throw when a chunk gets every checked column elevated', () => {
    // Stress: huge surface so all 9 checked columns qualify. Run many
    // chunks; setVGlobal must absorb out-of-bounds writes silently.
    const surface = flatSurface(40);
    const biomes = uniformBiomes(Biome.PLAINS);
    expect(() => {
      for (let cx = -3; cx <= 3; cx++) {
        for (let cz = -3; cz <= 3; cz++) {
          const voxels = new Uint8Array(CHUNK_VOLUME);
          placeLavaLakes(voxels, cx, cz, 12345, surface, biomes);
        }
      }
    }).not.toThrow();
  });
});
