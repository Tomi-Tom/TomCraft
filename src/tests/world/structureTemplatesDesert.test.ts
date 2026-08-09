/**
 * Phase 7.A — coverage for src/world/generation/structureTemplatesDesert.ts.
 *
 * Five desert structures: giant cactus, desert temple (two variants
 * picked by hash parity), oasis, ruin, abandoned mine. Pin the
 * signature blocks each must carry.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  buildGiantCactus,
  buildDesertTemple,
  buildOasis,
  buildRuin,
  buildAbandonedMine,
} from '../../world/generation/structureTemplatesDesert';
import { BlockType } from '../../world/block/blockType';

function countBy(blocks: { type: BlockType }[], t: BlockType): number {
  let n = 0;
  for (const b of blocks) if (b.type === t) n++;
  return n;
}
function has(blocks: { type: BlockType }[], t: BlockType): boolean {
  return blocks.some((b) => b.type === t);
}

describe('buildGiantCactus', () => {
  it('is built entirely of CACTUS blocks', () => {
    const b = buildGiantCactus(0);
    expect(b.length).toBeGreaterThan(0);
    expect(b.every((x) => x.type === BlockType.CACTUS)).toBe(true);
  });

  it('height scales with the low 2 bits of the hash (4..7)', () => {
    const minH = buildGiantCactus(0); // h = 4
    const maxH = buildGiantCactus(3); // h = 7
    const heightOf = (blocks: { ry: number }[]) => Math.max(...blocks.map((c) => c.ry));
    expect(heightOf(maxH)).toBeGreaterThan(heightOf(minH));
  });

  it('always has a side branch on the +x side', () => {
    const b = buildGiantCactus(0);
    expect(b.some((c) => c.rx === 1)).toBe(true);
  });
});

describe('buildDesertTemple — Pyramid variant (hash even)', () => {
  it('always has a sandstone shell + cobble chamber + chests + spawner', () => {
    const b = buildDesertTemple(0); // even
    expect(countBy(b, BlockType.SANDSTONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.COBBLESTONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.CHEST)).toBeGreaterThanOrEqual(4);
    expect(has(b, BlockType.SPAWNER)).toBe(true);
  });

  it('has the 3x3 TNT trap layer below the chamber centre', () => {
    expect(countBy(buildDesertTemple(0), BlockType.TNT)).toBe(9);
  });

  it('has stairs descending below ground (negative ry)', () => {
    const b = buildDesertTemple(0);
    const stairs = b.filter((x) => x.type === BlockType.STAIRS_STONE);
    expect(stairs.length).toBeGreaterThan(0);
    expect(stairs.some((s) => s.ry < 0)).toBe(true);
  });

  it('has lit torches in the chamber', () => {
    expect(countBy(buildDesertTemple(0), BlockType.TORCH)).toBeGreaterThanOrEqual(4);
  });
});

describe('buildDesertTemple — Colonnade variant (hash odd)', () => {
  it('always has a sandstone floor + 6 columns + slab roof', () => {
    const b = buildDesertTemple(1); // odd
    expect(countBy(b, BlockType.SANDSTONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.SLAB_STONE)).toBeGreaterThan(0);
  });

  it('has wool altar in the centre', () => {
    expect(has(buildDesertTemple(1), BlockType.WOOL)).toBe(true);
  });

  it('has an underground crypt with 2 chests', () => {
    expect(countBy(buildDesertTemple(1), BlockType.CHEST)).toBeGreaterThanOrEqual(2);
  });

  it('has no TNT trap (that is the pyramid variant)', () => {
    expect(countBy(buildDesertTemple(1), BlockType.TNT)).toBe(0);
  });
});

describe('buildOasis', () => {
  it('has wool blocks (the tent fabric)', () => {
    expect(countBy(buildOasis(0), BlockType.WOOL)).toBeGreaterThan(0);
  });

  it('has fence posts (the tent perimeter)', () => {
    expect(countBy(buildOasis(0), BlockType.FENCE)).toBeGreaterThan(0);
  });

  it('has palm trees (oak wood + leaves)', () => {
    const b = buildOasis(0);
    expect(has(b, BlockType.WOOD_OAK)).toBe(true);
    expect(has(b, BlockType.LEAVES_OAK)).toBe(true);
  });
});

describe('buildRuin', () => {
  it('uses red sandstone for broken pillars', () => {
    expect(countBy(buildRuin(0), BlockType.RED_SANDSTONE)).toBeGreaterThan(0);
  });

  it('pillar heights vary with the hash (the "ruined" look)', () => {
    const b = buildRuin(0);
    const ys = new Set(b.map((x) => x.ry));
    // some pillars are 1 high, some are 2 high (1 + ((hash + offset) & 1))
    expect(ys.size).toBeGreaterThan(1);
  });
});

describe('buildAbandonedMine', () => {
  it('uses wood support pillars + plank ceiling', () => {
    const b = buildAbandonedMine(0);
    expect(countBy(b, BlockType.WOOD_OAK)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.PLANKS_OAK)).toBeGreaterThan(0);
  });

  it('the tunnel extends in +z direction (multi-cell shaft)', () => {
    const b = buildAbandonedMine(0);
    const air = b.filter((x) => x.type === BlockType.AIR && x.rx === 0);
    expect(air.length).toBeGreaterThan(0);
    expect(Math.max(...air.map((a) => a.rz))).toBeGreaterThanOrEqual(4);
  });
});
