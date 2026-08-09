/** Block-to-material and mob-to-sound mappings.
 *
 * @author Tomi-Tom
 */

import { BlockType } from '../world/block/blockType';
import type { MobType } from '../gameplay/components/mobTag';
import { range, BASE } from './audioEngine';

export type SoundMaterial =
  | 'grass'
  | 'stone'
  | 'wood'
  | 'sand'
  | 'gravel'
  | 'snow'
  | 'cloth'
  | 'glass'
  | 'wet_grass';

const MATERIAL_MAP: Partial<Record<BlockType, SoundMaterial>> = {
  [BlockType.GRASS]: 'grass',
  [BlockType.DIRT]: 'grass',
  [BlockType.PODZOL]: 'grass',
  [BlockType.FARMLAND]: 'grass',
  [BlockType.SNOW_GRASS]: 'grass',
  [BlockType.STONE]: 'stone',
  [BlockType.SOUL_SOIL]: 'sand',
  [BlockType.SOUL_SAND]: 'sand',
  [BlockType.HONEYCOMB_BLOCK]: 'stone',
  [BlockType.BLUE_ICE]: 'glass',
  [BlockType.PACKED_ICE]: 'glass',
  [BlockType.QUARTZ_BLOCK]: 'stone',
  [BlockType.NETHER_QUARTZ_ORE]: 'stone',
  [BlockType.CYAN_WOOL]: 'cloth',
  [BlockType.PINK_WOOL]: 'cloth',
  [BlockType.BLACK_WOOL]: 'cloth',
  [BlockType.YELLOW_WOOL]: 'cloth',
  [BlockType.GREEN_WOOL]: 'cloth',
  [BlockType.BLUE_WOOL]: 'cloth',
  [BlockType.RED_WOOL]: 'cloth',
  [BlockType.PINK_TERRACOTTA]: 'stone',
  [BlockType.ORANGE_TERRACOTTA]: 'stone',
  [BlockType.WHITE_TERRACOTTA]: 'stone',
  [BlockType.GRANITE]: 'stone',
  [BlockType.DIORITE]: 'stone',
  [BlockType.ANDESITE]: 'stone',
  [BlockType.REDSTONE_ORE]: 'stone',
  [BlockType.LAPIS_ORE]: 'stone',
  [BlockType.EMERALD_ORE]: 'stone',
  [BlockType.IRON_BLOCK]: 'stone',
  [BlockType.GOLD_BLOCK]: 'stone',
  [BlockType.DIAMOND_BLOCK]: 'stone',
  [BlockType.EMERALD_BLOCK]: 'stone',
  [BlockType.REDSTONE_BLOCK]: 'stone',
  [BlockType.LAPIS_BLOCK]: 'stone',
  [BlockType.COAL_BLOCK]: 'stone',
  [BlockType.NETHERITE_BLOCK]: 'stone',
  [BlockType.WHITE_CONCRETE]: 'stone',
  [BlockType.RED_CONCRETE]: 'stone',
  [BlockType.BLUE_CONCRETE]: 'stone',
  [BlockType.GREEN_CONCRETE]: 'stone',
  [BlockType.YELLOW_CONCRETE]: 'stone',
  [BlockType.BLACK_CONCRETE]: 'stone',
  [BlockType.BRICKS]: 'stone',
  [BlockType.CRACKED_STONE_BRICKS]: 'stone',
  [BlockType.CHISELED_STONE_BRICKS]: 'stone',
  [BlockType.NETHER_BRICKS]: 'stone',
  [BlockType.RED_NETHER_BRICKS]: 'stone',
  [BlockType.NETHERRACK]: 'stone',
  [BlockType.END_STONE]: 'stone',
  [BlockType.PURPUR_BLOCK]: 'stone',
  [BlockType.COBBLESTONE]: 'stone',
  [BlockType.STONE_BRICKS]: 'stone',
  [BlockType.MOSSY_STONE_BRICKS]: 'stone',
  [BlockType.OBSIDIAN]: 'stone',
  [BlockType.SANDSTONE]: 'stone',
  [BlockType.RED_SANDSTONE]: 'stone',
  [BlockType.COAL_ORE]: 'stone',
  [BlockType.IRON_ORE]: 'stone',
  [BlockType.GOLD_ORE]: 'stone',
  [BlockType.DIAMOND_ORE]: 'stone',
  [BlockType.BEDROCK]: 'stone',
  [BlockType.TERRACOTTA]: 'stone',
  [BlockType.LANTERN]: 'stone',
  [BlockType.WOOD_OAK]: 'wood',
  [BlockType.WOOD_BIRCH]: 'wood',
  [BlockType.WOOD_SPRUCE]: 'wood',
  [BlockType.PLANKS_OAK]: 'wood',
  [BlockType.PLANKS_BIRCH]: 'wood',
  [BlockType.PLANKS_SPRUCE]: 'wood',
  [BlockType.CRAFTING_TABLE]: 'wood',
  [BlockType.FENCE]: 'wood',
  [BlockType.LADDER]: 'wood',
  [BlockType.SAND]: 'sand',
  [BlockType.RED_SAND]: 'sand',
  [BlockType.GRAVEL]: 'gravel',
  [BlockType.CLAY]: 'gravel',
  [BlockType.SNOW]: 'snow',
  [BlockType.SNOW_BLOCK]: 'snow',
  [BlockType.ICE]: 'snow',
  [BlockType.GLASS]: 'glass',
  [BlockType.WOOL]: 'cloth',
  [BlockType.LEAVES_OAK]: 'wet_grass',
  [BlockType.LEAVES_BIRCH]: 'wet_grass',
  [BlockType.LEAVES_SPRUCE]: 'wet_grass',
  [BlockType.TALL_GRASS]: 'wet_grass',
  [BlockType.FERN]: 'wet_grass',
  [BlockType.FLOWER_RED]: 'wet_grass',
  [BlockType.FLOWER_YELLOW]: 'wet_grass',
  [BlockType.POPPY]: 'wet_grass',
  [BlockType.DANDELION]: 'wet_grass',
};

