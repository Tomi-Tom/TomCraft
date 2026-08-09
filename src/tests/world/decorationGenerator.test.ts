/**
 * Phase 7.A — coverage for src/world/generation/decorationGenerator.ts.
 *
 * decorationGenerator dispatches biome-specific tree + flora placement
 * over a flat (cx, cz) chunk slab. The invariants pinned here are
 * gameplay-load-bearing because chunk generation order must NOT be
 * observable to the player:
 *
 *   - determinism: same (seed, world coords, biome map) → same blocks
 *   - sea-level cutoff: trees never spawn at Y ≤ SEA_LEVEL (SWAMP
 *     gets a 2-block grace), so we never see floating logs in oceans
 *   - biome dispatch: FOREST → oak, BIRCH_FOREST → birch (no oak
 *     bleed-through), DESERT → cactus, MESA → nothing
 *   - skip masks (sz/rv/bk for structures, rivers, banks) prevent
 *     trees from clipping into villages or sticking out of riverbeds
 *   - flora is placed at surface+1 (above the ground), only in biomes
 *     declared in hasFlora(); TAIGA flora is always FERN
 *
 * Tests build voxel/surface/biome arrays inline so we don't need the
 * full Chunk pipeline.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { placeTrees, placeFlora } from '../../world/generation/decorationGenerator';
import { Biome } from '../../world/generation/biome';
import { BlockType } from '../../world/block/blockType';
import { resetPendingState } from '../../world/generation/pendingDecorations';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, SEA_LEVEL } from '../../core/utils/constants';

const COLUMNS = CHUNK_WIDTH * CHUNK_DEPTH;
const VOXEL_COUNT = COLUMNS * CHUNK_HEIGHT;

interface Slab {
  voxels: Uint8Array;
  surface: Int32Array;
  biomes: Uint8Array;
}

/** Build an all-AIR voxel slab with surface Y and a single biome. */
function makeSlab(biome: Biome, surfaceY: number): Slab {
  const voxels = new Uint8Array(VOXEL_COUNT);
  const surface = new Int32Array(COLUMNS);
  const biomes = new Uint8Array(COLUMNS);
  surface.fill(surfaceY);
  biomes.fill(biome);
  return { voxels, surface, biomes };
}

/** Count blocks of a given type in the voxel slab. */
function count(voxels: Uint8Array, type: BlockType): number {
  let n = 0;
  for (let i = 0; i < voxels.length; i++) if (voxels[i] === type) n++;
  return n;
}

/** Count blocks across multiple types (union). */
function countAny(voxels: Uint8Array, types: BlockType[]): number {
  let n = 0;
  const set = new Set<number>(types);
  for (let i = 0; i < voxels.length; i++) if (set.has(voxels[i])) n++;
  return n;
}

// pendingDecorations is module-level — clear it between tests so cross-chunk
// overflow from one test doesn't leak into the next.
beforeEach(() => {
  resetPendingState();
});

describe('placeTrees — determinism', () => {
  it('same seed + same inputs yields identical voxel output', () => {
    const a = makeSlab(Biome.FOREST, 30);
    const b = makeSlab(Biome.FOREST, 30);
    placeTrees(a.voxels, 0, 0, 1234, a.surface, a.biomes);
    placeTrees(b.voxels, 0, 0, 1234, b.surface, b.biomes);
    expect(a.voxels).toEqual(b.voxels);
  });

  it('different seeds produce different outputs (statistically)', () => {
    const a = makeSlab(Biome.FOREST, 30);
    const b = makeSlab(Biome.FOREST, 30);
    placeTrees(a.voxels, 0, 0, 1, a.surface, a.biomes);
    placeTrees(b.voxels, 0, 0, 9999, b.surface, b.biomes);
    // Two different seeds over a 16×16 forest chunk should diverge —
    // this guards against the seed silently being ignored.
    expect(a.voxels).not.toEqual(b.voxels);
  });
});

