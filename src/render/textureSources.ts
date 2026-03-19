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
export let PACK_ROOT = '/assets/textures/blocks';

export function setPackRoot(root: string): void {
  PACK_ROOT = root;
}

// ── Helpers for cube-net format ──
const top = (f: string): CubeNetSource => ({ file: f, col: 1, row: 0 });
const bot = (f: string): CubeNetSource => ({ file: f, col: 1, row: 2 });
const front = (f: string): CubeNetSource => ({ file: f, col: 1, row: 1 });
const all = front; // All faces same = use front face

// ── Helper for individual PNG format ──
export const face = (path: string): IndividualSource => ({ path });

/** Map of face texture name → source */
export const FACE_SOURCES: Record<string, Source> = {
  // Grass
  grass_top: top('grass'),
  dirt: front('dirt'),
  grass_side: front('grass'),
  // Stone/ores
  stone: all('stone'),
  sand: all('sand'),
  water: all('water'),
  bedrock: all('bedrock'),
  cobblestone: all('cobblestone'),
  gravel: all('gravel'),
  coal_ore: all('coal_ore'),
  iron_ore: all('iron_ore'),
  gold_ore: all('gold_ore'),
  diamond_ore: all('diamond_ore'),
  // Wood
  wood_top: top('wood'),
  wood_side: front('wood'),
  birch_wood_top: top('birch_wood'),
  birch_wood_side: front('birch_wood'),
  spruce_wood_top: top('spruce_wood'),
  spruce_wood_side: front('spruce_wood'),
  // Leaves
  leaves: all('leaves'),
  birch_leaves: all('birch_leaves'),
  spruce_leaves: all('spruce_leaves'),
  // Snow/podzol
  snow_grass_top: top('snow_grass'),
  snow_grass_side: front('snow_grass'),
  podzol_top: top('podzol'),
  podzol_side: front('podzol'),
  // Cactus
  cactus_top: top('cactus'),
  cactus_bottom: bot('cactus'),
  cactus_side: front('cactus'),
  // Planks
  oak_planks: all('oak_planks'),
  spruce_planks: all('spruce_planks'),
  birch_planks: all('birch_planks'),
  // Other blocks
  red_sand: all('red_sand'),
  glass: all('glass'),
  sandstone: all('sandstone'),
  stone_bricks: all('stone_bricks'),
  red_sandstone: all('red_sandstone'),
  snow_block: all('snow_block'),
  mossy_stone_bricks: all('mossy_stone_bricks'),
  fence: all('fence'),
  ladder: all('ladder'),
  lantern: all('lantern'),
  wool: all('wool'),
  lava: all('lava'),
  // Crafting table
  crafting_table_top: top('crafting_table'),
  crafting_table_front: front('crafting_table'),
  // Farmland
  farmland_top: top('farmland'),
  farmland_side: front('farmland'),
  // Doors
  door_oak_top: top('door_oak'),
  door_oak_side: front('door_oak'),
  door_birch_top: top('door_birch'),
  door_birch_side: front('door_birch'),
  door_spruce_top: top('door_spruce'),
  door_spruce_side: front('door_spruce'),
  door_oak_open_side: front('door_oak_open'),
  door_birch_open_side: front('door_birch_open'),
  door_spruce_open_side: front('door_spruce_open'),
  // Torch
  torch: all('torch'),
  // Chest
  chest_top: top('chest'),
  chest_bottom: bot('chest'),
  chest_side: front('chest'),
  // Furnace
  furnace_top: top('furnace'),
  furnace_front: front('furnace'),
  furnace_lit_front: front('furnace_lit'),
  // Beds
  bed_head_top: top('bed_head'),
  bed_head_bottom: bot('bed_head'),
  bed_head_side: front('bed_head'),
  bed_foot_top: top('bed_foot'),
  bed_foot_bottom: bot('bed_foot'),
  bed_foot_side: front('bed_foot'),
  // TNT / Spawner
  tnt_top: top('tnt'),
  tnt_bottom: bot('tnt'),
  tnt_side: front('tnt'),
  spawner: all('spawner'),
  // Cross sprites
  tall_grass: front('tall_grass'),
  rose: front('rose'),
  dandelion: front('dandelion'),
  fern: front('fern'),
  poppy: front('poppy'),
  // Redstone
  redstone_dust: front('redstone_dust'),
  redstone_torch: all('redstone_torch'),
  redstone_torch_off: all('redstone_torch_off'),
  lever: all('lever'),
  repeater: all('repeater'),
  repeater_on: all('repeater_on'),
  comparator: all('comparator'),
  comparator_on: all('comparator_on'),
  redstone_lamp: all('redstone_lamp'),
  redstone_lamp_on: all('redstone_lamp_on'),
  // Pistons
  piston_top: top('piston'),
  piston_side: front('piston'),
  sticky_piston_top: top('sticky_piston'),
  piston_head: all('piston_head'),
  // Dispenser/dropper
  dispenser_front: front('dispenser'),
  dropper_front: front('dropper'),
  // Rails
  rail: front('rail'),
  powered_rail: front('powered_rail'),
  powered_rail_on: front('powered_rail_on'),
  // Iron door
  iron_door_top: top('iron_door'),
  iron_door_side: front('iron_door'),
  iron_door_open_side: front('iron_door_open'),
  // Trapdoors / fence gates
  trapdoor_oak: all('trapdoor_oak'),
  trapdoor_oak_open: all('trapdoor_oak_open'),
  fence_gate_oak: all('fence_gate_oak'),
  fence_gate_oak_open: all('fence_gate_oak_open'),
};
