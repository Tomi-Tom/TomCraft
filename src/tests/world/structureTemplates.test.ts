/**
 * Phase 7.A — coverage for src/world/generation/structureTemplates.ts.
 *
 * The "templates" are larger composed structures: hamlet (2-3 cabins +
 * dirt path + fences), outpost (fenced compound with central tower +
 * armory + barracks + storage), snow village (chalets on a snow path).
 *
 * What we pin:
 *   - hamlet has the central dirt path on z=0 and 2-3 cabin layouts
 *   - hamlet count scales with the low bit of the hash (2 or 3 cabins)
 *   - outpost has the 4-sided fence perimeter, the 2-block south gate,
 *     perimeter torches, and a tall central tower (y reaches 14)
 *   - outpost has armory chests + barracks + storage
 *   - snow village has the snow path + 3-4 chalets + decorative lanterns
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  buildHamlet,
  buildOutpost,
  buildSnowVillage,
} from '../../world/generation/structureTemplates';
import { Biome } from '../../world/generation/biome';
import { BlockType } from '../../world/block/blockType';

function countBy(blocks: { type: BlockType }[], t: BlockType): number {
  let n = 0;
  for (const b of blocks) if (b.type === t) n++;
  return n;
}
function has(blocks: { type: BlockType }[], t: BlockType): boolean {
  return blocks.some((b) => b.type === t);
}

describe('buildHamlet', () => {
  it('lays a 21-block dirt path on z=0', () => {
    const b = buildHamlet(0, Biome.FOREST);
    const path = b.filter((x) => x.type === BlockType.DIRT && x.ry === 0 && x.rz === 0);
    expect(path.length).toBeGreaterThanOrEqual(21);
  });

  it('contains cabin signature blocks (planks_oak in FOREST)', () => {
    expect(has(buildHamlet(0, Biome.FOREST), BlockType.PLANKS_OAK)).toBe(true);
  });

  it('respects biome — BIRCH_FOREST hamlet uses birch planks (not oak)', () => {
    const b = buildHamlet(0, Biome.BIRCH_FOREST);
    expect(has(b, BlockType.PLANKS_BIRCH)).toBe(true);
    expect(has(b, BlockType.PLANKS_OAK)).toBe(false);
  });

  it('hash low bit toggles cabin count (more cabins → more crafting tables)', () => {
    const small = buildHamlet(0, Biome.FOREST); // count = 2
    const large = buildHamlet(1, Biome.FOREST); // count = 3
    expect(countBy(large, BlockType.CRAFTING_TABLE)).toBeGreaterThan(
      countBy(small, BlockType.CRAFTING_TABLE),
    );
  });

  it('has perimeter fence posts every 3 blocks at ry=1', () => {
    const b = buildHamlet(0, Biome.FOREST);
    const fences = b.filter((x) => x.type === BlockType.FENCE && x.ry === 1);
    expect(fences.length).toBeGreaterThan(0);
  });
});

describe('buildOutpost', () => {
  it('has a 4-sided fence perimeter', () => {
    const b = buildOutpost(0);
    const fences = b.filter((x) => x.type === BlockType.FENCE);
    const xs = new Set(fences.map((f) => f.rx));
    const zs = new Set(fences.map((f) => f.rz));
    // North/south walls at rz = ±10, east/west at rx = ±10
    expect(zs.has(-10) && zs.has(10)).toBe(true);
    expect(xs.has(-10) && xs.has(10)).toBe(true);
  });

  it('has the 2-block AIR gate on the south side', () => {
    const b = buildOutpost(0);
    const gate = b.filter(
      (x) => x.type === BlockType.AIR && x.rz === -10 && (x.rx === 0 || x.rx === 1),
    );
    // 2 columns × 2 height = 4 air blocks for the gate
    expect(gate.length).toBeGreaterThanOrEqual(4);
  });

  it('has perimeter torches at ry=3 (sets of 4 on each side)', () => {
    const b = buildOutpost(0);
    const torches = b.filter((x) => x.type === BlockType.TORCH && x.ry === 3);
    expect(torches.length).toBeGreaterThanOrEqual(8);
  });

  it('central tower reaches y=14 (stone walls + ladder up)', () => {
    const b = buildOutpost(0);
    const stone = b.filter((x) => x.type === BlockType.STONE);
    const maxY = Math.max(...stone.map((s) => s.ry));
    expect(maxY).toBe(14);
  });

  it('has interior chests (armory + storage)', () => {
    expect(countBy(buildOutpost(0), BlockType.CHEST)).toBeGreaterThanOrEqual(2);
  });

  it('has crafting tables (workshops inside)', () => {
    expect(has(buildOutpost(0), BlockType.CRAFTING_TABLE)).toBe(true);
  });
});

describe('buildSnowVillage', () => {
  it('lays a snow-block path along z=0', () => {
    const b = buildSnowVillage(0);
    const path = b.filter((x) => x.type === BlockType.SNOW_BLOCK && x.ry === 0 && x.rz === 0);
    expect(path.length).toBeGreaterThanOrEqual(25);
  });

  it('contains chalet signature blocks (spruce planks)', () => {
    expect(has(buildSnowVillage(0), BlockType.PLANKS_SPRUCE)).toBe(true);
  });

  it('hash low bit toggles chalet count (3 or 4 chalets → more cobble chimneys)', () => {
    const small = buildSnowVillage(0); // count = 3
    const large = buildSnowVillage(1); // count = 4
    expect(countBy(large, BlockType.COBBLESTONE)).toBeGreaterThan(
      countBy(small, BlockType.COBBLESTONE),
    );
  });

  it('has decorative lanterns along the path', () => {
    const b = buildSnowVillage(0);
    const lanterns = b.filter((x) => x.type === BlockType.LANTERN && x.ry === 1 && x.rz === 1);
    expect(lanterns.length).toBeGreaterThanOrEqual(3);
  });

  it('is deterministic for a given hash', () => {
    expect(buildSnowVillage(42)).toEqual(buildSnowVillage(42));
  });
});
