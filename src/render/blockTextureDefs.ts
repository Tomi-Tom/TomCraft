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
  registerDoors(r);
}

function registerDoors(r: TexRegistrar): void {
  const { topBottomSides, defBlock } = r;
  defBlock(BlockType.DOOR_OAK, topBottomSides('door_oak_top', 'door_oak_top', 'door_oak_side'));
  defBlock(
    BlockType.DOOR_BIRCH,
    topBottomSides('door_birch_top', 'door_birch_top', 'door_birch_side'),
  );
  defBlock(
    BlockType.DOOR_SPRUCE,
    topBottomSides('door_spruce_top', 'door_spruce_top', 'door_spruce_side'),
  );
  defBlock(
    BlockType.DOOR_OAK_OPEN,
    topBottomSides('door_oak_top', 'door_oak_top', 'door_oak_open_side'),
  );
  defBlock(
    BlockType.DOOR_BIRCH_OPEN,
    topBottomSides('door_birch_top', 'door_birch_top', 'door_birch_open_side'),
  );
  defBlock(
    BlockType.DOOR_SPRUCE_OPEN,
    topBottomSides('door_spruce_top', 'door_spruce_top', 'door_spruce_open_side'),
  );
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
  const { allFaces, topBottomSides, defBlock, defCross } = r;
  defCross(BlockType.RAIL, 'rail');
  defCross(BlockType.POWERED_RAIL, 'powered_rail');
  defCross(BlockType.POWERED_RAIL_ON, 'powered_rail_on');
  defBlock(BlockType.IRON_DOOR, topBottomSides('iron_door_top', 'iron_door_top', 'iron_door_side'));
  defBlock(
    BlockType.IRON_DOOR_OPEN,
    topBottomSides('iron_door_top', 'iron_door_top', 'iron_door_open_side'),
  );
  defBlock(BlockType.TRAPDOOR_OAK, allFaces('trapdoor_oak'));
  defBlock(BlockType.TRAPDOOR_OAK_OPEN, allFaces('trapdoor_oak_open'));
  defBlock(BlockType.FENCE_GATE_OAK, allFaces('fence_gate_oak'));
  defBlock(BlockType.FENCE_GATE_OAK_OPEN, allFaces('fence_gate_oak_open'));
}

export function registerAllBlockTextures(r: TexRegistrar): void {
  registerNaturalBlocks(r);
  registerNaturalExtras(r);
  registerBuildingBasic(r);
  registerBuildingExtras(r);
  registerRedstone(r);
  registerMechanical(r);
}
