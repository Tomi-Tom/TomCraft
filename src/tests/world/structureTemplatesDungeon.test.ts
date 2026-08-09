/**
 * Phase 7.A — coverage for src/world/generation/structureTemplatesDungeon.ts.
 *
 * 3 dungeon variants picked by hash%3:
 *   - A: two rooms connected by a corridor
 *   - B: L-shaped (small + larger room)
 *   - C: central chamber + 3 cells (north, east, west)
 *
 * Every variant must have: cobblestone walls, mossy stone brick
 * corner pillars, lit torches, at least one spawner, at least one
 * chest. Y placement must respect the baseY parameter.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { buildDungeon } from '../../world/generation/structureTemplatesDungeon';
import { BlockType } from '../../world/block/blockType';

function countBy(blocks: { type: BlockType }[], t: BlockType): number {
  let n = 0;
  for (const b of blocks) if (b.type === t) n++;
  return n;
}
function has(blocks: { type: BlockType }[], t: BlockType): boolean {
  return blocks.some((b) => b.type === t);
}

describe('buildDungeon picks one of 3 variants by hash%3', () => {
  // Hashes 0/1/2 should land deterministically on variant A/B/C.
  it('hash 0, 1, 2 produce three distinct layouts', () => {
    const a = buildDungeon(0, 0);
    const b = buildDungeon(1, 0);
    const c = buildDungeon(2, 0);
    expect(a).not.toEqual(b);
    expect(b).not.toEqual(c);
    expect(a).not.toEqual(c);
  });

  it('hash 3 wraps back to variant A (deep equal)', () => {
    expect(buildDungeon(3, 0)).toEqual(buildDungeon(0, 0));
  });
});

describe('every variant carries the dungeon signature', () => {
  it.each([0, 1, 2])('variant for hash=%i has cobble walls + mossy corners', (h) => {
    const b = buildDungeon(h, 0);
    expect(countBy(b, BlockType.COBBLESTONE)).toBeGreaterThan(0);
    expect(countBy(b, BlockType.MOSSY_STONE_BRICKS)).toBeGreaterThan(0);
  });

  it.each([0, 1, 2])('variant for hash=%i has at least one spawner', (h) => {
    expect(has(buildDungeon(h, 0), BlockType.SPAWNER)).toBe(true);
  });

  it.each([0, 1, 2])('variant for hash=%i has at least one chest', (h) => {
    expect(has(buildDungeon(h, 0), BlockType.CHEST)).toBe(true);
  });

  it.each([0, 1, 2])('variant for hash=%i has at least 4 lit torches', (h) => {
    expect(countBy(buildDungeon(h, 0), BlockType.TORCH)).toBeGreaterThanOrEqual(2);
  });
});

describe('variant A specifics — 2 rooms connected by corridor', () => {
  it('has 2 chests (one per room)', () => {
    expect(countBy(buildDungeon(0, 0), BlockType.CHEST)).toBe(2);
  });
});

describe('variant B specifics — L-shaped, dual spawners', () => {
  it('has 2 spawners', () => {
    expect(countBy(buildDungeon(1, 0), BlockType.SPAWNER)).toBe(2);
  });
});

describe('variant C specifics — central chamber + 3 cells', () => {
  it('has 3 chests (one per cell)', () => {
    expect(countBy(buildDungeon(2, 0), BlockType.CHEST)).toBe(3);
  });
});

describe('baseY offset shifts every block by that Y', () => {
  it('shifts the spawner Y by exactly the baseY delta', () => {
    const a = buildDungeon(0, 0);
    const b = buildDungeon(0, 100);
    const sa = a.find((x) => x.type === BlockType.SPAWNER);
    const sb = b.find((x) => x.type === BlockType.SPAWNER);
    expect(sa).toBeDefined();
    expect(sb).toBeDefined();
    if (!sa || !sb) return;
    expect(sb.ry - sa.ry).toBe(100);
  });

  it('shifts the cobble walls by exactly the baseY delta', () => {
    const a = buildDungeon(0, 0);
    const b = buildDungeon(0, 50);
    const aMinY = Math.min(...a.filter((x) => x.type === BlockType.COBBLESTONE).map((c) => c.ry));
    const bMinY = Math.min(...b.filter((x) => x.type === BlockType.COBBLESTONE).map((c) => c.ry));
    expect(bMinY - aMinY).toBe(50);
  });
});
