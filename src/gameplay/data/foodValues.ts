// ─── Food item values ────────────────────────────────────────────────────────
import { BlockType } from '../../world/block/blockType';

export interface FoodValue {
  food: number;
  saturation: number;
}

const FOOD_VALUES: Partial<Record<BlockType, FoodValue>> = {
  [BlockType.COOKED_BEEF]: { food: 8, saturation: 12.8 },
  [BlockType.COOKED_PORK]: { food: 8, saturation: 12.8 },
  [BlockType.COOKED_CHICKEN]: { food: 6, saturation: 7.2 },
  [BlockType.BREAD]: { food: 5, saturation: 6 },
  [BlockType.APPLE]: { food: 4, saturation: 2.4 },
  [BlockType.RAW_BEEF]: { food: 3, saturation: 1.8 },
  [BlockType.RAW_PORK]: { food: 3, saturation: 1.8 },
  [BlockType.RAW_CHICKEN]: { food: 2, saturation: 1.2 },
  [BlockType.ROTTEN_FLESH]: { food: 4, saturation: 0.8 },
};

export function getFoodValue(type: BlockType): FoodValue | undefined {
  return FOOD_VALUES[type];
}

export function isFood(type: BlockType): boolean {
  return FOOD_VALUES[type] !== undefined;
}
