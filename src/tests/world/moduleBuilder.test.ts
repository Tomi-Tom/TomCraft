import { describe, it, expect } from 'vitest';
import { assembleModularStructure } from '../../world/generation/moduleBuilder';
import { BlockType } from '../../world/block/blockType';

describe('assembleModularStructure', () => {
  it('produces non-empty blocks for village house config', () => {
    const blocks = assembleModularStructure('village_house', 12345);
    expect(blocks.length).toBeGreaterThan(20);
  });

  it('produces different blocks for different hashes', () => {
    const a = assembleModularStructure('village_house', 111);
    const b = assembleModularStructure('village_house', 999);
    const aSet = new Set(a.map((bl) => `${bl.rx},${bl.ry},${bl.rz},${bl.type}`));
    const bSet = new Set(b.map((bl) => `${bl.rx},${bl.ry},${bl.rz},${bl.type}`));
    // At least some blocks should differ (different variant)
    let diff = 0;
    for (const k of bSet) if (!aSet.has(k)) diff++;
    expect(diff).toBeGreaterThan(0);
  });

  it('always includes a door block', () => {
    const blocks = assembleModularStructure('village_house', 42);
    const hasDoor = blocks.some(
      (b) =>
        b.type === BlockType.DOOR_OAK ||
        b.type === BlockType.DOOR_BIRCH ||
        b.type === BlockType.DOOR_SPRUCE,
    );
    expect(hasDoor).toBe(true);
  });

  it('produces blocks for all template types', () => {
    const templates = ['village_house', 'cabin', 'watchtower', 'chalet', 'igloo'] as const;
    for (const t of templates) {
      const blocks = assembleModularStructure(t, 12345);
      expect(blocks.length).toBeGreaterThan(10);
    }
  });

  it('cabin has foundation and walls', () => {
    const blocks = assembleModularStructure('cabin', 555);
    const hasFoundation = blocks.some((b) => b.ry === 0);
    const hasWalls = blocks.some((b) => b.ry >= 1);
    expect(hasFoundation).toBe(true);
    expect(hasWalls).toBe(true);
  });

  it('watchtower has tall walls', () => {
    const blocks = assembleModularStructure('watchtower', 777);
    const maxY = Math.max(...blocks.map((b) => b.ry));
    // watchtower wallHeight=10, so roofBaseY=11, roof goes above that
    expect(maxY).toBeGreaterThanOrEqual(11);
  });

  it('chalet can use spruce walls', () => {
    // Try many hashes to find one that picks spruce_walls
    let foundSpruce = false;
    for (let h = 0; h < 256; h++) {
      const blocks = assembleModularStructure('chalet', h);
      if (blocks.some((b) => b.type === BlockType.PLANKS_SPRUCE)) {
        foundSpruce = true;
        break;
      }
    }
    expect(foundSpruce).toBe(true);
  });

  it('igloo uses snow foundation', () => {
    const blocks = assembleModularStructure('igloo', 100);
    const hasSnow = blocks.some((b) => b.type === BlockType.SNOW_BLOCK);
    expect(hasSnow).toBe(true);
  });

  it('some village house hashes produce interiors with bed and chest', () => {
    // Try many hashes — at least one should pick an interior with a bed
    let anyHasBed = false;
    let anyHasChest = false;
    for (let h = 0; h < 256; h++) {
      const bl = assembleModularStructure('village_house', h);
      if (bl.some((b) => b.type === BlockType.BED_HEAD)) anyHasBed = true;
      if (bl.some((b) => b.type === BlockType.CHEST)) anyHasChest = true;
      if (anyHasBed && anyHasChest) break;
    }
    expect(anyHasBed).toBe(true);
    expect(anyHasChest).toBe(true);
  });
});