export function blockToMaterial(block: BlockType): SoundMaterial {
  return MATERIAL_MAP[block] ?? 'stone';
}

const MATERIAL_PITCH: Partial<Record<SoundMaterial, number>> = {
  stone: 0.85,
  glass: 1.3,
  wood: 1.1,
  sand: 0.95,
};

export function materialPitch(m: SoundMaterial): number {
  return MATERIAL_PITCH[m] ?? 1.0;
}

export function digPaths(material: string): string[] {
  return range(1, 4).map((i) => `${BASE}/dig/${material}${i}.ogg`);
}

export function stepPaths(material: string): string[] {
  const counts: Record<string, number> = {
    grass: 6,
    stone: 6,
    wood: 6,
    gravel: 4,
    sand: 5,
    snow: 4,
    cloth: 4,
    wet_grass: 6,
    ladder: 5,
  };
  return range(1, counts[material] ?? 4).map((i) => `${BASE}/step/${material}${i}.ogg`);
}

export const GLASS_PATHS = range(1, 3).map((i) => `${BASE}/random/glass${i}.ogg`);
export const HIT_PATHS = range(1, 3).map((i) => `${BASE}/damage/hit${i}.ogg`);
export const EXPLODE_PATHS = range(1, 4).map((i) => `${BASE}/random/explode${i}.ogg`);
export const SWEEP_PATHS = range(1, 4).map((i) => `${BASE}/entity/player/attack/sweep${i}.ogg`);

