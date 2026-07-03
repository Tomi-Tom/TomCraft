/**
 * Block-to-face-texture definitions.
 * Maps each BlockType to its 6 face texture indices in the flat atlas.
 */

import { BlockType } from '../world/block/blockType';
import type { FaceTex, TexRegistrar } from './textureAtlas';

/** Helper: front face has unique texture, other sides share one, top/bottom share one. */
function frontUnique(r: TexRegistrar, topBot: string, side: string, front: string): FaceTex {
  const tb = r.tex(topBot),
    s = r.tex(side),
    f = r.tex(front);
  return [tb, tb, f, s, s, s];
}

function registerNaturalBlocks(r: TexRegistrar): void {
  const { allFaces, topSides, topBottomSides, defBlock } = r;
  defBlock(BlockType.GRASS, topBottomSides('grass_top', 'dirt', 'grass_side'));
  defBlock(BlockType.DIRT, allFaces('dirt'));
  defBlock(BlockType.STONE, allFaces('stone'));
  defBlock(BlockType.SAND, allFaces('sand'));
  defBlock(BlockType.WATER, allFaces('water'));
  defBlock(BlockType.FLOWING_WATER, allFaces('water'));
  defBlock(BlockType.WOOD_OAK, topSides('wood_top', 'wood_side'));
  defBlock(BlockType.LEAVES_OAK, allFaces('leaves'));
  defBlock(BlockType.BEDROCK, allFaces('bedrock'));
  defBlock(BlockType.COBBLESTONE, allFaces('cobblestone'));
  defBlock(BlockType.GRAVEL, allFaces('gravel'));
  defBlock(BlockType.COAL_ORE, allFaces('coal_ore'));
  defBlock(BlockType.IRON_ORE, allFaces('iron_ore'));
  defBlock(BlockType.SNOW_GRASS, topBottomSides('snow_grass_top', 'dirt', 'snow_grass_side'));
  defBlock(BlockType.WOOD_BIRCH, topSides('birch_wood_top', 'birch_wood_side'));
  defBlock(BlockType.LEAVES_BIRCH, allFaces('birch_leaves'));
}

