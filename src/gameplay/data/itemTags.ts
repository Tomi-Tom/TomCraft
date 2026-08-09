/**
 * Item tag system — Phase 2.2 foundation.
 *
 * Today crafting recipes hard-reference one BlockType per ingredient slot,
 * so a sword-of-each-wood needs 5 separately-registered recipes that share
 * the same shape. With tags, the recipe declares "I want a PLANKS"
 * and any item carrying the PLANKS tag (oak/birch/spruce planks) satisfies
 * it. Same applies to loot tables ("any LOG"), tool definitions ("any
 * SWORD"), etc.
 *
 * This module ships the tag enum + the (BlockType -> tags) lookup. The
 * actual recipe-side adoption is incremental and covered in a follow-up.
 *
 * @author Tomi-Tom
 */

import { BlockType } from '../../world/block/blockType';

export const enum ItemTag {
  WOOD = 'wood',
  PLANKS = 'planks',
  LOG = 'log',
  LEAVES = 'leaves',
  STONE = 'stone',
  ORE = 'ore',
  INGOT = 'ingot',
  GEM = 'gem',
  GLASS = 'glass',
  SAPLING = 'sapling',
  FOOD = 'food',
  TOOL = 'tool',
  PICKAXE = 'pickaxe',
  AXE = 'axe',
  SHOVEL = 'shovel',
  SWORD = 'sword',
  HOE = 'hoe',
  ARMOR_HELMET = 'armor_helmet',
  ARMOR_CHEST = 'armor_chest',
  ARMOR_LEGS = 'armor_legs',
  ARMOR_BOOTS = 'armor_boots',
  REDSTONE = 'redstone',
  DYE = 'dye',
  FUEL = 'fuel',
}

const tagsForType = new Map<BlockType, Set<ItemTag>>();

function tag(id: BlockType, ...tags: ItemTag[]): void {
  let set = tagsForType.get(id);
  if (!set) {
    set = new Set();
    tagsForType.set(id, set);
  }
  for (const t of tags) set.add(t);
}

// Logs / planks / leaves
tag(BlockType.WOOD_OAK, ItemTag.LOG, ItemTag.WOOD, ItemTag.FUEL);
tag(BlockType.WOOD_BIRCH, ItemTag.LOG, ItemTag.WOOD, ItemTag.FUEL);
tag(BlockType.WOOD_SPRUCE, ItemTag.LOG, ItemTag.WOOD, ItemTag.FUEL);
tag(BlockType.PLANKS_OAK, ItemTag.PLANKS, ItemTag.WOOD, ItemTag.FUEL);
tag(BlockType.PLANKS_BIRCH, ItemTag.PLANKS, ItemTag.WOOD, ItemTag.FUEL);
tag(BlockType.PLANKS_SPRUCE, ItemTag.PLANKS, ItemTag.WOOD, ItemTag.FUEL);

// Tools
tag(BlockType.WOODEN_PICKAXE, ItemTag.TOOL, ItemTag.PICKAXE);
tag(BlockType.STONE_PICKAXE, ItemTag.TOOL, ItemTag.PICKAXE);
tag(BlockType.IRON_PICKAXE, ItemTag.TOOL, ItemTag.PICKAXE);
tag(BlockType.GOLD_PICKAXE, ItemTag.TOOL, ItemTag.PICKAXE);
tag(BlockType.DIAMOND_PICKAXE, ItemTag.TOOL, ItemTag.PICKAXE);

tag(BlockType.WOODEN_AXE, ItemTag.TOOL, ItemTag.AXE);
tag(BlockType.STONE_AXE, ItemTag.TOOL, ItemTag.AXE);
tag(BlockType.IRON_AXE, ItemTag.TOOL, ItemTag.AXE);
tag(BlockType.GOLD_AXE, ItemTag.TOOL, ItemTag.AXE);
tag(BlockType.DIAMOND_AXE, ItemTag.TOOL, ItemTag.AXE);

tag(BlockType.WOODEN_SHOVEL, ItemTag.TOOL, ItemTag.SHOVEL);
tag(BlockType.STONE_SHOVEL, ItemTag.TOOL, ItemTag.SHOVEL);
tag(BlockType.IRON_SHOVEL, ItemTag.TOOL, ItemTag.SHOVEL);
tag(BlockType.GOLD_SHOVEL, ItemTag.TOOL, ItemTag.SHOVEL);
tag(BlockType.DIAMOND_SHOVEL, ItemTag.TOOL, ItemTag.SHOVEL);

