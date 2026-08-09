/**
 * Phase 7.A — coverage for src/world/generation/structureBlueprintsNew.ts.
 *
 * Pin the signature blocks each "new" structure must carry. These are
 * the visual landmarks the player uses to identify the structure at
 * a glance — drift any of them and the structure stops being itself.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  buildWitchHut,
  buildRuinedPortal,
  buildBridge,
  buildLighthouse,
} from '../../world/generation/structureBlueprintsNew';
import { BlockType } from '../../world/block/blockType';

function has(blocks: { type: BlockType }[], t: BlockType): boolean {
  return blocks.some((b) => b.type === t);
}
function countBy(blocks: { type: BlockType }[], t: BlockType): number {
  let n = 0;
  for (const b of blocks) if (b.type === t) n++;
  return n;
}

describe('buildWitchHut', () => {
  it('has 4 spruce stilts (signature swamp/forest hut)', () => {
    const b = buildWitchHut(0);
    // 4 stilts × 2 blocks each = 8 spruce logs minimum (some come from walls too)
    expect(countBy(b, BlockType.WOOD_SPRUCE)).toBeGreaterThanOrEqual(8);
  });

  it('has spruce planks for the elevated floor and ceiling', () => {
    expect(has(buildWitchHut(0), BlockType.PLANKS_SPRUCE)).toBe(true);
  });

  it('has lanterns inside (the witch lights her hut)', () => {
    expect(countBy(buildWitchHut(0), BlockType.LANTERN)).toBeGreaterThanOrEqual(2);
  });

  it('includes a ladder up to the elevated platform', () => {
    expect(has(buildWitchHut(0), BlockType.LADDER)).toBe(true);
  });

  it('includes a cobblestone cauldron base', () => {
    expect(has(buildWitchHut(0), BlockType.COBBLESTONE)).toBe(true);
  });
});

describe('buildRuinedPortal', () => {
  it('has obsidian forming the portal frame', () => {
    expect(countBy(buildRuinedPortal(0), BlockType.OBSIDIAN)).toBeGreaterThanOrEqual(7);
  });

  it('has red sandstone debris around the frame', () => {
    expect(countBy(buildRuinedPortal(0), BlockType.RED_SANDSTONE)).toBeGreaterThanOrEqual(4);
  });

  it('has mossy stone bricks (the "ancient" feel)', () => {
    expect(has(buildRuinedPortal(0), BlockType.MOSSY_STONE_BRICKS)).toBe(true);
  });

  it('frame has gaps (portal is "ruined" — at least one AIR block in frame range)', () => {
    expect(has(buildRuinedPortal(0), BlockType.AIR)).toBe(true);
  });
});

describe('buildBridge', () => {
  it('walking surface is oak planks', () => {
    const b = buildBridge(0);
    const planks = b.filter((x) => x.type === BlockType.PLANKS_OAK);
    expect(planks.length).toBeGreaterThan(0);
    expect(planks.every((p) => p.ry === 1)).toBe(true);
  });

  it('has stone pillars descending below the deck', () => {
    const b = buildBridge(0);
    const stones = b.filter((x) => x.type === BlockType.STONE);
    expect(stones.length).toBeGreaterThan(0);
    expect(stones.some((s) => s.ry < 0)).toBe(true);
  });

  it('has a fence rail on each side at y=2', () => {
    const fences = buildBridge(0).filter((x) => x.type === BlockType.FENCE);
    expect(fences.length).toBeGreaterThan(0);
    expect(fences.every((f) => f.ry === 2)).toBe(true);
  });

  it('has 4 corner lanterns', () => {
    expect(countBy(buildBridge(0), BlockType.LANTERN)).toBe(4);
  });
});

describe('buildLighthouse', () => {
  it('reaches all the way up to y=14 (lantern at the top)', () => {
    const b = buildLighthouse(0);
    const lantern = b.filter((x) => x.type === BlockType.LANTERN);
    expect(lantern.length).toBeGreaterThan(0);
    expect(Math.max(...lantern.map((l) => l.ry))).toBe(14);
  });

  it('has stone bricks for the tower body', () => {
    expect(countBy(buildLighthouse(0), BlockType.STONE_BRICKS)).toBeGreaterThan(0);
  });

  it('has a ladder running from y=1 to y=14', () => {
    const b = buildLighthouse(0);
    const ladders = b.filter((x) => x.type === BlockType.LADDER);
    expect(ladders.length).toBeGreaterThan(0);
    const minY = Math.min(...ladders.map((l) => l.ry));
    const maxY = Math.max(...ladders.map((l) => l.ry));
    expect(minY).toBe(1);
    expect(maxY).toBe(14);
  });

  it('has glass windows in the tower body and the top enclosure', () => {
    expect(countBy(buildLighthouse(0), BlockType.GLASS)).toBeGreaterThan(0);
  });

  it('has internal torches lit on at least two platforms', () => {
    expect(countBy(buildLighthouse(0), BlockType.TORCH)).toBeGreaterThanOrEqual(3);
  });
});
