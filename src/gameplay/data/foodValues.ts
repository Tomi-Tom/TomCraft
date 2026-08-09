/**
 * @file foodValues.ts
 * @description Food item table mapping block types to the hunger and saturation they restore
 * @author Tomi-Tom
 */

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
  // ─── Items (roadmap #418-#435) ───
  [BlockType.GOLDEN_APPLE]: { food: 4, saturation: 9.6 },
  [BlockType.ENCHANTED_GOLDEN_APPLE]: { food: 4, saturation: 9.6 },
  [BlockType.CARROT]: { food: 3, saturation: 3.6 },
  [BlockType.GOLDEN_CARROT]: { food: 6, saturation: 14.4 },
  [BlockType.POTATO]: { food: 1, saturation: 0.6 },
  [BlockType.BAKED_POTATO]: { food: 5, saturation: 6 },
  [BlockType.COOKIE]: { food: 2, saturation: 0.4 },
  [BlockType.CAKE]: { food: 14, saturation: 2.8 },
  [BlockType.PUMPKIN_PIE]: { food: 8, saturation: 4.8 },
  [BlockType.MUSHROOM_STEW]: { food: 6, saturation: 7.2 },
  [BlockType.RABBIT_STEW]: { food: 10, saturation: 12 },
  [BlockType.SUSPICIOUS_STEW]: { food: 6, saturation: 7.2 },
  [BlockType.COOKED_SALMON]: { food: 6, saturation: 9.6 },
  [BlockType.COOKED_COD]: { food: 5, saturation: 6 },
};

export function getFoodValue(type: BlockType): FoodValue | undefined {
  return FOOD_VALUES[type];
}

export function isFood(type: BlockType): boolean {
  return FOOD_VALUES[type] !== undefined;
}
