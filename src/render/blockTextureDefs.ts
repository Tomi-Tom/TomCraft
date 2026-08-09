/**
 * Block-to-face-texture definitions.
 * Maps each BlockType to its 6 face texture indices in the flat atlas.
 *
 * @author Tomi-Tom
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
  // ── Simple blocks wave (issues #45,#47,#49,#51,#77) ──
  defBlock(BlockType.WOOD_JUNGLE, topSides('jungle_wood_top', 'jungle_wood_side'));
  defBlock(BlockType.WOOD_ACACIA, topSides('acacia_wood_top', 'acacia_wood_side'));
  defBlock(BlockType.WOOD_DARK_OAK, topSides('dark_oak_wood_top', 'dark_oak_wood_side'));
  defBlock(BlockType.WOOD_MANGROVE, topSides('mangrove_wood_top', 'mangrove_wood_side'));
  defBlock(BlockType.LEAVES_CHERRY, allFaces('cherry_leaves'));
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
  // ── Simple blocks wave (issues #67,#69) ──
  defBlock(BlockType.PLANKS_JUNGLE, allFaces('jungle_planks'));
  defBlock(BlockType.PLANKS_CHERRY, allFaces('cherry_planks'));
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

function registerNaturalWave3(r: TexRegistrar): void {
  const { defBlock, topSides, topBottomSides, defCross } = r;
  // ── Natural blocks with distinct top/side (issues #233,#235,#237) ──
  defBlock(BlockType.PUMPKIN, topSides('pumpkin_top', 'pumpkin_side'));
  defBlock(BlockType.CARVED_PUMPKIN, topSides('pumpkin_front', 'pumpkin_side'));
  defBlock(BlockType.MELON, topSides('melon_top', 'melon_side'));
  // ── Cobweb: cross-sprite, transparent (issue #243) ──
  defCross(BlockType.COBWEB, 'cobweb');
  // ── Block wave 4 natural blocks (issues #15,#53,#57) ──
  defBlock(BlockType.MYCELIUM, topBottomSides('mycelium_top', 'dirt', 'mycelium_side'));
  defBlock(BlockType.CHERRY_WOOD, topSides('cherry_wood_top', 'cherry_wood_side'));
  defCross(BlockType.SCARLET, 'scarlet');
}

// Roadmap blocks with a single all-faces texture. Data table kept at module
// scope so registerRoadmapBlocks stays tiny as the roster grows.
const ROADMAP_ALLFACES_BLOCKS: readonly [BlockType, string][] = [
  [BlockType.GRANITE, 'granite'],
  [BlockType.DIORITE, 'diorite'],
  [BlockType.ANDESITE, 'andesite'],
  [BlockType.REDSTONE_ORE, 'redstone_ore'],
  [BlockType.LAPIS_ORE, 'lapis_ore'],
  [BlockType.EMERALD_ORE, 'emerald_ore'],
  [BlockType.IRON_BLOCK, 'iron_block'],
  [BlockType.GOLD_BLOCK, 'gold_block'],
  [BlockType.DIAMOND_BLOCK, 'diamond_block'],
  [BlockType.EMERALD_BLOCK, 'emerald_block'],
  [BlockType.REDSTONE_BLOCK, 'redstone_block'],
  [BlockType.LAPIS_BLOCK, 'lapis_block'],
  [BlockType.COAL_BLOCK, 'coal_block'],
  [BlockType.NETHERITE_BLOCK, 'netherite_block'],
  [BlockType.WHITE_CONCRETE, 'white_concrete'],
  [BlockType.RED_CONCRETE, 'red_concrete'],
  [BlockType.BLUE_CONCRETE, 'blue_concrete'],
  [BlockType.GREEN_CONCRETE, 'green_concrete'],
  [BlockType.YELLOW_CONCRETE, 'yellow_concrete'],
  [BlockType.BLACK_CONCRETE, 'black_concrete'],
  [BlockType.BRICKS, 'bricks'],
  [BlockType.CRACKED_STONE_BRICKS, 'cracked_stone_bricks'],
  [BlockType.CHISELED_STONE_BRICKS, 'chiseled_stone_bricks'],
  [BlockType.NETHER_BRICKS, 'nether_bricks'],
  [BlockType.RED_NETHER_BRICKS, 'red_nether_bricks'],
  [BlockType.NETHERRACK, 'netherrack'],
  [BlockType.END_STONE, 'end_stone'],
  [BlockType.PURPUR_BLOCK, 'purpur_block'],
  [BlockType.WHITE_TERRACOTTA, 'white_terracotta'],
  [BlockType.ORANGE_TERRACOTTA, 'orange_terracotta'],
  [BlockType.PINK_TERRACOTTA, 'pink_terracotta'],
  [BlockType.RED_WOOL, 'red_wool'],
  [BlockType.BLUE_WOOL, 'blue_wool'],
  [BlockType.GREEN_WOOL, 'green_wool'],
  [BlockType.YELLOW_WOOL, 'yellow_wool'],
  [BlockType.BLACK_WOOL, 'black_wool'],
  [BlockType.PINK_WOOL, 'pink_wool'],
  [BlockType.CYAN_WOOL, 'cyan_wool'],
  [BlockType.NETHER_QUARTZ_ORE, 'nether_quartz_ore'],
  [BlockType.QUARTZ_BLOCK, 'quartz_block_side'],
  [BlockType.PACKED_ICE, 'packed_ice'],
  [BlockType.BLUE_ICE, 'blue_ice'],
  [BlockType.HONEYCOMB_BLOCK, 'honeycomb_block'],
  [BlockType.SOUL_SAND, 'soul_sand'],
  [BlockType.SOUL_SOIL, 'soul_soil'],
  // ── End dimension blocks (P3-1) ── temporary textures reusing end_stone
  // until dedicated End textures ship.
  [BlockType.END_PORTAL_FRAME, 'end_stone'],
  [BlockType.DRAGON_EGG, 'end_stone'],
  [BlockType.END_CRYSTAL, 'end_stone'],
  [BlockType.END_PORTAL, 'end_stone'],
  // ── Simple blocks wave (issues #27,#83,#133,#135,#137,#139,#141,#143,#145) ──
  [BlockType.COPPER_ORE, 'copper_ore'],
  [BlockType.SMOOTH_SANDSTONE, 'smooth_sandstone'],
  [BlockType.TINTED_GLASS, 'tinted_glass'],
  [BlockType.GLASS_PANE, 'glass_pane'],
  [BlockType.WHITE_STAINED_GLASS, 'white_stained_glass'],
  [BlockType.RED_STAINED_GLASS, 'red_stained_glass'],
  [BlockType.BLUE_STAINED_GLASS, 'blue_stained_glass'],
  [BlockType.GREEN_STAINED_GLASS, 'green_stained_glass'],
  [BlockType.BLACK_STAINED_GLASS, 'black_stained_glass'],
  // ── Light-emitting blocks (issues #197,#199,#311,#313,#315,#317) ──
  [BlockType.GLOWSTONE, 'glowstone'],
  [BlockType.MAGMA_BLOCK, 'magma'],
  [BlockType.SOUL_LANTERN, 'soul_lantern'],
  [BlockType.CAMPFIRE, 'campfire_side'],
  [BlockType.SOUL_CAMPFIRE, 'soul_campfire_side'],
  [BlockType.CANDLE, 'candle'],
  [BlockType.SEA_LANTERN, 'sea_lantern'],
  [BlockType.SHROOMLIGHT, 'shroomlight'],
  // ── Natural & construction blocks wave (issues #147,#175,#193,#213,#215,#217,#219,#229,#245) ──
  [BlockType.WHITE_WOOL, 'white_wool'],
  [BlockType.WHITE_CONCRETE_POWDER, 'white_concrete_powder'],
  [BlockType.CRYING_OBSIDIAN, 'crying_obsidian'],
  [BlockType.CALCITE, 'calcite'],
  [BlockType.TUFF, 'tuff'],
  [BlockType.AMETHYST_BLOCK, 'amethyst_block'],
  [BlockType.AMETHYST_GEODE, 'amethyst_block'],
  [BlockType.PEAT, 'peat'],
  [BlockType.POWDER_SNOW, 'powder_snow'],
  [BlockType.BEEHIVE, 'beehive_side'],
  // ── Block wave 4: copper, deepslate ores, bamboo, biotorche (issues #55,#59,#97,#99,#101,#103,#109,#125,#127,#129) ──
  [BlockType.COPPER_BLOCK, 'copper_block'],
  [BlockType.OXIDIZED_COPPER, 'oxidized_copper'],
  [BlockType.WAXED_COPPER, 'waxed_copper'],
  [BlockType.CUT_COPPER, 'cut_copper'],
  [BlockType.ANCIENT_DEBRIS, 'ancient_debris'],
  [BlockType.DEEPSLATE_IRON_ORE, 'deepslate_iron_ore'],
  [BlockType.DEEPSLATE_GOLD_ORE, 'deepslate_gold_ore'],
  [BlockType.DEEPSLATE_DIAMOND_ORE, 'deepslate_diamond_ore'],
  [BlockType.BAMBOO, 'bamboo'],
  [BlockType.BIOTORCHE, 'biotorche'],
];

function registerRoadmapBlocks(r: TexRegistrar): void {
  for (const [bt, name] of ROADMAP_ALLFACES_BLOCKS) r.defBlock(bt, r.allFaces(name));
}

export function registerAllBlockTextures(r: TexRegistrar): void {
  registerNaturalBlocks(r);
  registerNaturalExtras(r);
  registerBuildingBasic(r);
  registerBuildingExtras(r);
  registerRedstone(r);
  registerMechanical(r);
  registerNaturalWave3(r);
  registerRoadmapBlocks(r);
}
