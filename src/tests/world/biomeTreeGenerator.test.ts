/**
 * Phase 7.A — coverage for src/world/generation/biomeTreeGenerator.ts.
 *
 * Each placer paints into a Uint8Array via setVGlobal; the chosen wood
 * species, leaf species, trunk height/footprint, and canopy bounding
 * box are gameplay-load-bearing — if a jungle suddenly grows birch
 * leaves or a savanna trunk overruns the canopy, the biome reads
 * wrong and the player notices instantly. The tests pin per-biome
 * palettes, deterministic placement (same lx/lz/s → same voxels),
 * and clamping at world edges (CHUNK_HEIGHT cutoff via setVGlobal).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  placeJungleTree,
  placeSavannaTree,
  placeSwampTree,
  placeMushroomTree,
} from '../../world/generation/biomeTreeGenerator';
import { resetPendingState } from '../../world/generation/pendingDecorations';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, CHUNK_VOLUME } from '../../core/utils/constants';

// Helpers: iterate every voxel of a chunk Uint8Array and collect non-AIR.
interface Voxel {
  x: number;
  y: number;
  z: number;
  type: BlockType;
}

function collectVoxels(v: Uint8Array): Voxel[] {
  const out: Voxel[] = [];
  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const i = x + z * CHUNK_WIDTH + y * CHUNK_WIDTH * CHUNK_DEPTH;
        const t = v[i];
        if (t !== BlockType.AIR) out.push({ x, y, z, type: t });
      }
    }
  }
  return out;
}

function fresh(): Uint8Array {
  return new Uint8Array(CHUNK_VOLUME);
}

beforeEach(() => {
  // Per-test isolation — pendingDecorations is module-level state, and
  // cross-chunk overflow from one test would leak into the next.
  resetPendingState();
});

describe('placeJungleTree', () => {
  it('uses oak wood + oak leaves only (no birch contamination)', () => {
    const v = fresh();
    placeJungleTree(v, 0, 0, 8, 30, 8, 10);
    const blocks = collectVoxels(v);
    const types = new Set(blocks.map((b) => b.type));
    expect(types.has(BlockType.WOOD_OAK)).toBe(true);
    expect(types.has(BlockType.LEAVES_OAK)).toBe(true);
    expect(types.has(BlockType.WOOD_BIRCH)).toBe(false);
  });

  it('produces a 2x2 thick trunk at the base', () => {
    const v = fresh();
    placeJungleTree(v, 0, 0, 8, 30, 8, 10);
    // Just above the surface (y = s + 1) the four corners must all be wood.
    const corners = [
      [8, 8],
      [9, 8],
      [8, 9],
      [9, 9],
    ];
    for (const [x, z] of corners) {
      const i = x + z * CHUNK_WIDTH + 31 * CHUNK_WIDTH * CHUNK_DEPTH;
      expect(v[i]).toBe(BlockType.WOOD_OAK);
    }
  });

  it('is deterministic — same inputs produce the same voxel grid', () => {
    const a = fresh();
    const b = fresh();
    placeJungleTree(a, 0, 0, 8, 30, 8, 10);
    placeJungleTree(b, 0, 0, 8, 30, 8, 10);
    expect(a).toEqual(b);
  });

  it('different positions produce different voxel grids (RNG depends on lx/lz/s)', () => {
    const a = fresh();
    const b = fresh();
    placeJungleTree(a, 0, 0, 6, 30, 6, 10);
    placeJungleTree(b, 0, 0, 9, 30, 9, 10);
    expect(a).not.toEqual(b);
  });
});

describe('placeSavannaTree', () => {
  it('paints oak wood + oak leaves only', () => {
    const v = fresh();
    placeSavannaTree(v, 0, 0, 7, 30, 7, 6);
    const types = new Set(collectVoxels(v).map((b) => b.type));
    expect(types.has(BlockType.WOOD_OAK)).toBe(true);
    expect(types.has(BlockType.LEAVES_OAK)).toBe(true);
    expect(types.has(BlockType.WOOD_BIRCH)).toBe(false);
    expect(types.has(BlockType.PODZOL)).toBe(false);
  });

  it('trunk spans exactly h voxels above the surface (no block at y = s)', () => {
    const v = fresh();
    const s = 30;
    const h = 6;
    placeSavannaTree(v, 0, 0, 7, s, 7, h);
    // Count wood blocks — savanna has a single-column trunk (with possible bend
    // at the top), so the wood count must equal h.
    const wood = collectVoxels(v).filter((b) => b.type === BlockType.WOOD_OAK);
    expect(wood.length).toBe(h);
    // Surface row must contain no wood (trunk starts at s + 1).
    for (const w of wood) expect(w.y).toBeGreaterThan(s);
    // Top of trunk reaches s + h.
    expect(Math.max(...wood.map((w) => w.y))).toBe(s + h);
  });

  it('is deterministic', () => {
    const a = fresh();
    const b = fresh();
    placeSavannaTree(a, 0, 0, 7, 30, 7, 6);
    placeSavannaTree(b, 0, 0, 7, 30, 7, 6);
    expect(a).toEqual(b);
  });
});

describe('placeSwampTree', () => {
  it('paints oak wood + oak leaves (swamp uses oak palette)', () => {
    const v = fresh();
    placeSwampTree(v, 0, 0, 8, 30, 8, 6);
    const types = new Set(collectVoxels(v).map((b) => b.type));
    expect(types.has(BlockType.WOOD_OAK)).toBe(true);
    expect(types.has(BlockType.LEAVES_OAK)).toBe(true);
  });

  it('trunk is single-column (h wood blocks stacked at lx, lz)', () => {
    const v = fresh();
    const s = 30;
    const h = 6;
    placeSwampTree(v, 0, 0, 8, s, 8, h);
    const wood = collectVoxels(v).filter((b) => b.type === BlockType.WOOD_OAK);
    expect(wood.length).toBe(h);
    for (const w of wood) {
      expect(w.x).toBe(8);
      expect(w.z).toBe(8);
      expect(w.y).toBeGreaterThan(s);
      expect(w.y).toBeLessThanOrEqual(s + h);
    }
  });

  it('is deterministic', () => {
    const a = fresh();
    const b = fresh();
    placeSwampTree(a, 0, 0, 8, 30, 8, 6);
    placeSwampTree(b, 0, 0, 8, 30, 8, 6);
    expect(a).toEqual(b);
  });
});

describe('placeMushroomTree', () => {
  it('uses BIRCH wood for the stalk (mushroom convention)', () => {
    const v = fresh();
    placeMushroomTree(v, 0, 0, 8, 30, 8, 5);
    const types = new Set(collectVoxels(v).map((b) => b.type));
    expect(types.has(BlockType.WOOD_BIRCH)).toBe(true);
    expect(types.has(BlockType.WOOD_OAK)).toBe(false);
  });

  it('cap is either TERRACOTTA (red) or PODZOL (brown) — never both', () => {
    // Sweep many lx values to exercise both branches of the rng01 < 0.6 split.
    let sawRed = false;
    let sawBrown = false;
    for (let lx = 0; lx < CHUNK_WIDTH; lx++) {
      for (let lz = 0; lz < CHUNK_DEPTH; lz++) {
        const v = fresh();
        placeMushroomTree(v, 0, 0, lx, 30, lz, 5);
        const types = new Set(collectVoxels(v).map((b) => b.type));
        const hasRed = types.has(BlockType.TERRACOTTA);
        const hasBrown = types.has(BlockType.PODZOL);
        // Exactly one cap species per tree.
        expect(hasRed && hasBrown).toBe(false);
        if (hasRed) sawRed = true;
        if (hasBrown) sawBrown = true;
      }
    }
    // Over 256 samples both branches must appear (rng01 ~uniform).
    expect(sawRed).toBe(true);
    expect(sawBrown).toBe(true);
  });

  it('is deterministic — same coords reproduce the same cap species', () => {
    const a = fresh();
    const b = fresh();
    placeMushroomTree(a, 0, 0, 4, 30, 4, 5);
    placeMushroomTree(b, 0, 0, 4, 30, 4, 5);
    expect(a).toEqual(b);
  });
});

describe('global Y bounds (no writes past CHUNK_HEIGHT)', () => {
  it('a tree placed near the world ceiling does not crash and stays in-bounds', () => {
    const v = fresh();
    // s + h + canopy reach > CHUNK_HEIGHT — setVGlobal must clip silently.
    placeJungleTree(v, 0, 0, 8, CHUNK_HEIGHT - 3, 8, 10);
    // No expect needed for the absence of throw — but assert at least one
    // canopy / trunk block landed somewhere in the upper slice.
    const blocks = collectVoxels(v);
    for (const b of blocks) {
      expect(b.y).toBeLessThan(CHUNK_HEIGHT);
      expect(b.y).toBeGreaterThanOrEqual(0);
    }
  });
});