tag(BlockType.WOODEN_SWORD, ItemTag.TOOL, ItemTag.SWORD);
tag(BlockType.STONE_SWORD, ItemTag.TOOL, ItemTag.SWORD);
tag(BlockType.IRON_SWORD, ItemTag.TOOL, ItemTag.SWORD);
tag(BlockType.GOLD_SWORD, ItemTag.TOOL, ItemTag.SWORD);
tag(BlockType.DIAMOND_SWORD, ItemTag.TOOL, ItemTag.SWORD);

// Hoes for the legacy tiers (roadmap #380-#385)
tag(BlockType.WOODEN_HOE, ItemTag.TOOL, ItemTag.HOE);
tag(BlockType.STONE_HOE, ItemTag.TOOL, ItemTag.HOE);
tag(BlockType.IRON_HOE, ItemTag.TOOL, ItemTag.HOE);
tag(BlockType.GOLD_HOE, ItemTag.TOOL, ItemTag.HOE);
tag(BlockType.DIAMOND_HOE, ItemTag.TOOL, ItemTag.HOE);

// Copper & netherite tools (incl. hoe category)
tag(BlockType.COPPER_PICKAXE, ItemTag.TOOL, ItemTag.PICKAXE);
tag(BlockType.COPPER_AXE, ItemTag.TOOL, ItemTag.AXE);
tag(BlockType.COPPER_SHOVEL, ItemTag.TOOL, ItemTag.SHOVEL);
tag(BlockType.COPPER_HOE, ItemTag.TOOL, ItemTag.HOE);
tag(BlockType.COPPER_SWORD, ItemTag.TOOL, ItemTag.SWORD);

tag(BlockType.NETHERITE_PICKAXE, ItemTag.TOOL, ItemTag.PICKAXE);
tag(BlockType.NETHERITE_AXE, ItemTag.TOOL, ItemTag.AXE);
tag(BlockType.NETHERITE_SHOVEL, ItemTag.TOOL, ItemTag.SHOVEL);
tag(BlockType.NETHERITE_HOE, ItemTag.TOOL, ItemTag.HOE);
tag(BlockType.NETHERITE_SWORD, ItemTag.TOOL, ItemTag.SWORD);

// Stone family
tag(BlockType.STONE, ItemTag.STONE);
tag(BlockType.COBBLESTONE, ItemTag.STONE);

// Ores → ingots/gems
tag(BlockType.IRON_ORE, ItemTag.ORE);
tag(BlockType.GOLD_ORE, ItemTag.ORE);
tag(BlockType.COAL_ORE, ItemTag.ORE);
tag(BlockType.DIAMOND_ORE, ItemTag.ORE);
tag(BlockType.IRON_INGOT, ItemTag.INGOT);
tag(BlockType.GOLD_INGOT, ItemTag.INGOT);
tag(BlockType.COPPER_INGOT, ItemTag.INGOT);
tag(BlockType.NETHERITE_INGOT, ItemTag.INGOT);
tag(BlockType.DIAMOND, ItemTag.GEM);
tag(BlockType.COAL, ItemTag.FUEL);

// Glass
tag(BlockType.GLASS, ItemTag.GLASS);

/** Returns all tags for the given item, or an empty set if untagged. */
export function tagsOf(item: BlockType): ReadonlySet<ItemTag> {
  return tagsForType.get(item) ?? EMPTY_SET;
}

/** True iff the item carries the given tag. */
export function hasTag(item: BlockType, t: ItemTag): boolean {
  return tagsForType.get(item)?.has(t) ?? false;
}

/** Returns every item that carries the given tag. O(n) — cache caller-side
 *  if called in a hot path. */
export function itemsWithTag(t: ItemTag): BlockType[] {
  const out: BlockType[] = [];
  for (const [item, tags] of tagsForType) {
    if (tags.has(t)) out.push(item);
  }
  return out;
}

const EMPTY_SET: ReadonlySet<ItemTag> = new Set();