function registerNaturalExtras(r: TexRegistrar): void {
  const { allFaces, topSides, topBottomSides, defBlock, defCross } = r;
  defBlock(BlockType.WOOD_SPRUCE, topSides('spruce_wood_top', 'spruce_wood_side'));
  defBlock(BlockType.LEAVES_SPRUCE, allFaces('spruce_leaves'));
  defBlock(BlockType.PODZOL, topBottomSides('podzol_top', 'dirt', 'podzol_side'));
  defBlock(BlockType.CACTUS, topBottomSides('cactus_top', 'cactus_bottom', 'cactus_side'));
  defBlock(BlockType.RED_SAND, allFaces('red_sand'));
  defBlock(BlockType.PLANKS_OAK, allFaces('oak_planks'));
  defBlock(BlockType.GLASS, allFaces('glass'));
  defBlock(BlockType.SANDSTONE, allFaces('sandstone'));
  defBlock(BlockType.STONE_BRICKS, allFaces('stone_bricks'));
  defBlock(
    BlockType.CRAFTING_TABLE,
    frontUnique(r, 'crafting_table_top', 'oak_planks', 'crafting_table_front'),
  );
  defBlock(BlockType.GOLD_ORE, allFaces('gold_ore'));
  defBlock(BlockType.DIAMOND_ORE, allFaces('diamond_ore'));
  defBlock(BlockType.GRANITE, allFaces('granite'));
  defBlock(BlockType.DIORITE, allFaces('diorite'));
  defBlock(BlockType.ANDESITE, allFaces('andesite'));
  defBlock(BlockType.REDSTONE_ORE, allFaces('redstone_ore'));
  defBlock(BlockType.LAPIS_ORE, allFaces('lapis_ore'));
  defBlock(BlockType.EMERALD_ORE, allFaces('emerald_ore'));
  defBlock(BlockType.IRON_BLOCK, allFaces('iron_block'));
  defBlock(BlockType.GOLD_BLOCK, allFaces('gold_block'));
  defBlock(BlockType.DIAMOND_BLOCK, allFaces('diamond_block'));
  defBlock(BlockType.EMERALD_BLOCK, allFaces('emerald_block'));
  defBlock(BlockType.REDSTONE_BLOCK, allFaces('redstone_block'));
  defBlock(BlockType.LAPIS_BLOCK, allFaces('lapis_block'));
  defBlock(BlockType.COAL_BLOCK, allFaces('coal_block'));
  defBlock(BlockType.NETHERITE_BLOCK, allFaces('netherite_block'));
  defBlock(BlockType.WHITE_CONCRETE, allFaces('white_concrete'));
  defBlock(BlockType.RED_CONCRETE, allFaces('red_concrete'));
  defBlock(BlockType.BLUE_CONCRETE, allFaces('blue_concrete'));
  defBlock(BlockType.GREEN_CONCRETE, allFaces('green_concrete'));
  defBlock(BlockType.YELLOW_CONCRETE, allFaces('yellow_concrete'));
  defBlock(BlockType.BLACK_CONCRETE, allFaces('black_concrete'));
  defBlock(BlockType.BRICKS, allFaces('bricks'));
  defBlock(BlockType.CRACKED_STONE_BRICKS, allFaces('cracked_stone_bricks'));
  defBlock(BlockType.CHISELED_STONE_BRICKS, allFaces('chiseled_stone_bricks'));
  defBlock(BlockType.NETHER_BRICKS, allFaces('nether_bricks'));
  defBlock(BlockType.RED_NETHER_BRICKS, allFaces('red_nether_bricks'));
  defBlock(BlockType.NETHERRACK, allFaces('netherrack'));
  defBlock(BlockType.END_STONE, allFaces('end_stone'));
  defBlock(BlockType.PURPUR_BLOCK, allFaces('purpur_block'));
  defBlock(BlockType.WHITE_TERRACOTTA, allFaces('white_terracotta'));
  defBlock(BlockType.ORANGE_TERRACOTTA, allFaces('orange_terracotta'));
  defBlock(BlockType.PINK_TERRACOTTA, allFaces('pink_terracotta'));
  defBlock(BlockType.RED_WOOL, allFaces('red_wool'));
  defBlock(BlockType.BLUE_WOOL, allFaces('blue_wool'));
  defBlock(BlockType.GREEN_WOOL, allFaces('green_wool'));
  defBlock(BlockType.YELLOW_WOOL, allFaces('yellow_wool'));
  defBlock(BlockType.BLACK_WOOL, allFaces('black_wool'));
  defBlock(BlockType.PINK_WOOL, allFaces('pink_wool'));
  defBlock(BlockType.CYAN_WOOL, allFaces('cyan_wool'));
  defCross(BlockType.TALL_GRASS, 'tall_grass');
  defCross(BlockType.FLOWER_RED, 'rose');
  defCross(BlockType.DANDELION, 'dandelion');
  defCross(BlockType.FERN, 'fern');
  defCross(BlockType.POPPY, 'poppy');
}

function registerBuildingBasic(r: TexRegistrar): void {
  const { allFaces, topBottomSides, defBlock } = r;
  defBlock(BlockType.SNOW_BLOCK, allFaces('snow_block'));
  defBlock(BlockType.MOSSY_STONE_BRICKS, allFaces('mossy_stone_bricks'));
  defBlock(BlockType.PLANKS_SPRUCE, allFaces('spruce_planks'));
  defBlock(BlockType.PLANKS_BIRCH, allFaces('birch_planks'));
  defBlock(BlockType.FENCE, allFaces('fence'));
  defBlock(BlockType.LADDER, allFaces('ladder'));
  defBlock(BlockType.LANTERN, allFaces('lantern'));
  defBlock(BlockType.WOOL, allFaces('wool'));
  defBlock(BlockType.RED_SANDSTONE, allFaces('red_sandstone'));
  defBlock(BlockType.FARMLAND, topBottomSides('farmland_top', 'dirt', 'farmland_side'));
  defBlock(BlockType.LAVA, allFaces('lava'));
  defBlock(BlockType.FLOWING_LAVA, allFaces('lava'));
  defBlock(BlockType.TORCH, allFaces('torch'));
}

