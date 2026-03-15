import { BlockType } from '../world/block/blockType';
import { playSound } from './soundPlayer';

type Material = 'stone' | 'dirt' | 'wood' | 'sand' | 'gravel' | 'glass' | 'leaves';

const BLOCK_MATERIAL: Partial<Record<BlockType, Material>> = {
  [BlockType.STONE]: 'stone',
  [BlockType.COBBLESTONE]: 'stone',
  [BlockType.STONE_BRICKS]: 'stone',
  [BlockType.MOSSY_STONE_BRICKS]: 'stone',
  [BlockType.SANDSTONE]: 'stone',
  [BlockType.RED_SANDSTONE]: 'stone',
  [BlockType.BEDROCK]: 'stone',
  [BlockType.OBSIDIAN]: 'stone',
  [BlockType.COAL_ORE]: 'stone',
  [BlockType.IRON_ORE]: 'stone',
  [BlockType.GOLD_ORE]: 'stone',
  [BlockType.DIAMOND_ORE]: 'stone',
  [BlockType.DIRT]: 'dirt',
  [BlockType.GRASS]: 'dirt',
  [BlockType.PODZOL]: 'dirt',
  [BlockType.SNOW_GRASS]: 'dirt',
  [BlockType.FARMLAND]: 'dirt',
  [BlockType.CLAY]: 'dirt',
  [BlockType.SNOW]: 'dirt',
  [BlockType.SNOW_BLOCK]: 'dirt',
  [BlockType.TERRACOTTA]: 'dirt',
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
  [BlockType.GLASS]: 'glass',
  [BlockType.ICE]: 'glass',
  [BlockType.LANTERN]: 'glass',
  [BlockType.LEAVES_OAK]: 'leaves',
  [BlockType.LEAVES_BIRCH]: 'leaves',
  [BlockType.LEAVES_SPRUCE]: 'leaves',
  [BlockType.WOOL]: 'leaves',
  [BlockType.CACTUS]: 'leaves',
};

function getMaterial(block: number): Material {
  return BLOCK_MATERIAL[block as BlockType] ?? 'stone';
}

function rateJitter(): number {
  return 0.9 + Math.random() * 0.2;
}

export function playBlockBreak(blockType: number): void {
  const m = getMaterial(blockType);
  playSound(`block_break_${m}`, { volume: 0.7, rate: rateJitter() });
}

export function playBlockPlace(blockType: number): void {
  const m = getMaterial(blockType);
  playSound(`block_place_${m}`, { volume: 0.7, rate: rateJitter() });
}

export function playFootstep(blockBelow: number): void {
  const m = getMaterial(blockBelow);
  const stepMap: Record<Material, string> = {
    stone: 'step_stone',
    dirt: 'step_grass',
    wood: 'step_wood',
    sand: 'step_sand',
    gravel: 'step_gravel',
    glass: 'step_stone',
    leaves: 'step_grass',
  };
  playSound(stepMap[m], { volume: 0.35, rate: rateJitter() });
}

export function playJump(): void {
  playSound('player_jump', { volume: 0.5, rate: rateJitter() });
}

export function playLand(): void {
  playSound('player_land', { volume: 0.6, rate: rateJitter() });
}

export function playSwing(): void {
  playSound('player_swing', { volume: 0.5, rate: rateJitter() });
}

export function playPickup(): void {
  playSound('ui_pickup', { volume: 0.5, rate: rateJitter() });
}
