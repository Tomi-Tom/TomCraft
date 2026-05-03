/**
 * Phase 7.A — coverage for src/gameplay/systems/toolDefs.ts.
 *
 * Pins:
 *   - per-material durability tier (wood / stone / iron / gold / diamond)
 *   - tool category routing (pickaxe / axe / shovel / sword)
 *   - mining speed multiplier per material (gold > diamond > iron > stone > wood)
 *   - sword damage > other tool damage at the same tier
 *   - best-tool-for-block via getEffectiveCategory()
 *   - maxStack = 1 for every tool
 *   - registry membership via isToolItem()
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

const MATERIALS: readonly ToolMaterial[] = ['wood', 'stone', 'iron', 'gold', 'diamond'];
const CATEGORIES: readonly ToolCategory[] = ['pickaxe', 'axe', 'shovel', 'sword'];

const ALL_TOOL_TYPES: readonly number[] = [
  BlockType.WOODEN_PICKAXE,
  BlockType.WOODEN_AXE,
  BlockType.WOODEN_SHOVEL,
  BlockType.WOODEN_SWORD,
  BlockType.STONE_PICKAXE,
  BlockType.STONE_AXE,
  BlockType.STONE_SHOVEL,
  BlockType.STONE_SWORD,
  BlockType.IRON_PICKAXE,
  BlockType.IRON_AXE,
  BlockType.IRON_SHOVEL,
  BlockType.IRON_SWORD,
  BlockType.GOLD_PICKAXE,
  BlockType.GOLD_AXE,
  BlockType.GOLD_SHOVEL,
  BlockType.GOLD_SWORD,
  BlockType.DIAMOND_PICKAXE,
  BlockType.DIAMOND_AXE,
  BlockType.DIAMOND_SHOVEL,
  BlockType.DIAMOND_SWORD,
];

describe('toolDefs', () => {
  describe('getToolDef() — per-material durability tier', () => {
    it('returns the canonical durability for each material (pickaxe witness)', () => {
      expect(getToolDef(BlockType.WOODEN_PICKAXE)?.durability).toBe(60);
      expect(getToolDef(BlockType.STONE_PICKAXE)?.durability).toBe(132);
      expect(getToolDef(BlockType.IRON_PICKAXE)?.durability).toBe(251);
      expect(getToolDef(BlockType.GOLD_PICKAXE)?.durability).toBe(33);
      expect(getToolDef(BlockType.DIAMOND_PICKAXE)?.durability).toBe(1562);
    });

    it('material drives durability — same value across all categories of one material', () => {
      const ironMax = 251;
      expect(getToolDef(BlockType.IRON_PICKAXE)?.durability).toBe(ironMax);
      expect(getToolDef(BlockType.IRON_AXE)?.durability).toBe(ironMax);
      expect(getToolDef(BlockType.IRON_SHOVEL)?.durability).toBe(ironMax);
      expect(getToolDef(BlockType.IRON_SWORD)?.durability).toBe(ironMax);
    });
  });

  describe('getToolDef() — category & material tagging', () => {
    it('tags every tool with the expected category', () => {
      expect(getToolDef(BlockType.WOODEN_PICKAXE)?.category).toBe('pickaxe');
      expect(getToolDef(BlockType.IRON_AXE)?.category).toBe('axe');
      expect(getToolDef(BlockType.DIAMOND_SHOVEL)?.category).toBe('shovel');
      expect(getToolDef(BlockType.GOLD_SWORD)?.category).toBe('sword');
    });

    it('tags every tool with the expected material', () => {
      expect(getToolDef(BlockType.WOODEN_PICKAXE)?.material).toBe('wood');
      expect(getToolDef(BlockType.STONE_AXE)?.material).toBe('stone');
      expect(getToolDef(BlockType.IRON_SHOVEL)?.material).toBe('iron');
      expect(getToolDef(BlockType.GOLD_SWORD)?.material).toBe('gold');
      expect(getToolDef(BlockType.DIAMOND_PICKAXE)?.material).toBe('diamond');
    });
  });

  describe('mining speed multiplier', () => {
    it('uses the canonical per-material speed (gold fastest, wood slowest)', () => {
      expect(getToolDef(BlockType.WOODEN_PICKAXE)?.miningSpeed).toBe(2);
      expect(getToolDef(BlockType.STONE_PICKAXE)?.miningSpeed).toBe(4);
      expect(getToolDef(BlockType.IRON_PICKAXE)?.miningSpeed).toBe(6);
      expect(getToolDef(BlockType.DIAMOND_PICKAXE)?.miningSpeed).toBe(8);
      expect(getToolDef(BlockType.GOLD_PICKAXE)?.miningSpeed).toBe(12);
    });

    it('mining speed depends on material, not category', () => {
      const ironSpeed = 6;
      for (const cat of CATEGORIES) {
        const id = (() => {
          if (cat === 'pickaxe') return BlockType.IRON_PICKAXE;
          if (cat === 'axe') return BlockType.IRON_AXE;
          if (cat === 'shovel') return BlockType.IRON_SHOVEL;
          return BlockType.IRON_SWORD;
        })();
        expect(getToolDef(id)?.miningSpeed).toBe(ironSpeed);
      }
    });
  });

  describe('damage', () => {
    it('swords deal strictly more damage than other tools at the same tier', () => {
      for (const m of MATERIALS) {
        const swordId = (() => {
          if (m === 'wood') return BlockType.WOODEN_SWORD;
          if (m === 'stone') return BlockType.STONE_SWORD;
          if (m === 'iron') return BlockType.IRON_SWORD;
          if (m === 'gold') return BlockType.GOLD_SWORD;
          return BlockType.DIAMOND_SWORD;
        })();
        const pickaxeId = (() => {
          if (m === 'wood') return BlockType.WOODEN_PICKAXE;
          if (m === 'stone') return BlockType.STONE_PICKAXE;
          if (m === 'iron') return BlockType.IRON_PICKAXE;
          if (m === 'gold') return BlockType.GOLD_PICKAXE;
          return BlockType.DIAMOND_PICKAXE;
        })();
        const sword = getToolDef(swordId);
        const pick = getToolDef(pickaxeId);
        expect(sword).not.toBeNull();
        expect(pick).not.toBeNull();
        if (sword === null || pick === null) continue;
        expect(sword.damage).toBeGreaterThan(pick.damage);
      }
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

    it("returns 'none' for blocks with no preferred tool", () => {
      expect(getEffectiveCategory(BlockType.AIR)).toBe('none');
      // A tool item used as a block id should not have a routing target.
      expect(getEffectiveCategory(BlockType.IRON_PICKAXE)).toBe('none');
    });
  });
});