function registerBuildingExtras(r: TexRegistrar): void {
  const { tex, allFaces, topBottomSides, defBlock } = r;
  defBlock(BlockType.CHEST, topBottomSides('chest_top', 'chest_bottom', 'chest_side'));
  const fs = tex('furnace_top');
  defBlock(BlockType.FURNACE, [fs, fs, tex('furnace_front'), fs, fs, fs]);
  defBlock(BlockType.FURNACE_LIT, [fs, fs, tex('furnace_lit_front'), fs, fs, fs]);
  defBlock(BlockType.BED_HEAD, topBottomSides('bed_head_top', 'bed_head_bottom', 'bed_head_side'));
  defBlock(BlockType.BED_FOOT, topBottomSides('bed_foot_top', 'bed_foot_bottom', 'bed_foot_side'));
  for (const [bt, t] of [
    [BlockType.SLAB_OAK, 'oak_planks'],
    [BlockType.SLAB_STONE, 'stone'],
    [BlockType.SLAB_COBBLE, 'cobblestone'],
    [BlockType.STAIRS_OAK, 'oak_planks'],
    [BlockType.STAIRS_STONE, 'stone'],
    [BlockType.STAIRS_COBBLE, 'cobblestone'],
  ] as const)
    defBlock(bt, allFaces(t));
  defBlock(BlockType.SPAWNER, allFaces('spawner'));
  defBlock(BlockType.TNT, topBottomSides('tnt_top', 'tnt_bottom', 'tnt_side'));
  defBlock(BlockType.SIGN, allFaces('oak_planks'));
}

function registerRedstone(r: TexRegistrar): void {
  const { allFaces, topBottomSides, defBlock, defCross } = r;
  defCross(BlockType.REDSTONE_DUST, 'redstone_dust');
  defBlock(BlockType.REDSTONE_TORCH, allFaces('redstone_torch'));
  defBlock(BlockType.REDSTONE_TORCH_OFF, allFaces('redstone_torch_off'));
  defBlock(BlockType.LEVER, allFaces('lever'));
  defBlock(BlockType.BUTTON_STONE, allFaces('stone'));
  defBlock(BlockType.BUTTON_WOOD, allFaces('oak_planks'));
  defBlock(BlockType.PRESSURE_PLATE_STONE, allFaces('stone'));
  defBlock(BlockType.PRESSURE_PLATE_WOOD, allFaces('oak_planks'));
  defBlock(BlockType.REPEATER, allFaces('repeater'));
  defBlock(BlockType.REPEATER_ON, allFaces('repeater_on'));
  defBlock(BlockType.COMPARATOR, allFaces('comparator'));
  defBlock(BlockType.COMPARATOR_ON, allFaces('comparator_on'));
  defBlock(BlockType.REDSTONE_LAMP, allFaces('redstone_lamp'));
  defBlock(BlockType.REDSTONE_LAMP_ON, allFaces('redstone_lamp_on'));
  defBlock(BlockType.PISTON, topBottomSides('piston_top', 'piston_top', 'piston_side'));
  defBlock(
    BlockType.STICKY_PISTON,
    topBottomSides('sticky_piston_top', 'piston_top', 'piston_side'),
  );
  defBlock(BlockType.PISTON_HEAD, allFaces('piston_head'));
  defBlock(BlockType.DISPENSER, frontUnique(r, 'furnace_top', 'furnace_top', 'dispenser_front'));
  defBlock(BlockType.DROPPER, frontUnique(r, 'furnace_top', 'furnace_top', 'dropper_front'));
}

function registerMechanical(r: TexRegistrar): void {
  const { defCross } = r;
  defCross(BlockType.RAIL, 'rail');
  defCross(BlockType.POWERED_RAIL, 'powered_rail');
  defCross(BlockType.POWERED_RAIL_ON, 'powered_rail_on');
}

export function registerAllBlockTextures(r: TexRegistrar): void {
  registerNaturalBlocks(r);
  registerNaturalExtras(r);
  registerBuildingBasic(r);
  registerBuildingExtras(r);
  registerRedstone(r);
  registerMechanical(r);
}