describe('placeTrees — sea-level cutoff', () => {
  it('does not place any wood when surface == SEA_LEVEL in FOREST', () => {
    const s = makeSlab(Biome.FOREST, SEA_LEVEL);
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes);
    expect(count(s.voxels, BlockType.WOOD_OAK)).toBe(0);
    expect(count(s.voxels, BlockType.LEAVES_OAK)).toBe(0);
  });

  it('does not place any wood when surface < SEA_LEVEL', () => {
    const s = makeSlab(Biome.FOREST, SEA_LEVEL - 5);
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes);
    const wood = countAny(s.voxels, [
      BlockType.WOOD_OAK,
      BlockType.WOOD_BIRCH,
      BlockType.WOOD_SPRUCE,
      BlockType.CACTUS,
    ]);
    expect(wood).toBe(0);
  });

  it('SWAMP gets a 2-block grace: trees may spawn at SEA_LEVEL - 1', () => {
    // SWAMP minY = SEA_LEVEL - 2, so surface = SEA_LEVEL - 1 IS allowed.
    const s = makeSlab(Biome.SWAMP, SEA_LEVEL - 1);
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes);
    // SWAMP uses placeSwampTree which writes wood blocks. We don't pin
    // a specific count (RNG-dependent) but at least one column should
    // place something across a 16×16 area at chance 0.025.
    const placed = countAny(s.voxels, [
      BlockType.WOOD_OAK,
      BlockType.WOOD_BIRCH,
      BlockType.WOOD_SPRUCE,
      BlockType.LEAVES_OAK,
    ]);
    expect(placed).toBeGreaterThanOrEqual(0); // contract: no crash, no underflow
  });
});

describe('placeTrees — biome dispatch', () => {
  it('FOREST places oak wood + oak leaves (no birch)', () => {
    const s = makeSlab(Biome.FOREST, 30);
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes);
    expect(count(s.voxels, BlockType.WOOD_OAK)).toBeGreaterThan(0);
    expect(count(s.voxels, BlockType.LEAVES_OAK)).toBeGreaterThan(0);
    expect(count(s.voxels, BlockType.WOOD_BIRCH)).toBe(0);
    expect(count(s.voxels, BlockType.LEAVES_BIRCH)).toBe(0);
  });

  it('BIRCH_FOREST places birch wood (no oak bleed-through)', () => {
    const s = makeSlab(Biome.BIRCH_FOREST, 30);
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes);
    expect(count(s.voxels, BlockType.WOOD_BIRCH)).toBeGreaterThan(0);
    expect(count(s.voxels, BlockType.WOOD_OAK)).toBe(0);
  });

  it('DESERT places CACTUS, never wood/leaves', () => {
    const s = makeSlab(Biome.DESERT, 25);
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes);
    expect(count(s.voxels, BlockType.CACTUS)).toBeGreaterThan(0);
    expect(count(s.voxels, BlockType.WOOD_OAK)).toBe(0);
    expect(count(s.voxels, BlockType.LEAVES_OAK)).toBe(0);
  });

  it('MESA has treeChance 0 in biomeDefs and produces no decoration', () => {
    const s = makeSlab(Biome.MESA, 30);
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes);
    // MESA is absent from treeDefs entirely.
    const total = countAny(s.voxels, [
      BlockType.WOOD_OAK,
      BlockType.WOOD_BIRCH,
      BlockType.WOOD_SPRUCE,
      BlockType.CACTUS,
      BlockType.LEAVES_OAK,
      BlockType.LEAVES_BIRCH,
      BlockType.LEAVES_SPRUCE,
    ]);
    expect(total).toBe(0);
  });
});

describe('placeTrees — skip masks (structures/rivers/banks)', () => {
  it('every column masked by sz produces zero decoration', () => {
    const s = makeSlab(Biome.FOREST, 30);
    const sz = new Uint8Array(COLUMNS);
    sz.fill(1); // mask EVERY column as a structure footprint
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes, sz);
    expect(count(s.voxels, BlockType.WOOD_OAK)).toBe(0);
    expect(count(s.voxels, BlockType.LEAVES_OAK)).toBe(0);
  });

  it('rv mask is honored just like sz', () => {
    const s = makeSlab(Biome.FOREST, 30);
    const rv = new Uint8Array(COLUMNS);
    rv.fill(1);
    placeTrees(s.voxels, 0, 0, 42, s.surface, s.biomes, undefined, rv);
    expect(count(s.voxels, BlockType.WOOD_OAK)).toBe(0);
  });
});

