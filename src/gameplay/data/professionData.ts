/**
 * @file professionData.ts
 * @description Villager profession data: work block and tiered trade offers per profession
 * @author Tomi-Tom
 */

import { BlockType } from '../../world/block/blockType';
import type { Profession } from '../components/villagerTag';

export interface TradeOffer {
  inputItem: BlockType;
  inputCount: number;
  outputItem: BlockType;
  outputCount: number;
  maxUses: number;
}

export interface ProfessionDef {
  workBlock: BlockType;
  trades: Record<number, TradeOffer[]>;
}

export const PROFESSION_DATA: Record<Exclude<Profession, 'none'>, ProfessionDef> = {
  farmer: {
    workBlock: BlockType.FARMLAND,
    trades: {
      1: [
        {
          inputItem: BlockType.WHEAT,
          inputCount: 20,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 16,
        },
        {
          inputItem: BlockType.EMERALD,
          inputCount: 1,
          outputItem: BlockType.BREAD,
          outputCount: 6,
          maxUses: 12,
        },
      ],
      2: [
        {
          inputItem: BlockType.APPLE,
          inputCount: 10,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 16,
        },
        {
          inputItem: BlockType.EMERALD,
          inputCount: 1,
          outputItem: BlockType.APPLE,
          outputCount: 4,
          maxUses: 12,
        },
      ],
      3: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 3,
          outputItem: BlockType.COOKED_BEEF,
          outputCount: 6,
          maxUses: 8,
        },
      ],
    },
  },
  blacksmith: {
    workBlock: BlockType.FURNACE,
    trades: {
      1: [
        {
          inputItem: BlockType.COAL,
          inputCount: 15,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 16,
        },
        {
          inputItem: BlockType.EMERALD,
          inputCount: 3,
          outputItem: BlockType.IRON_PICKAXE,
          outputCount: 1,
          maxUses: 8,
        },
      ],
      2: [
        {
          inputItem: BlockType.IRON_INGOT,
          inputCount: 4,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 12,
        },
        {
          inputItem: BlockType.EMERALD,
          inputCount: 5,
          outputItem: BlockType.IRON_SWORD,
          outputCount: 1,
          maxUses: 8,
        },
      ],
      3: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 8,
          outputItem: BlockType.DIAMOND_PICKAXE,
          outputCount: 1,
          maxUses: 4,
        },
      ],
    },
  },
  butcher: {
    workBlock: BlockType.CRAFTING_TABLE,
    trades: {
      1: [
        {
          inputItem: BlockType.RAW_PORK,
          inputCount: 7,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 16,
        },
        {
          inputItem: BlockType.RAW_CHICKEN,
          inputCount: 14,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 16,
        },
      ],
      2: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 1,
          outputItem: BlockType.COOKED_PORK,
          outputCount: 5,
          maxUses: 12,
        },
        {
          inputItem: BlockType.RAW_BEEF,
          inputCount: 10,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 16,
        },
      ],
      3: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 1,
          outputItem: BlockType.COOKED_CHICKEN,
          outputCount: 8,
          maxUses: 12,
        },
      ],
    },
  },
  librarian: {
    workBlock: BlockType.ENCHANTING_TABLE,
    trades: {
      1: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 1,
          outputItem: BlockType.GLASS,
          outputCount: 4,
          maxUses: 12,
        },
        {
          inputItem: BlockType.EMERALD,
          inputCount: 1,
          outputItem: BlockType.LANTERN,
          outputCount: 2,
          maxUses: 12,
        },
      ],
      2: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 3,
          outputItem: BlockType.OBSIDIAN,
          outputCount: 1,
          maxUses: 8,
        },
      ],
      3: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 5,
          outputItem: BlockType.ENCHANTING_TABLE,
          outputCount: 1,
          maxUses: 4,
        },
      ],
    },
  },
  fisherman: {
    workBlock: BlockType.CRAFTING_TABLE,
    trades: {
      1: [
        {
          inputItem: BlockType.STRING,
          inputCount: 20,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 16,
        },
        {
          inputItem: BlockType.EMERALD,
          inputCount: 1,
          outputItem: BlockType.COOKED_BEEF,
          outputCount: 3,
          maxUses: 12,
        },
      ],
      2: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 2,
          outputItem: BlockType.BOAT,
          outputCount: 1,
          maxUses: 8,
        },
      ],
      3: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 1,
          outputItem: BlockType.APPLE,
          outputCount: 6,
          maxUses: 12,
        },
      ],
    },
  },
  cleric: {
    workBlock: BlockType.ENCHANTING_TABLE,
    trades: {
      1: [
        {
          inputItem: BlockType.ROTTEN_FLESH,
          inputCount: 32,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 16,
        },
        {
          inputItem: BlockType.GOLD_INGOT,
          inputCount: 3,
          outputItem: BlockType.EMERALD,
          outputCount: 1,
          maxUses: 12,
        },
      ],
      2: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 5,
          outputItem: BlockType.REDSTONE_DUST,
          outputCount: 2,
          maxUses: 8,
        },
      ],
      3: [
        {
          inputItem: BlockType.EMERALD,
          inputCount: 4,
          outputItem: BlockType.GOLD_INGOT,
          outputCount: 3,
          maxUses: 8,
        },
      ],
    },
  },
};
