/**
 * Phase 7.A — coverage for src/world/generation/structureBlueprintsExtra.ts.
 *
 * Pin the signature blocks for totem / watchtower / igloo / chalet —
 * the four "extra" structures used by taiga and snow biomes.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  roofRow,
  buildTotem,
  buildWatchtower,
  buildIgloo,
  buildChalet,
} from '../../world/generation/structureBlueprintsExtra';
import { type StructureBlock } from '../../world/generation/structureBlueprints';
import { BlockType } from '../../world/block/blockType';

function has(blocks: { type: BlockType }[], t: BlockType): boolean {
  return blocks.some((b) => b.type === t);
}
function countBy(blocks: { type: BlockType }[], t: BlockType): number {
  let n = 0;
  for (const b of blocks) if (b.type === t) n++;
  return n;
}

describe('roofRow helper', () => {
  it('emits one block per (rx, ry) in the profile, all at the same dz', () => {
    const b: StructureBlock[] = [];
    roofRow(b, 7, BlockType.PLANKS_OAK, [
      [0, 0],
      [1, 1],
      [2, 0],
    ]);
    expect(b.length).toBe(3);
    expect(b.every((x) => x.rz === 7)).toBe(true);
    expect(b.every((x) => x.type === BlockType.PLANKS_OAK)).toBe(true);
  });

  it('appends to the existing array (does not reset)', () => {
    const b: StructureBlock[] = [{ rx: -1, ry: -1, rz: -1, type: BlockType.GLASS }];
    roofRow(b, 0, BlockType.PLANKS_OAK, [[0, 0]]);
    expect(b.length).toBe(2);
  });
});

describe('buildTotem (taiga A-level)', () => {
  it('is a vertical spruce pillar with leaves on top', () => {
    const b = buildTotem(0);
    expect(countBy(b, BlockType.WOOD_SPRUCE)).toBeGreaterThan(0);
    expect(has(b, BlockType.LEAVES_SPRUCE)).toBe(true);
  });

  it('the leaves crown sits at the top of the pillar (ry = 5)', () => {
    const b = buildTotem(0);
    const leaves = b.filter((x) => x.type === BlockType.LEAVES_SPRUCE);
    expect(leaves[0].ry).toBe(5);
  });

  it('always has the two outstretched arms at y=3 (one on each side of x=0)', () => {
    const b = buildTotem(0);
    const arms = b.filter((x) => x.type === BlockType.WOOD_SPRUCE && x.ry === 3 && x.rz === 0);
    const xs = arms.map((a) => a.rx).sort();
    expect(xs).toContain(-1);
    expect(xs).toContain(1);
  });
});

describe('buildWatchtower (taiga B-level)', () => {
  it('has 4 corner pillars going up to y=12', () => {
    const b = buildWatchtower(0);
    const pillarBlocks = b.filter((x) => x.type === BlockType.WOOD_SPRUCE);
    expect(pillarBlocks.length).toBeGreaterThan(0);
    const maxY = Math.max(...pillarBlocks.map((p) => p.ry));
    expect(maxY).toBe(12);
  });

  it('has plank platforms inside (multiple Y levels)', () => {
    const b = buildWatchtower(0);
    const planks = b.filter((x) => x.type === BlockType.PLANKS_SPRUCE);
    expect(planks.length).toBeGreaterThan(0);
    const ys = new Set(planks.map((p) => p.ry));
    expect(ys.size).toBeGreaterThanOrEqual(3); // 5, 9, 12, 14
  });

  it('has glass windows on east + west at two heights', () => {
    expect(countBy(buildWatchtower(0), BlockType.GLASS)).toBeGreaterThanOrEqual(4);
  });

  it('has a fence railing on the lookout deck (y=13)', () => {
    const fences = buildWatchtower(0).filter((x) => x.type === BlockType.FENCE);
    expect(fences.length).toBeGreaterThan(0);
    expect(fences.every((f) => f.ry === 13)).toBe(true);
  });

  it('has a crafting table at the very top (y=14)', () => {
    const ct = buildWatchtower(0).filter((x) => x.type === BlockType.CRAFTING_TABLE);
    expect(ct.length).toBe(1);
    expect(ct[0].ry).toBe(14);
  });

  it('has a ladder for ascent', () => {
    expect(has(buildWatchtower(0), BlockType.LADDER)).toBe(true);
  });
});

describe('buildIgloo (snow A-level)', () => {
  it('is built entirely of snow blocks', () => {
    const b = buildIgloo(0);
    expect(b.length).toBeGreaterThan(0);
    expect(b.every((x) => x.type === BlockType.SNOW_BLOCK || x.type === BlockType.AIR)).toBe(true);
  });

  it('has an entrance gap (an explicit AIR block on the south side)', () => {
    const b = buildIgloo(0);
    const air = b.filter((x) => x.type === BlockType.AIR);
    expect(air.length).toBeGreaterThan(0);
    // The entrance is at (0, 1, -2)
    expect(air.some((a) => a.rx === 0 && a.ry === 1 && a.rz === -2)).toBe(true);
  });

  it('has a snow floor at ry = 0', () => {
    const b = buildIgloo(0);
    expect(b.some((x) => x.type === BlockType.SNOW_BLOCK && x.ry === 0)).toBe(true);
  });
});

describe('buildChalet (snow B-level)', () => {
  it('uses spruce planks for floor + roof', () => {
    expect(countBy(buildChalet(0), BlockType.PLANKS_SPRUCE)).toBeGreaterThan(0);
  });

  it('uses spruce wood for walls', () => {
    expect(countBy(buildChalet(0), BlockType.WOOD_SPRUCE)).toBeGreaterThan(0);
  });

  it('has glass windows on east + west', () => {
    expect(countBy(buildChalet(0), BlockType.GLASS)).toBeGreaterThanOrEqual(2);
  });

  it('has a cobblestone chimney rising above the roof', () => {
    const cobble = buildChalet(0).filter((x) => x.type === BlockType.COBBLESTONE);
    expect(cobble.length).toBeGreaterThan(0);
    expect(Math.max(...cobble.map((c) => c.ry))).toBeGreaterThanOrEqual(7);
  });

  it('has an entrance (AIR block at south wall)', () => {
    expect(has(buildChalet(0), BlockType.AIR)).toBe(true);
  });
});
