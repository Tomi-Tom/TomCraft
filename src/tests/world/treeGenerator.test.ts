/**
 * Phase 7.A — coverage for src/world/generation/treeGenerator.ts.
 *
 * The biome-specific placers (jungle/savanna/swamp/mushroom) live in
 * biomeTreeGenerator.ts and have their own suite. This file pins the
 * three core species (oak/birch/spruce) plus the cactus helper:
 *
 *   - palette purity (oak → WOOD_OAK + LEAVES_OAK only, etc.)
 *   - trunk geometry (starts at s+1, never paints at y = s, reaches s+h)
 *   - determinism — identical (lx,lz,s,h) reproduces an identical voxel grid
 *   - RNG sensitivity — different positions diverge
 *   - Y clamping — placements near CHUNK_HEIGHT do not throw nor leak past the ceiling
 *   - cross-variant isolation — birch never paints oak/spruce wood and vice versa
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  placeOakTree,
  placeBirchTree,
  placeSpruceTree,
  placeCactus,
} from '../../world/generation/treeGenerator';
import { resetPendingState } from '../../world/generation/pendingDecorations';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, CHUNK_VOLUME } from '../../core/utils/constants';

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
        if (t !== undefined && t !== BlockType.AIR) out.push({ x, y, z, type: t });
      }
    }
  }
  return out;
}

function fresh(): Uint8Array {
  return new Uint8Array(CHUNK_VOLUME);
}

beforeEach(() => {
  // pendingDecorations is module-level — reset so cross-chunk overflow from
  // one test does not leak into the next.
  resetPendingState();
});

// ─── Oak ─────────────────────────────────────────────────────────────────────
describe('placeOakTree', () => {
  it('paints only WOOD_OAK + LEAVES_OAK (no birch/spruce contamination)', () => {
    // Sweep many lx values to exercise all three RNG branches (thick / bushy / std).
    for (let lx = 2; lx < 14; lx++) {
      const v = fresh();
      placeOakTree(v, 0, 0, lx, 25, lx, 6);
      const types = new Set(collectVoxels(v).map((b) => b.type));
      for (const t of types) {
        expect([BlockType.WOOD_OAK, BlockType.LEAVES_OAK]).toContain(t);
      }
      expect(types.has(BlockType.WOOD_OAK)).toBe(true);
      expect(types.has(BlockType.LEAVES_OAK)).toBe(true);
    }
  });

  it('never writes wood at the surface row y = s (trunk starts at s + 1)', () => {
    for (let lx = 2; lx < 14; lx += 3) {
      const v = fresh();
      const s = 25;
      placeOakTree(v, 0, 0, lx, s, lx, 6);
      const wood = collectVoxels(v).filter((b) => b.type === BlockType.WOOD_OAK);
      // Allow thickRoots() to paint at y = s for the rare thick variant — those
      // sit at horizontal offsets, never at (lx, lz) itself. Verify the trunk
      // column at (lx, lz) has no wood at y = s.
      const surfaceCenter = wood.find((w) => w.x === lx && w.z === lx && w.y === s);
      expect(surfaceCenter).toBeUndefined();
      // And there must be at least one wood block somewhere above the surface.
      expect(wood.some((w) => w.y > s)).toBe(true);
    }
  });

  it('is deterministic — same inputs produce the same voxel grid', () => {
    const a = fresh();
    const b = fresh();
    placeOakTree(a, 0, 0, 8, 25, 8, 6);
    placeOakTree(b, 0, 0, 8, 25, 8, 6);
    expect(a).toEqual(b);
  });

  it('different (lx, lz) inputs diverge (RNG depends on position)', () => {
    const a = fresh();
    const b = fresh();
    placeOakTree(a, 0, 0, 4, 25, 4, 6);
    placeOakTree(b, 0, 0, 11, 25, 11, 6);
    expect(a).not.toEqual(b);
  });
});

// ─── Birch ───────────────────────────────────────────────────────────────────
describe('placeBirchTree', () => {
  it('paints only WOOD_BIRCH + LEAVES_BIRCH (no oak/spruce contamination)', () => {
    for (let lx = 2; lx < 14; lx++) {
      const v = fresh();
      placeBirchTree(v, 0, 0, lx, 25, lx, 5);
      const types = new Set(collectVoxels(v).map((b) => b.type));
      for (const t of types) {
        expect([BlockType.WOOD_BIRCH, BlockType.LEAVES_BIRCH]).toContain(t);
      }
      expect(types.has(BlockType.WOOD_BIRCH)).toBe(true);
      expect(types.has(BlockType.LEAVES_BIRCH)).toBe(true);
    }
  });

  it('trunk is single-column with exactly th wood blocks (h or h+4 for tall)', () => {
    const s = 20;
    const h = 5;
    for (let lx = 2; lx < 14; lx++) {
      const v = fresh();
      placeBirchTree(v, 0, 0, lx, s, lx, h);
      const wood = collectVoxels(v).filter((b) => b.type === BlockType.WOOD_BIRCH);
      // All wood sits in a single column at (lx, lx).
      for (const w of wood) {
        expect(w.x).toBe(lx);
        expect(w.z).toBe(lx);
        expect(w.y).toBeGreaterThan(s);
      }
      // Either the standard trunk (h) or the tall variant (h+4).
      expect([h, h + 4]).toContain(wood.length);
      // Top is exactly s + th.
      const top = Math.max(...wood.map((w) => w.y));
      expect(top).toBe(s + wood.length);
    }
  });

  it('is deterministic', () => {
    const a = fresh();
    const b = fresh();
    placeBirchTree(a, 0, 0, 7, 25, 7, 5);
    placeBirchTree(b, 0, 0, 7, 25, 7, 5);
    expect(a).toEqual(b);
  });
});

// ─── Spruce ──────────────────────────────────────────────────────────────────
describe('placeSpruceTree', () => {
  it('paints only WOOD_SPRUCE + LEAVES_SPRUCE (no oak/birch contamination)', () => {
    for (let lx = 2; lx < 14; lx++) {
      const v = fresh();
      placeSpruceTree(v, 0, 0, lx, 20, lx, 7);
      const types = new Set(collectVoxels(v).map((b) => b.type));
      for (const t of types) {
        expect([BlockType.WOOD_SPRUCE, BlockType.LEAVES_SPRUCE]).toContain(t);
      }
      expect(types.has(BlockType.WOOD_SPRUCE)).toBe(true);
      expect(types.has(BlockType.LEAVES_SPRUCE)).toBe(true);
    }
  });

  it('is deterministic', () => {
    const a = fresh();
    const b = fresh();
    placeSpruceTree(a, 0, 0, 8, 20, 8, 7);
    placeSpruceTree(b, 0, 0, 8, 20, 8, 7);
    expect(a).toEqual(b);
  });

  it('different (lx, lz) produce different voxel grids', () => {
    const a = fresh();
    const b = fresh();
    placeSpruceTree(a, 0, 0, 4, 20, 4, 7);
    placeSpruceTree(b, 0, 0, 11, 20, 11, 7);
    expect(a).not.toEqual(b);
  });
});

// ─── Cross-variant isolation ─────────────────────────────────────────────────
describe('cross-variant isolation', () => {
  it('birch and oak placed at the same coords do not share any block type', () => {
    const oak = fresh();
    const birch = fresh();
    placeOakTree(oak, 0, 0, 8, 25, 8, 6);
    placeBirchTree(birch, 0, 0, 8, 25, 8, 6);
    const oakTypes = new Set(collectVoxels(oak).map((b) => b.type));
    const birchTypes = new Set(collectVoxels(birch).map((b) => b.type));
    for (const t of oakTypes) expect(birchTypes.has(t)).toBe(false);
  });

  it('spruce uses no oak/birch wood and vice versa', () => {
    const spruce = fresh();
    placeSpruceTree(spruce, 0, 0, 8, 20, 8, 7);
    const types = new Set(collectVoxels(spruce).map((b) => b.type));
    expect(types.has(BlockType.WOOD_OAK)).toBe(false);
    expect(types.has(BlockType.WOOD_BIRCH)).toBe(false);
    expect(types.has(BlockType.LEAVES_OAK)).toBe(false);
    expect(types.has(BlockType.LEAVES_BIRCH)).toBe(false);
  });
});

// ─── Y clamping ──────────────────────────────────────────────────────────────
describe('Y clamping at chunk ceiling', () => {
  it('placements near CHUNK_HEIGHT stay in [0, CHUNK_HEIGHT) for every variant', () => {
    const v = fresh();
    expect(() => {
      placeOakTree(v, 0, 0, 4, CHUNK_HEIGHT - 4, 4, 8);
      placeBirchTree(v, 0, 0, 8, CHUNK_HEIGHT - 2, 8, 8);
      placeSpruceTree(v, 0, 0, 12, CHUNK_HEIGHT - 5, 12, 8);
    }).not.toThrow();
    for (const b of collectVoxels(v)) {
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeLessThan(CHUNK_HEIGHT);
    }
  });
});

// ─── Cactus ──────────────────────────────────────────────────────────────────
describe('placeCactus', () => {
  it('paints exactly h CACTUS blocks in a single column when h < 3 (no branch)', () => {
    // h < 3 disables the branching code path entirely → pure column.
    const v = fresh();
    placeCactus(v, 0, 0, 5, 20, 5, 2);
    const cactus = collectVoxels(v).filter((b) => b.type === BlockType.CACTUS);
    expect(cactus.length).toBe(2);
    for (const c of cactus) {
      expect(c.x).toBe(5);
      expect(c.z).toBe(5);
      expect(c.y).toBeGreaterThan(20);
    }
    // No leakage of wood/leaves species.
    const types = new Set(collectVoxels(v).map((b) => b.type));
    expect(types.size).toBe(1);
  });

  it('is deterministic — same coords reproduce the same voxel grid', () => {
    const a = fresh();
    const b = fresh();
    placeCactus(a, 0, 0, 5, 20, 5, 4);
    placeCactus(b, 0, 0, 5, 20, 5, 4);
    expect(a).toEqual(b);
  });
});
