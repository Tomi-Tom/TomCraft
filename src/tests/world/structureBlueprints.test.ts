/**
 * Phase 7.A — coverage for src/world/generation/structureBlueprints.ts.
 *
 * The five geometry primitives (box, hollowBox, floor, walls, pillar)
 * back every structure builder. Tests pin the exact block count each
 * primitive emits — when the dispatch tables grow, the geometry
 * primitives must keep producing the same shapes or every village,
 * cabin, and tower built on top will silently shift.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  box,
  hollowBox,
  floor,
  walls,
  pillar,
  buildLumberCamp,
  buildCabin,
  type StructureBlock,
} from '../../world/generation/structureBlueprints';
import { BlockType } from '../../world/block/blockType';
import { Biome } from '../../world/generation/biome';

describe('box (solid filled volume)', () => {
  it('emits w*h*d blocks for a 2×2×2 region', () => {
    const b: StructureBlock[] = [];
    box(b, 0, 0, 0, 1, 1, 1, BlockType.STONE);
    expect(b.length).toBe(8);
    expect(b.every((x) => x.type === BlockType.STONE)).toBe(true);
  });

  it('emits a single block for a degenerate 1×1×1 region', () => {
    const b: StructureBlock[] = [];
    box(b, 5, 6, 7, 5, 6, 7, BlockType.DIRT);
    expect(b).toEqual([{ rx: 5, ry: 6, rz: 7, type: BlockType.DIRT }]);
  });

  it('appends to the existing array (does not reset)', () => {
    const b: StructureBlock[] = [{ rx: -1, ry: -1, rz: -1, type: BlockType.GLASS }];
    box(b, 0, 0, 0, 0, 0, 0, BlockType.STONE);
    expect(b.length).toBe(2);
  });
});

describe('hollowBox (shell only)', () => {
  it('1×1×1 hollow box still emits the single corner block', () => {
    const b: StructureBlock[] = [];
    hollowBox(b, 0, 0, 0, 0, 0, 0, BlockType.STONE);
    expect(b.length).toBe(1);
  });

  it('a 3×3×3 hollow shell emits 27 - 1 = 26 blocks (centre is empty)', () => {
    const b: StructureBlock[] = [];
    hollowBox(b, 0, 0, 0, 2, 2, 2, BlockType.STONE);
    expect(b.length).toBe(26);
  });

  it('a 4×4×4 hollow shell emits 64 - 8 = 56 blocks', () => {
    const b: StructureBlock[] = [];
    hollowBox(b, 0, 0, 0, 3, 3, 3, BlockType.STONE);
    expect(b.length).toBe(56);
  });
});

describe('floor (single Y plane)', () => {
  it('emits w*d blocks at the same Y', () => {
    const b: StructureBlock[] = [];
    floor(b, 0, 4, 0, 2, 2, BlockType.PLANKS_OAK);
    expect(b.length).toBe(9);
    expect(b.every((x) => x.ry === 4)).toBe(true);
  });
});

describe('walls (vertical perimeter)', () => {
  it('a 3×3 footprint × 2 high emits perimeter only (8 per layer × 2 = 16)', () => {
    const b: StructureBlock[] = [];
    walls(b, 0, 0, 0, 2, 1, 2, BlockType.STONE);
    expect(b.length).toBe(16);
  });

  it('every emitted block is on the perimeter of the footprint', () => {
    const b: StructureBlock[] = [];
    walls(b, 0, 0, 0, 4, 0, 4, BlockType.STONE);
    for (const block of b) {
      const onPerim = block.rx === 0 || block.rx === 4 || block.rz === 0 || block.rz === 4;
      expect(onPerim).toBe(true);
    }
  });
});

describe('pillar (vertical line)', () => {
  it('emits (y2 - y1 + 1) blocks at the same (x, z)', () => {
    const b: StructureBlock[] = [];
    pillar(b, 3, 0, 4, 7, BlockType.WOOD_OAK);
    expect(b.length).toBe(5);
    expect(b.every((x) => x.rx === 3 && x.rz === 7)).toBe(true);
  });
});

describe('buildLumberCamp / buildCabin (biome-aware builders)', () => {
  it('lumber camp uses oak in FOREST and birch in BIRCH_FOREST', () => {
    const oak = buildLumberCamp(0, Biome.FOREST);
    const birch = buildLumberCamp(0, Biome.BIRCH_FOREST);
    const oakLogs = oak.filter((b) => b.type === BlockType.WOOD_OAK).length;
    const birchLogs = birch.filter((b) => b.type === BlockType.WOOD_BIRCH).length;
    expect(oakLogs).toBeGreaterThan(0);
    expect(birchLogs).toBeGreaterThan(0);
    expect(birch.some((b) => b.type === BlockType.WOOD_OAK)).toBe(false);
  });

  it('cabin always emits a CRAFTING_TABLE in its interior', () => {
    const b = buildCabin(0, Biome.FOREST);
    expect(b.some((x) => x.type === BlockType.CRAFTING_TABLE)).toBe(true);
  });

  it('cabin in BIRCH_FOREST uses birch planks (no oak planks)', () => {
    const b = buildCabin(0, Biome.BIRCH_FOREST);
    expect(b.some((x) => x.type === BlockType.PLANKS_BIRCH)).toBe(true);
    expect(b.some((x) => x.type === BlockType.PLANKS_OAK)).toBe(false);
  });
});