type MobSounds = { idle?: string[]; hurt?: string[]; death?: string[] };
export const MOB_SOUND_MAP: Partial<Record<MobType, MobSounds>> = {
  cow: {
    idle: range(1, 4).map((i) => `${BASE}/mob/cow/say${i}.ogg`),
    hurt: range(1, 3).map((i) => `${BASE}/mob/cow/hurt${i}.ogg`),
  },
  pig: {
    idle: range(1, 3).map((i) => `${BASE}/mob/pig/say${i}.ogg`),
    death: [`${BASE}/mob/pig/death.ogg`],
  },
  sheep: { idle: range(1, 3).map((i) => `${BASE}/mob/sheep/say${i}.ogg`) },
  chicken: {
    idle: range(1, 3).map((i) => `${BASE}/mob/chicken/say${i}.ogg`),
    hurt: range(1, 2).map((i) => `${BASE}/mob/chicken/hurt${i}.ogg`),
    death: [`${BASE}/mob/chicken/plop.ogg`],
  },
  wolf: {
    idle: range(1, 3).map((i) => `${BASE}/mob/wolf/bark${i}.ogg`),
    hurt: range(1, 3).map((i) => `${BASE}/mob/wolf/hurt${i}.ogg`),
    death: [`${BASE}/mob/wolf/death.ogg`],
  },
  bat: {
    idle: range(1, 4).map((i) => `${BASE}/mob/bat/idle${i}.ogg`),
    hurt: range(1, 4).map((i) => `${BASE}/mob/bat/hurt${i}.ogg`),
    death: [`${BASE}/mob/bat/death.ogg`],
  },
  bee: {
    idle: [`${BASE}/mob/bee/loop1.ogg`, `${BASE}/mob/bee/loop2.ogg`],
    hurt: [`${BASE}/mob/bee/hurt1.ogg`, `${BASE}/mob/bee/hurt2.ogg`],
    death: [`${BASE}/mob/bee/death.ogg`],
  },
  fox: {
    idle: range(1, 5).map((i) => `${BASE}/mob/fox/idle${i}.ogg`),
    hurt: range(1, 3).map((i) => `${BASE}/mob/fox/hurt${i}.ogg`),
    death: [`${BASE}/mob/fox/death.ogg`],
  },
  frog: {
    idle: range(1, 3).map((i) => `${BASE}/mob/frog/ambient${i}.ogg`),
    hurt: [`${BASE}/mob/frog/hurt1.ogg`, `${BASE}/mob/frog/hurt2.ogg`],
    death: [`${BASE}/mob/frog/death.ogg`],
  },
  // Passive animals (P4-1: #448-#499) — vanilla-like paths; the audio engine
  // falls back gracefully when the .ogg files are absent.
  horse: {
    idle: range(1, 3).map((i) => `${BASE}/mob/horse/idle${i}.ogg`),
    hurt: range(1, 3).map((i) => `${BASE}/mob/horse/hurt${i}.ogg`),
    death: [`${BASE}/mob/horse/death.ogg`],
  },
  donkey: {
    idle: range(1, 3).map((i) => `${BASE}/mob/horse/donkey/idle${i}.ogg`),
    hurt: range(1, 3).map((i) => `${BASE}/mob/horse/donkey/hurt${i}.ogg`),
    death: [`${BASE}/mob/horse/donkey/death.ogg`],
  },
  mule: {
    idle: range(1, 3).map((i) => `${BASE}/mob/horse/mule/idle${i}.ogg`),
    hurt: range(1, 3).map((i) => `${BASE}/mob/horse/mule/hurt${i}.ogg`),
    death: [`${BASE}/mob/horse/mule/death.ogg`],
  },
  llama: {
    idle: range(1, 3).map((i) => `${BASE}/mob/llama/idle${i}.ogg`),
    hurt: range(1, 3).map((i) => `${BASE}/mob/llama/hurt${i}.ogg`),
    death: [`${BASE}/mob/llama/death.ogg`],
  },
  cat: {
    idle: range(1, 3).map((i) => `${BASE}/mob/cat/meow${i}.ogg`),
    hurt: [`${BASE}/mob/cat/hitt1.ogg`, `${BASE}/mob/cat/hitt2.ogg`],
    death: [`${BASE}/mob/cat/death.ogg`],
  },
};
