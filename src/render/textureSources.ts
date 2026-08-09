/**
 * Maps each face texture name to its source image.
 *
 * Supports two formats:
 *   1. Cube-net: a single PNG with 6 faces in a cross layout (64×48 for 16px tiles).
 *      Specify { file, col, row } to extract one face.
 *   2. Individual: a standalone square PNG (16×16 etc.).
 *      Specify { path } pointing to the file relative to the pack root.
 *
 * The active texture pack directory is configured via PACK_ROOT.
 *
 * @author Tomi-Tom
 */

export type CubeNetSource = { file: string; col: number; row: number };
export type IndividualSource = { path: string };
export type Source = CubeNetSource | IndividualSource;

export function isCubeNet(s: Source): s is CubeNetSource {
  return 'col' in s;
}

/**
 * Root directory for texture assets.
 * - Cube-net PNGs are loaded from `${PACK_ROOT}/${file}.png`
 * - Individual PNGs are loaded from `${PACK_ROOT}/${path}`
 */
export let PACK_ROOT = '/assets/textures/pixel-perfection';

export function setPackRoot(root: string): void {
  PACK_ROOT = root;
}

// ── Helpers for cube-net format (legacy) ──
export const cubeTop = (file: string): CubeNetSource => ({ file, col: 1, row: 0 });
export const cubeBot = (file: string): CubeNetSource => ({ file, col: 1, row: 2 });
export const cubeFront = (file: string): CubeNetSource => ({ file, col: 1, row: 1 });

// ── Helper for individual PNG format ──
const f = (path: string): IndividualSource => ({ path });

