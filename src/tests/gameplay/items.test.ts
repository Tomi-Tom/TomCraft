/**
 * Roadmap items socle (#387-#447) — 47 new BlockType entries covering 48
 * GitHub issues (MILK_BUCKET resolves both #399 and #443).
 *
 * Verifies:
 *  - every new item has a display name in BLOCK_NAMES;
 *  - every edible item has a positive foodValue;
 *  - exactly 47 IDs were allocated (228..274), no duplicates.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { BlockType } from '../../world/block/blockType';
import { BLOCK_NAMES } from '../../ui/blockNames';
import { getFoodValue } from '../../gameplay/data/foodValues';

interface ItemSpec {
  id: BlockType;
  name: string;
  food?: { food: number; saturation: number };
}

// 47 distinct entries — MILK_BUCKET covers both #399 and #443.
const NEW_ITEMS: ItemSpec[] = [
  { id: BlockType.GOLDEN_APPLE, name: 'Golden Apple', food: { food: 4, saturation: 9.6 } },
  {
    id: BlockType.ENCHANTED_GOLDEN_APPLE,
    name: 'Enchanted Golden Apple',
    food: { food: 4, saturation: 9.6 },
  },
  { id: BlockType.CARROT, name: 'Carrot', food: { food: 3, saturation: 3.6 } },
  { id: BlockType.GOLDEN_CARROT, name: 'Golden Carrot', food: { food: 6, saturation: 14.4 } },
  { id: BlockType.POTATO, name: 'Potato', food: { food: 1, saturation: 0.6 } },
  { id: BlockType.BAKED_POTATO, name: 'Baked Potato', food: { food: 5, saturation: 6 } },
  { id: BlockType.COOKIE, name: 'Cookie', food: { food: 2, saturation: 0.4 } },
  { id: BlockType.CAKE, name: 'Cake', food: { food: 14, saturation: 2.8 } },
  { id: BlockType.PUMPKIN_PIE, name: 'Pumpkin Pie', food: { food: 8, saturation: 4.8 } },
  { id: BlockType.MUSHROOM_STEW, name: 'Mushroom Stew', food: { food: 6, saturation: 7.2 } },
  { id: BlockType.RABBIT_STEW, name: 'Rabbit Stew', food: { food: 10, saturation: 12 } },
  { id: BlockType.SUSPICIOUS_STEW, name: 'Suspicious Stew', food: { food: 6, saturation: 7.2 } },
  { id: BlockType.COOKED_SALMON, name: 'Cooked Salmon', food: { food: 6, saturation: 9.6 } },
  { id: BlockType.COOKED_COD, name: 'Cooked Cod', food: { food: 5, saturation: 6 } },
  { id: BlockType.CROSSBOW, name: 'Crossbow' },
  { id: BlockType.SPECTRAL_ARROW, name: 'Spectral Arrow' },
  { id: BlockType.TIPPED_ARROW, name: 'Tipped Arrow' },
  { id: BlockType.TRIDENT, name: 'Trident' },
  { id: BlockType.FLINT_AND_STEEL, name: 'Flint and Steel' },
  { id: BlockType.COMPASS, name: 'Compass' },
  { id: BlockType.CLOCK, name: 'Clock' },
  { id: BlockType.BUCKET, name: 'Bucket' },
  { id: BlockType.WATER_BUCKET, name: 'Water Bucket' },
  { id: BlockType.LAVA_BUCKET, name: 'Lava Bucket' },
  { id: BlockType.MILK_BUCKET, name: 'Milk Bucket' },
  { id: BlockType.POWDER_SNOW_BUCKET, name: 'Powder Snow Bucket' },
  { id: BlockType.FISHING_ROD, name: 'Fishing Rod' },
  { id: BlockType.SHEARS, name: 'Shears' },
  { id: BlockType.SADDLE, name: 'Saddle' },
  { id: BlockType.BOOK, name: 'Book' },
  { id: BlockType.WRITABLE_BOOK, name: 'Writable Book' },
  { id: BlockType.MAP, name: 'Map' },
  { id: BlockType.SPYGLASS, name: 'Spyglass' },
  { id: BlockType.GOAT_HORN, name: 'Goat Horn' },
  { id: BlockType.TOTEM_OF_UNDYING, name: 'Totem of Undying' },
  { id: BlockType.ELYTRA, name: 'Elytra' },
  { id: BlockType.ENDER_PEARL, name: 'Ender Pearl' },
  { id: BlockType.ENDER_EYE, name: 'Ender Eye' },
  { id: BlockType.GHAST_TEAR, name: 'Ghast Tear' },
  { id: BlockType.MAGMA_CREAM, name: 'Magma Cream' },
  { id: BlockType.BLAZE_POWDER, name: 'Blaze Powder' },
  { id: BlockType.BLAZE_ROD, name: 'Blaze Rod' },
  { id: BlockType.BONE_MEAL, name: 'Bone Meal' },
  { id: BlockType.FUR, name: 'Fur' },
  { id: BlockType.EGG, name: 'Egg' },
  { id: BlockType.SUGAR, name: 'Sugar' },
  { id: BlockType.MELON_SEEDS, name: 'Melon Seeds' },
];

describe('roadmap items socle (#387-#447)', () => {
  it('allocates exactly 47 distinct IDs', () => {
    expect(NEW_ITEMS).toHaveLength(47);
    const ids = NEW_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(NEW_ITEMS)('item $name has a display name in BLOCK_NAMES', (spec) => {
    expect(BLOCK_NAMES[spec.id]).toBe(spec.name);
  });

  it.each(NEW_ITEMS)('item $name ID is within 228..274', (spec) => {
    expect(spec.id).toBeGreaterThanOrEqual(BlockType.GOLDEN_APPLE);
    expect(spec.id).toBeLessThanOrEqual(BlockType.MELON_SEEDS);
  });

  it.each(NEW_ITEMS)('edible item $name has a positive foodValue', (spec) => {
    if (spec.food === undefined) {
      expect(getFoodValue(spec.id)).toBeUndefined();
      return;
    }
    const v = getFoodValue(spec.id);
    expect(v).toEqual(spec.food);
    expect(v?.food).toBeGreaterThan(0);
    expect(v?.saturation).toBeGreaterThan(0);
  });

  it('MILK_BUCKET is NOT a food item (no foodValue)', () => {
    expect(getFoodValue(BlockType.MILK_BUCKET)).toBeUndefined();
  });
});
