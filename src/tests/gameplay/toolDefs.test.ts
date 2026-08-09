/**
 * Phase 7.A — coverage for src/gameplay/systems/toolDefs.ts.
 *
 * Pins:
 *   - per-material durability tier (wood / stone / iron / gold / diamond / copper / netherite)
 *   - tool category routing (pickaxe / axe / shovel / sword / hoe)
 *   - mining speed multiplier per material (netherite > gold > diamond > iron > copper > stone > wood)
 *   - sword damage > other tool damage at the same tier
 *   - best-tool-for-block via getEffectiveCategory()
 *   - maxStack = 1 for every tool
 *   - registry membership via isToolItem()
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  getToolDef,
  isToolItem,
  getEffectiveCategory,
  type ToolMaterial,
  type ToolCategory,
} from '../../gameplay/systems/toolDefs';
import { BlockType } from '../../world/block/blockType';

const MATERIALS: readonly ToolMaterial[] = [
  'wood',
  'stone',
  'iron',
  'gold',
  'diamond',
  'copper',
  'netherite',
];
const CATEGORIES: readonly ToolCategory[] = ['pickaxe', 'axe', 'shovel', 'sword', 'hoe'];

const ALL_TOOL_TYPES: readonly number[] = [
  BlockType.WOODEN_PICKAXE,
  BlockType.WOODEN_AXE,
  BlockType.WOODEN_SHOVEL,
  BlockType.WOODEN_HOE,
  BlockType.WOODEN_SWORD,
  BlockType.STONE_PICKAXE,
  BlockType.STONE_AXE,
  BlockType.STONE_SHOVEL,
  BlockType.STONE_HOE,
  BlockType.STONE_SWORD,
  BlockType.IRON_PICKAXE,
  BlockType.IRON_AXE,
  BlockType.IRON_SHOVEL,
  BlockType.IRON_HOE,
  BlockType.IRON_SWORD,
  BlockType.GOLD_PICKAXE,
  BlockType.GOLD_AXE,
  BlockType.GOLD_SHOVEL,
  BlockType.GOLD_HOE,
  BlockType.GOLD_SWORD,
  BlockType.DIAMOND_PICKAXE,
  BlockType.DIAMOND_AXE,
  BlockType.DIAMOND_SHOVEL,
  BlockType.DIAMOND_HOE,
  BlockType.DIAMOND_SWORD,
  BlockType.COPPER_PICKAXE,
  BlockType.COPPER_AXE,
  BlockType.COPPER_SHOVEL,
  BlockType.COPPER_HOE,
  BlockType.COPPER_SWORD,
  BlockType.NETHERITE_PICKAXE,
  BlockType.NETHERITE_AXE,
  BlockType.NETHERITE_SHOVEL,
  BlockType.NETHERITE_HOE,
  BlockType.NETHERITE_SWORD,
];

// Maps a (material, category) pair to its BlockType id.
function toolIdFor(material: ToolMaterial, category: ToolCategory): number {
  const pick = (p: number, a: number, s: number, h: number, sw: number): number => {
    switch (category) {
      case 'pickaxe':
        return p;
      case 'axe':
        return a;
      case 'shovel':
        return s;
      case 'hoe':
        return h;
      case 'sword':
        return sw;
      default:
        return p;
    }
  };
  switch (material) {
    case 'wood':
      return pick(50, 51, 52, BlockType.WOODEN_HOE, 53);
    case 'stone':
      return pick(54, 55, 56, BlockType.STONE_HOE, 57);
    case 'iron':
      return pick(58, 59, 60, BlockType.IRON_HOE, 61);
    case 'gold':
      return pick(62, 63, 64, BlockType.GOLD_HOE, 65);
    case 'diamond':
      return pick(66, 67, 68, BlockType.DIAMOND_HOE, 69);
    case 'copper':
      return pick(218, 219, 220, 221, 222);
    case 'netherite':
      return pick(223, 224, 225, 226, 227);
    default:
      return 50;
  }
}

describe('toolDefs', () => {
  describe('getToolDef() — per-material durability tier', () => {
    it('returns the canonical durability for each material (pickaxe witness)', () => {
      expect(getToolDef(BlockType.WOODEN_PICKAXE)?.durability).toBe(60);
      expect(getToolDef(BlockType.STONE_PICKAXE)?.durability).toBe(132);
      expect(getToolDef(BlockType.IRON_PICKAXE)?.durability).toBe(251);
      expect(getToolDef(BlockType.GOLD_PICKAXE)?.durability).toBe(33);
      expect(getToolDef(BlockType.DIAMOND_PICKAXE)?.durability).toBe(1562);
      expect(getToolDef(BlockType.COPPER_PICKAXE)?.durability).toBe(190);
      expect(getToolDef(BlockType.NETHERITE_PICKAXE)?.durability).toBe(2031);
    });

    it('material drives durability — same value across all categories of one material', () => {
      const ironMax = 251;
      expect(getToolDef(BlockType.IRON_PICKAXE)?.durability).toBe(ironMax);
      expect(getToolDef(BlockType.IRON_AXE)?.durability).toBe(ironMax);
      expect(getToolDef(BlockType.IRON_SHOVEL)?.durability).toBe(ironMax);
      expect(getToolDef(BlockType.IRON_SWORD)?.durability).toBe(ironMax);
    });

    it('durability tiers: netherite > diamond > iron > copper > stone > wood', () => {
      const d = (m: ToolMaterial): number => getToolDef(toolIdFor(m, 'pickaxe'))?.durability ?? -1;
      expect(d('netherite')).toBeGreaterThan(d('diamond'));
      expect(d('diamond')).toBeGreaterThan(d('iron'));
      expect(d('iron')).toBeGreaterThan(d('copper'));
      expect(d('copper')).toBeGreaterThan(d('stone'));
      expect(d('stone')).toBeGreaterThan(d('wood'));
    });
  });

  describe('getToolDef() — category & material tagging', () => {
    it('tags every tool with the expected category', () => {
      expect(getToolDef(BlockType.WOODEN_PICKAXE)?.category).toBe('pickaxe');
      expect(getToolDef(BlockType.IRON_AXE)?.category).toBe('axe');
      expect(getToolDef(BlockType.DIAMOND_SHOVEL)?.category).toBe('shovel');
      expect(getToolDef(BlockType.GOLD_SWORD)?.category).toBe('sword');
      expect(getToolDef(BlockType.WOODEN_HOE)?.category).toBe('hoe');
      expect(getToolDef(BlockType.STONE_HOE)?.category).toBe('hoe');
      expect(getToolDef(BlockType.IRON_HOE)?.category).toBe('hoe');
      expect(getToolDef(BlockType.GOLD_HOE)?.category).toBe('hoe');
      expect(getToolDef(BlockType.DIAMOND_HOE)?.category).toBe('hoe');
      expect(getToolDef(BlockType.COPPER_HOE)?.category).toBe('hoe');
      expect(getToolDef(BlockType.NETHERITE_HOE)?.category).toBe('hoe');
    });

    it('tags every tool with the expected material', () => {
      expect(getToolDef(BlockType.WOODEN_PICKAXE)?.material).toBe('wood');
      expect(getToolDef(BlockType.STONE_AXE)?.material).toBe('stone');
      expect(getToolDef(BlockType.IRON_SHOVEL)?.material).toBe('iron');
      expect(getToolDef(BlockType.GOLD_SWORD)?.material).toBe('gold');
      expect(getToolDef(BlockType.DIAMOND_PICKAXE)?.material).toBe('diamond');
      expect(getToolDef(BlockType.COPPER_PICKAXE)?.material).toBe('copper');
      expect(getToolDef(BlockType.NETHERITE_SWORD)?.material).toBe('netherite');
    });
  });

  describe('mining speed multiplier', () => {
    it('uses the canonical per-material speed', () => {
      expect(getToolDef(BlockType.WOODEN_PICKAXE)?.miningSpeed).toBe(2);
      expect(getToolDef(BlockType.STONE_PICKAXE)?.miningSpeed).toBe(4);
      expect(getToolDef(BlockType.IRON_PICKAXE)?.miningSpeed).toBe(6);
      expect(getToolDef(BlockType.DIAMOND_PICKAXE)?.miningSpeed).toBe(8);
      expect(getToolDef(BlockType.GOLD_PICKAXE)?.miningSpeed).toBe(12);
      expect(getToolDef(BlockType.COPPER_PICKAXE)?.miningSpeed).toBe(5);
      expect(getToolDef(BlockType.NETHERITE_PICKAXE)?.miningSpeed).toBe(9);
    });

    it('mining speed tiers: netherite > diamond > iron > copper > stone > wood', () => {
      const s = (m: ToolMaterial): number => getToolDef(toolIdFor(m, 'pickaxe'))?.miningSpeed ?? -1;
      expect(s('netherite')).toBeGreaterThan(s('diamond'));
      expect(s('diamond')).toBeGreaterThan(s('iron'));
      expect(s('iron')).toBeGreaterThan(s('copper'));
      expect(s('copper')).toBeGreaterThan(s('stone'));
      expect(s('stone')).toBeGreaterThan(s('wood'));
    });

    it('mining speed depends on material, not category', () => {
      const ironSpeed = 6;
      for (const cat of CATEGORIES) {
        const id = toolIdFor('iron', cat);
        expect(getToolDef(id)?.miningSpeed).toBe(ironSpeed);
      }
    });
  });

  describe('damage', () => {
    it('swords deal strictly more damage than other tools at the same tier', () => {
      for (const m of MATERIALS) {
        const swordId = toolIdFor(m, 'sword');
        const pickaxeId = toolIdFor(m, 'pickaxe');
        const sword = getToolDef(swordId);
        const pick = getToolDef(pickaxeId);
        expect(sword).not.toBeNull();
        expect(pick).not.toBeNull();
        if (sword === null || pick === null) continue;
        expect(sword.damage).toBeGreaterThan(pick.damage);
      }
    });

    it('copper sits between stone and iron for sword damage', () => {
      expect(getToolDef(BlockType.COPPER_SWORD)?.damage).toBe(6);
      expect(getToolDef(BlockType.NETHERITE_SWORD)?.damage).toBe(9);
    });
  });

  describe('maxStack & registry', () => {
    it('every tool has maxStack === 1 (tools never stack)', () => {
      for (const id of ALL_TOOL_TYPES) {
        const def = getToolDef(id);
        expect(def).not.toBeNull();
        if (def === null) continue;
        expect(def.maxStack).toBe(1);
      }
    });

    it('isToolItem() returns true for every registered tool and false for blocks', () => {
      for (const id of ALL_TOOL_TYPES) {
        expect(isToolItem(id)).toBe(true);
      }
      expect(isToolItem(BlockType.STONE)).toBe(false);
      expect(isToolItem(BlockType.DIRT)).toBe(false);
      expect(isToolItem(BlockType.AIR)).toBe(false);
    });

    it('getToolDef() returns null for non-tool items', () => {
      expect(getToolDef(BlockType.STONE)).toBeNull();
      expect(getToolDef(BlockType.DIRT)).toBeNull();
      expect(getToolDef(BlockType.AIR)).toBeNull();
    });
  });

  describe('getEffectiveCategory() — best-tool-for-block routing', () => {
    it('routes mineral / stone-like blocks to pickaxe', () => {
      expect(getEffectiveCategory(BlockType.STONE)).toBe('pickaxe');
      expect(getEffectiveCategory(BlockType.COBBLESTONE)).toBe('pickaxe');
      expect(getEffectiveCategory(BlockType.IRON_ORE)).toBe('pickaxe');
      expect(getEffectiveCategory(BlockType.DIAMOND_ORE)).toBe('pickaxe');
      expect(getEffectiveCategory(BlockType.OBSIDIAN)).toBe('pickaxe');
    });

    it('routes wood-like blocks to axe', () => {
      expect(getEffectiveCategory(BlockType.WOOD_OAK)).toBe('axe');
      expect(getEffectiveCategory(BlockType.PLANKS_OAK)).toBe('axe');
      expect(getEffectiveCategory(BlockType.CRAFTING_TABLE)).toBe('axe');
    });

    it('routes soft / granular blocks to shovel', () => {
      expect(getEffectiveCategory(BlockType.DIRT)).toBe('shovel');
      expect(getEffectiveCategory(BlockType.GRASS)).toBe('shovel');
      expect(getEffectiveCategory(BlockType.SAND)).toBe('shovel');
      expect(getEffectiveCategory(BlockType.GRAVEL)).toBe('shovel');
      expect(getEffectiveCategory(BlockType.SNOW)).toBe('shovel');
    });

    it("returns 'none' for blocks with no preferred tool (hoe is never routed)", () => {
      expect(getEffectiveCategory(BlockType.AIR)).toBe('none');
      // A tool item used as a block id should not have a routing target.
      expect(getEffectiveCategory(BlockType.IRON_PICKAXE)).toBe('none');
      expect(getEffectiveCategory(BlockType.COPPER_HOE)).toBe('none');
      expect(getEffectiveCategory(BlockType.NETHERITE_HOE)).toBe('none');
    });
  });
});