/** Map of face texture name → source */
export const FACE_SOURCES: Record<string, Source> = {
  // Grass
  grass_top: f('grass_block_top.png'),
  dirt: f('dirt.png'),
  grass_side: f('grass_block_side.png'),
  // Stone/ores
  stone: f('stone.png'),
  sand: f('sand.png'),
  water: f('water_still.png'),
  bedrock: f('bedrock.png'),
  cobblestone: f('cobblestone.png'),
  gravel: f('gravel.png'),
  coal_ore: f('coal_ore.png'),
  iron_ore: f('iron_ore.png'),
  gold_ore: f('gold_ore.png'),
  diamond_ore: f('diamond_ore.png'),
  granite: f('granite.png'),
  diorite: f('diorite.png'),
  andesite: f('andesite.png'),
  redstone_ore: f('redstone_ore.png'),
  lapis_ore: f('lapis_ore.png'),
  emerald_ore: f('emerald_ore.png'),
  iron_block: f('iron_block.png'),
  gold_block: f('gold_block.png'),
  diamond_block: f('diamond_block.png'),
  emerald_block: f('emerald_block.png'),
  redstone_block: f('redstone_block.png'),
  lapis_block: f('lapis_block.png'),
  coal_block: f('coal_block.png'),
  netherite_block: f('netherite_block.png'),
  white_concrete: f('white_concrete.png'),
  red_concrete: f('red_concrete.png'),
  blue_concrete: f('blue_concrete.png'),
  green_concrete: f('green_concrete.png'),
  yellow_concrete: f('yellow_concrete.png'),
  black_concrete: f('black_concrete.png'),
  bricks: f('bricks.png'),
  cracked_stone_bricks: f('cracked_stone_bricks.png'),
  chiseled_stone_bricks: f('chiseled_stone_bricks.png'),
  nether_bricks: f('nether_bricks.png'),
  red_nether_bricks: f('red_nether_bricks.png'),
  netherrack: f('netherrack.png'),
  end_stone: f('end_stone.png'),
  purpur_block: f('purpur_block.png'),
  white_terracotta: f('white_terracotta.png'),
  orange_terracotta: f('orange_terracotta.png'),
  pink_terracotta: f('pink_terracotta.png'),
  red_wool: f('red_wool.png'),
  blue_wool: f('blue_wool.png'),
  green_wool: f('green_wool.png'),
  yellow_wool: f('yellow_wool.png'),
  black_wool: f('black_wool.png'),
  pink_wool: f('pink_wool.png'),
  cyan_wool: f('cyan_wool.png'),
  nether_quartz_ore: f('nether_quartz_ore.png'),
  quartz_block_side: f('quartz_block_side.png'),
  packed_ice: f('packed_ice.png'),
  blue_ice: f('blue_ice.png'),
  honeycomb_block: f('honeycomb_block.png'),
  soul_sand: f('soul_sand.png'),
  soul_soil: f('soul_soil.png'),
  // Wood
  wood_top: f('oak_log_top.png'),
  wood_side: f('oak_log.png'),
  birch_wood_top: f('birch_log_top.png'),
  birch_wood_side: f('birch_log.png'),
  spruce_wood_top: f('spruce_log_top.png'),
  spruce_wood_side: f('spruce_log.png'),
  // Leaves
  leaves: f('oak_leaves.png'),
  birch_leaves: f('birch_leaves.png'),
  spruce_leaves: f('spruce_leaves.png'),
  // Snow/podzol
  snow_grass_top: f('snow.png'),
  snow_grass_side: f('grass_block_snow.png'),
  podzol_top: f('podzol_top.png'),
  podzol_side: f('podzol_side.png'),
  // Cactus
  cactus_top: f('cactus_top.png'),
  cactus_bottom: f('cactus_bottom.png'),
  cactus_side: f('cactus_side.png'),
  // Planks
  oak_planks: f('oak_planks.png'),
  spruce_planks: f('spruce_planks.png'),
  birch_planks: f('birch_planks.png'),
  // Other blocks
  red_sand: f('red_sand.png'),
  glass: f('glass.png'),
  sandstone: f('sandstone.png'),
  stone_bricks: f('stone_bricks.png'),
  red_sandstone: f('red_sandstone.png'),
  snow_block: f('snow.png'),
  mossy_stone_bricks: f('mossy_stone_bricks.png'),
  fence: f('oak_fence.png'),
  ladder: f('ladder.png'),
  lantern: f('lantern.png'),
  wool: f('white_wool.png'),
  lava: f('lava_still.png'),
  // Crafting table
  crafting_table_top: f('crafting_table_top.png'),
  crafting_table_front: f('crafting_table_front.png'),
  // Farmland
  farmland_top: f('farmland_moist.png'),
  farmland_side: f('dirt.png'),
  // Doors (use top/bottom as available)
  door_oak_top: f('oak_door_top.png'),
  door_oak_side: f('oak_door_bottom.png'),
  door_birch_top: f('birch_door_top.png'),
  door_birch_side: f('birch_door_bottom.png'),
  door_spruce_top: f('spruce_door_top.png'),
  door_spruce_side: f('spruce_door_bottom.png'),
  door_oak_open_side: f('oak_door_bottom.png'),
  door_birch_open_side: f('birch_door_bottom.png'),
  door_spruce_open_side: f('spruce_door_bottom.png'),
  // Torch
  torch: f('torch.png'),
  // Chest (extracted from entity sheet)
  chest_top: f('chest_top.png'),
  chest_bottom: f('chest_top.png'),
  chest_side: f('chest_front.png'),
  // Furnace
  furnace_top: f('furnace_top.png'),
  furnace_front: f('furnace_front.png'),
  furnace_lit_front: f('furnace_front_on.png'),
  // Beds (extracted from entity sheet)
  bed_head_top: f('bed_head_top.png'),
  bed_head_bottom: f('bed_head_bottom.png'),
  bed_head_side: f('bed_head_side.png'),
  bed_foot_top: f('bed_foot_top.png'),
  bed_foot_bottom: f('bed_foot_bottom.png'),
  bed_foot_side: f('bed_foot_side.png'),
  // TNT / Spawner
  tnt_top: f('tnt_top.png'),
  tnt_bottom: f('tnt_bottom.png'),
  tnt_side: f('tnt_side.png'),
  spawner: f('spawner.png'),
  // Cross sprites
  tall_grass: f('grass.png'),
  rose: f('poppy.png'),
  dandelion: f('dandelion.png'),
  fern: f('fern.png'),
  poppy: f('poppy.png'),
  // Redstone
  redstone_dust: f('redstone_dust.png'),
  redstone_torch: f('redstone_torch.png'),
  redstone_torch_off: f('redstone_torch_off.png'),
  lever: f('lever.png'),
  repeater: f('repeater.png'),
  repeater_on: f('repeater_on.png'),
  comparator: f('comparator.png'),
  comparator_on: f('comparator_on.png'),
  redstone_lamp: f('redstone_lamp.png'),
  redstone_lamp_on: f('redstone_lamp_on.png'),
  // Pistons
  piston_top: f('piston_top.png'),
  piston_side: f('piston_side.png'),
  sticky_piston_top: f('sticky_piston_top.png'),
  piston_head: f('piston_face.png'),
  // Dispenser/dropper
  dispenser_front: f('dispenser_front.png'),
  dropper_front: f('dropper_front.png'),
  // Rails
  rail: f('rail.png'),
  powered_rail: f('powered_rail.png'),
  powered_rail_on: f('powered_rail_on.png'),
  // Iron door
  iron_door_top: f('iron_door_top.png'),
  iron_door_side: f('iron_door_bottom.png'),
  iron_door_open_side: f('iron_door_bottom.png'),
  // Trapdoors / fence gates
  trapdoor_oak: f('oak_trapdoor.png'),
  trapdoor_oak_open: f('oak_trapdoor.png'),
  fence_gate_oak: f('oak_fence_gate.png'),
  fence_gate_oak_open: f('oak_fence_gate.png'),
};