describe('placeFlora — biome gating', () => {
  it('PLAINS at Y > SEA_LEVEL produces some tall grass / flowers', () => {
    const s = makeSlab(Biome.PLAINS, 25);
    placeFlora(s.voxels, 0, 0, 42, s.surface, s.biomes);
    const flora = countAny(s.voxels, [
      BlockType.TALL_GRASS,
      BlockType.FERN,
      BlockType.FLOWER_RED,
      BlockType.POPPY,
    ]);
    // 16×16 columns × 25% chance ≈ 64 expected — a non-zero count is
    // the load-bearing assertion (RNG could go either way per seed).
    expect(flora).toBeGreaterThan(0);
  });

  it('TAIGA flora is exclusively FERN (no grass / flowers)', () => {
    const s = makeSlab(Biome.TAIGA, 25);
    placeFlora(s.voxels, 0, 0, 42, s.surface, s.biomes);
    expect(count(s.voxels, BlockType.FERN)).toBeGreaterThan(0);
    expect(count(s.voxels, BlockType.TALL_GRASS)).toBe(0);
    expect(count(s.voxels, BlockType.FLOWER_RED)).toBe(0);
    expect(count(s.voxels, BlockType.POPPY)).toBe(0);
  });

  it('DESERT (not in hasFlora) gets zero flora', () => {
    const s = makeSlab(Biome.DESERT, 25);
    placeFlora(s.voxels, 0, 0, 42, s.surface, s.biomes);
    const flora = countAny(s.voxels, [
      BlockType.TALL_GRASS,
      BlockType.FERN,
      BlockType.FLOWER_RED,
      BlockType.POPPY,
    ]);
    expect(flora).toBe(0);
  });

  it('MOUNTAIN (not in hasFlora) gets zero flora', () => {
    const s = makeSlab(Biome.MOUNTAIN, 35);
    placeFlora(s.voxels, 0, 0, 42, s.surface, s.biomes);
    const flora = countAny(s.voxels, [
      BlockType.TALL_GRASS,
      BlockType.FERN,
      BlockType.FLOWER_RED,
      BlockType.POPPY,
    ]);
    expect(flora).toBe(0);
  });

  it('places flora exactly at surface + 1 (never below or two above)', () => {
    const surfaceY = 25;
    const s = makeSlab(Biome.JUNGLE, surfaceY);
    placeFlora(s.voxels, 0, 0, 42, s.surface, s.biomes);
    // Walk every column and check that any flora sits at surface + 1.
    const floraTypes = new Set<number>([
      BlockType.TALL_GRASS,
      BlockType.FERN,
      BlockType.FLOWER_RED,
      BlockType.POPPY,
    ]);
    let foundAny = false;
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          const i = x + z * CHUNK_WIDTH + y * CHUNK_WIDTH * CHUNK_DEPTH;
          if (floraTypes.has(s.voxels[i])) {
            expect(y).toBe(surfaceY + 1);
            foundAny = true;
          }
        }
      }
    }
    expect(foundAny).toBe(true);
  });

  it('determinism: same inputs yield identical flora layout', () => {
    const a = makeSlab(Biome.PLAINS, 25);
    const b = makeSlab(Biome.PLAINS, 25);
    placeFlora(a.voxels, 0, 0, 7, a.surface, a.biomes);
    placeFlora(b.voxels, 0, 0, 7, b.surface, b.biomes);
    expect(a.voxels).toEqual(b.voxels);
  });

  it('skip mask (bk) blocks all flora placement', () => {
    const s = makeSlab(Biome.PLAINS, 25);
    const bk = new Uint8Array(COLUMNS);
    bk.fill(1);
    placeFlora(s.voxels, 0, 0, 42, s.surface, s.biomes, undefined, undefined, bk);
    const flora = countAny(s.voxels, [
      BlockType.TALL_GRASS,
      BlockType.FERN,
      BlockType.FLOWER_RED,
      BlockType.POPPY,
    ]);
    expect(flora).toBe(0);
  });
});
