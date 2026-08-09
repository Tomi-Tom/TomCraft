/**
 * Phase 7.A — coverage for src/world/generation/structureTemplatesExtra.ts.
 *
 * Four "extra" templates: pueblo (mesa, 3-tier red sandstone),
 * cairn (mountain stone pile), refuge (mountain stone shelter),
 * monastery (two variants picked by hash parity, large multi-room
 * stone-brick complex).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  buildPueblo,
  buildCairn,
  buildRefuge,
  buildMonastery,
} from '../../world/generation/structureTemplatesExtra';
import { BlockType } from '../../world/block/blockType';

function countBy(blocks: { type: BlockType }[], t: BlockType): number {
  let n = 0;
  for (const b of blocks) if (b.type === t) n++;
  return n;
}
function has(blocks: { type: BlockType }[], t: BlockType): boolean {
  return blocks.some((b) => b.type === t);
}

describe('buildPueblo (mesa A-level)', () => {
  it('is built primarily of red sandstone', () => {
    const b = buildPueblo(0);
    expect(countBy(b, BlockType.RED_SANDSTONE)).toBeGreaterThan(0);
  });

  it('has 3 tiers stepping inward and upward', () => {
    const b = buildPueblo(0);
    const sandstone = b.filter((x) => x.type === BlockType.RED_SANDSTONE);
    const ys = new Set(sandstone.map((s) => s.ry));
    // Tiers at oy = 0, 3, 6 → at least 3 distinct floor Y levels
    expect(ys.size).toBeGreaterThanOrEqual(3);
  });

  it('has a ladder for ascending the tiers', () => {
    expect(has(buildPueblo(0), BlockType.LADDER)).toBe(true);
  });

  it('has door openings (AIR blocks on each tier)', () => {
    expect(has(buildPueblo(0), BlockType.AIR)).toBe(true);
  });
});

describe('buildCairn (mountain A-level)', () => {
  it('is built entirely of cobblestone', () => {
    const b = buildCairn(0);
    expect(b.length).toBeGreaterThan(0);
    expect(b.every((x) => x.type === BlockType.COBBLESTONE)).toBe(true);
  });

  it('forms a stepped pile (broader at the base, narrower at the top)', () => {
    const b = buildCairn(0);
    const ys = [...new Set(b.map((x) => x.ry))].sort((a, b) => a - b);
    // count blocks per layer
    const counts = ys.map((y) => b.filter((x) => x.ry === y).length);
    // first layer must be the largest
    expect(counts[0]).toBeGreaterThan(counts[counts.length - 1]);
  });
});

describe('buildRefuge (mountain B-level)', () => {
  it('is built primarily of stone + cobble roof', () => {
    const b = buildRefuge(0);
    expect(countBy(b, BlockType.STONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.COBBLESTONE)).toBeGreaterThan(0);
  });

  it('has the south doorway (AIR at ry=1 + ry=2 on -2 wall)', () => {
    const b = buildRefuge(0);
    const door = b.filter((x) => x.type === BlockType.AIR && x.rx === 0 && x.rz === -2);
    expect(door.length).toBe(2);
  });

  it('has a chimney (cobblestone pillar rising above the roof)', () => {
    const cobble = buildRefuge(0).filter((x) => x.type === BlockType.COBBLESTONE);
    expect(Math.max(...cobble.map((c) => c.ry))).toBeGreaterThanOrEqual(5);
  });
});

describe('buildMonastery — A variant (hash even)', () => {
  it('is a large stone + stone-brick complex', () => {
    const b = buildMonastery(0);
    expect(countBy(b, BlockType.STONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.STONE_BRICKS)).toBeGreaterThan(0);
  });

  it('has multiple rooms with bed pairs (BED_FOOT + BED_HEAD)', () => {
    const b = buildMonastery(0);
    const feet = countBy(b, BlockType.BED_FOOT);
    const heads = countBy(b, BlockType.BED_HEAD);
    expect(feet).toBeGreaterThan(0);
    // every bed has matching foot + head
    expect(feet).toBe(heads);
  });

  it('has a library (oak planks bookshelves) + lanterns', () => {
    const b = buildMonastery(0);
    expect(countBy(b, BlockType.PLANKS_OAK)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.LANTERN)).toBeGreaterThanOrEqual(2);
  });

  it('has storage chests', () => {
    expect(countBy(buildMonastery(0), BlockType.CHEST)).toBeGreaterThanOrEqual(2);
  });

  it('has perimeter torches lighting the walls', () => {
    expect(countBy(buildMonastery(0), BlockType.TORCH)).toBeGreaterThanOrEqual(8);
  });
});

describe('buildMonastery — B variant (hash odd)', () => {
  it('is a stone-brick complex with multiple rooms', () => {
    const b = buildMonastery(1);
    expect(countBy(b, BlockType.STONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.STONE_BRICKS)).toBeGreaterThan(0);
  });

  it('has many beds (the dormitory) — at least 5 pairs', () => {
    const b = buildMonastery(1);
    expect(countBy(b, BlockType.BED_FOOT)).toBeGreaterThanOrEqual(5);
  });

  it('has bookshelves (PLANKS_OAK) and storage chests', () => {
    const b = buildMonastery(1);
    expect(has(b, BlockType.PLANKS_OAK)).toBe(true);
    expect(countBy(b, BlockType.CHEST)).toBeGreaterThanOrEqual(2);
  });

  it('has a cloister (extra exterior pillars + a cloister lantern)', () => {
    const b = buildMonastery(1);
    expect(countBy(b, BlockType.LANTERN)).toBeGreaterThanOrEqual(3);
  });
});
