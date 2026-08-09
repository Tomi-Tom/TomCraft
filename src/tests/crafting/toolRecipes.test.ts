/**
 * Tool-recipe coverage for roadmap #380-#385.
 *
 * Pins:
 *   - COPPER_INGOT / NETHERITE_INGOT exist as BlockType ids.
 *   - copper & netherite tool sets are registered (getToolDef non-null) and
 *     tagged with the expected material.
 *   - hoes for every tier (wood/stone/iron/gold/diamond/copper/netherite) are
 *     registered as tools with category 'hoe'.
 *   - matchRecipe resolves the copper/netherite pickaxe, sword and hoe grids
 *     (including the mirrored hoe shape) to the right BlockType.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { matchRecipe } from '../../gameplay/crafting/craftingResolver';
import { getToolDef, isToolItem } from '../../gameplay/systems/toolDefs';
import { BlockType } from '../../world/block/blockType';

const S = BlockType.STICK;
const _ = null;

describe('copper & netherite ingots', () => {
  it('exposes COPPER_INGOT and NETHERITE_INGOT ids', () => {
    expect(BlockType.COPPER_INGOT).toBe(275);
    expect(BlockType.NETHERITE_INGOT).toBe(276);
  });
});

describe('copper / netherite tool registration', () => {
  const COPPER_TOOLS = [
    BlockType.COPPER_PICKAXE,
    BlockType.COPPER_AXE,
    BlockType.COPPER_SHOVEL,
    BlockType.COPPER_HOE,
    BlockType.COPPER_SWORD,
  ];
  const NETHERITE_TOOLS = [
    BlockType.NETHERITE_PICKAXE,
    BlockType.NETHERITE_AXE,
    BlockType.NETHERITE_SHOVEL,
    BlockType.NETHERITE_HOE,
    BlockType.NETHERITE_SWORD,
  ];

  it('registers every copper tool with material copper', () => {
    for (const id of COPPER_TOOLS) {
      const def = getToolDef(id);
      expect(def).not.toBeNull();
      expect(def?.material).toBe('copper');
      expect(isToolItem(id)).toBe(true);
    }
  });

  it('registers every netherite tool with material netherite', () => {
    for (const id of NETHERITE_TOOLS) {
      const def = getToolDef(id);
      expect(def).not.toBeNull();
      expect(def?.material).toBe('netherite');
      expect(isToolItem(id)).toBe(true);
    }
  });
});

describe('hoe registration across all tiers', () => {
  const HOES: ReadonlyArray<{ id: number; material: string }> = [
    { id: BlockType.WOODEN_HOE, material: 'wood' },
    { id: BlockType.STONE_HOE, material: 'stone' },
    { id: BlockType.IRON_HOE, material: 'iron' },
    { id: BlockType.GOLD_HOE, material: 'gold' },
    { id: BlockType.DIAMOND_HOE, material: 'diamond' },
    { id: BlockType.COPPER_HOE, material: 'copper' },
    { id: BlockType.NETHERITE_HOE, material: 'netherite' },
  ];

  it('every tier has a registered hoe with category hoe', () => {
    for (const { id, material } of HOES) {
      const def = getToolDef(id);
      expect(def).not.toBeNull();
      expect(def?.category).toBe('hoe');
      expect(def?.material).toBe(material);
      expect(isToolItem(id)).toBe(true);
    }
  });
});

describe('copper / netherite crafting recipes', () => {
  it('crafts a COPPER_PICKAXE from 3 copper ingots + 2 sticks', () => {
    const CI = BlockType.COPPER_INGOT;
    const grid = [
      [CI, CI, CI],
      [_, S, _],
      [_, S, _],
    ];
    const result = matchRecipe(grid, 3);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.COPPER_PICKAXE);
  });

  it('crafts a NETHERITE_PICKAXE from 3 netherite ingots + 2 sticks', () => {
    const NI = BlockType.NETHERITE_INGOT;
    const grid = [
      [NI, NI, NI],
      [_, S, _],
      [_, S, _],
    ];
    const result = matchRecipe(grid, 3);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.NETHERITE_PICKAXE);
  });

  it('crafts a COPPER_SWORD from 2 copper ingots + 1 stick', () => {
    const CI = BlockType.COPPER_INGOT;
    const grid = [
      [_, CI, _],
      [_, CI, _],
      [_, S, _],
    ];
    const result = matchRecipe(grid, 3);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.COPPER_SWORD);
  });

  it('crafts a COPPER_HOE from 2 copper ingots + 2 sticks (vanilla L)', () => {
    const CI = BlockType.COPPER_INGOT;
    const grid = [
      [CI, CI, _],
      [_, S, _],
      [_, S, _],
    ];
    const result = matchRecipe(grid, 3);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.COPPER_HOE);
  });

  it('crafts a NETHERITE_HOE from the mirrored hoe shape', () => {
    const NI = BlockType.NETHERITE_INGOT;
    const grid = [
      [_, NI, NI],
      [_, S, _],
      [_, S, _],
    ];
    const result = matchRecipe(grid, 3);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.NETHERITE_HOE);
  });

  it('crafts a WOODEN_HOE from any planks (ItemTag.PLANKS)', () => {
    const grid = [
      [BlockType.PLANKS_OAK, BlockType.PLANKS_OAK, _],
      [_, S, _],
      [_, S, _],
    ];
    const result = matchRecipe(grid, 3);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.WOODEN_HOE);
  });

  it('crafts an IRON_HOE from 2 iron ingots + 2 sticks', () => {
    const II = BlockType.IRON_INGOT;
    const grid = [
      [II, II, _],
      [_, S, _],
      [_, S, _],
    ];
    const result = matchRecipe(grid, 3);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.IRON_HOE);
  });
});
