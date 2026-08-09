/**
 * @file armor.test.ts
 * @description Tests armor detection, slot routing, armor points, durability damage and the armorSlots store
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  armorSlots,
  isArmor,
  getArmorSlot,
  getArmorPoints,
  getArmorMaxDurability,
  damageArmorPieces,
  type ArmorSlots,
} from '../../gameplay/components/armor';
import type { InventorySlot } from '../../gameplay/components/inventory';
import { BlockType } from '../../world/block/blockType';
import { EcsWorld } from '../../core/ecs/world';

function emptySlots(): ArmorSlots {
  return { helmet: null, chestplate: null, leggings: null, boots: null };
}

function piece(type: number, durability?: number): InventorySlot {
  return { type, count: 1, durability };
}

describe('Armor component', () => {
  let world: EcsWorld;

  beforeEach(() => {
    armorSlots.clear();
    world = new EcsWorld();
  });

  describe('isArmor()', () => {
    it('recognises every armor BlockType across all tiers', () => {
      const armorTypes = [
        BlockType.LEATHER_HELMET,
        BlockType.LEATHER_CHESTPLATE,
        BlockType.LEATHER_LEGGINGS,
        BlockType.LEATHER_BOOTS,
        BlockType.IRON_HELMET,
        BlockType.IRON_CHESTPLATE,
        BlockType.IRON_LEGGINGS,
        BlockType.IRON_BOOTS,
        BlockType.GOLD_HELMET,
        BlockType.GOLD_CHESTPLATE,
        BlockType.GOLD_LEGGINGS,
        BlockType.GOLD_BOOTS,
        BlockType.DIAMOND_HELMET,
        BlockType.DIAMOND_CHESTPLATE,
        BlockType.DIAMOND_LEGGINGS,
        BlockType.DIAMOND_BOOTS,
      ];
      for (const t of armorTypes) {
        expect(isArmor(t)).toBe(true);
      }
    });

    it('rejects non-armor items (stone, sword-like ids, raw blocks)', () => {
      expect(isArmor(BlockType.STONE)).toBe(false);
      expect(isArmor(BlockType.DIRT)).toBe(false);
      expect(isArmor(BlockType.BOW)).toBe(false);
      expect(isArmor(BlockType.SHIELD)).toBe(false);
      expect(isArmor(BlockType.ARROW)).toBe(false);
    });
  });

  describe('getArmorSlot()', () => {
    it('routes helmets to helmet slot regardless of tier', () => {
      expect(getArmorSlot(BlockType.LEATHER_HELMET)).toBe('helmet');
      expect(getArmorSlot(BlockType.IRON_HELMET)).toBe('helmet');
      expect(getArmorSlot(BlockType.GOLD_HELMET)).toBe('helmet');
      expect(getArmorSlot(BlockType.DIAMOND_HELMET)).toBe('helmet');
    });

    it('routes chestplates / leggings / boots to their respective slots', () => {
      expect(getArmorSlot(BlockType.IRON_CHESTPLATE)).toBe('chestplate');
      expect(getArmorSlot(BlockType.DIAMOND_LEGGINGS)).toBe('leggings');
      expect(getArmorSlot(BlockType.LEATHER_BOOTS)).toBe('boots');
    });

    it('returns null for non-armor types', () => {
      expect(getArmorSlot(BlockType.STONE)).toBeNull();
      expect(getArmorSlot(BlockType.BOW)).toBeNull();
    });
  });

  describe('getArmorPoints()', () => {
    it('returns 0 for an empty armor set', () => {
      expect(getArmorPoints(emptySlots())).toBe(0);
    });

    it('orders tier strength: LEATHER < IRON <= GOLD < DIAMOND for full sets', () => {
      const leather: ArmorSlots = {
        helmet: piece(BlockType.LEATHER_HELMET),
        chestplate: piece(BlockType.LEATHER_CHESTPLATE),
        leggings: piece(BlockType.LEATHER_LEGGINGS),
        boots: piece(BlockType.LEATHER_BOOTS),
      };
      const iron: ArmorSlots = {
        helmet: piece(BlockType.IRON_HELMET),
        chestplate: piece(BlockType.IRON_CHESTPLATE),
        leggings: piece(BlockType.IRON_LEGGINGS),
        boots: piece(BlockType.IRON_BOOTS),
      };
      const diamond: ArmorSlots = {
        helmet: piece(BlockType.DIAMOND_HELMET),
        chestplate: piece(BlockType.DIAMOND_CHESTPLATE),
        leggings: piece(BlockType.DIAMOND_LEGGINGS),
        boots: piece(BlockType.DIAMOND_BOOTS),
      };

      const lp = getArmorPoints(leather);
      const ip = getArmorPoints(iron);
      const dp = getArmorPoints(diamond);

      expect(lp).toBeLessThan(ip);
      expect(ip).toBeLessThan(dp);
      // Pin known totals (Minecraft-like: leather 7, iron 15, diamond 20)
      expect(lp).toBe(7);
      expect(ip).toBe(15);
      expect(dp).toBe(20);
    });

    it('sums only equipped pieces (partial set)', () => {
      const slots: ArmorSlots = {
        helmet: piece(BlockType.IRON_HELMET), // 2
        chestplate: null,
        leggings: piece(BlockType.DIAMOND_LEGGINGS), // 6
        boots: null,
      };
      expect(getArmorPoints(slots)).toBe(8);
    });

    it('caps damage reduction formula at 80% even with full diamond + protection', () => {
      const diamond: ArmorSlots = {
        helmet: piece(BlockType.DIAMOND_HELMET),
        chestplate: piece(BlockType.DIAMOND_CHESTPLATE),
        leggings: piece(BlockType.DIAMOND_LEGGINGS),
        boots: piece(BlockType.DIAMOND_BOOTS),
      };
      const pts = getArmorPoints(diamond);
      // Mirrors combatSystem.ts: Math.min(pts * 0.04 + prot * 0.04, 0.8)
      const reductionNoProt = Math.min(pts * 0.04, 0.8);
      const reductionMaxProt = Math.min(pts * 0.04 + 100 * 0.04, 0.8);
      expect(reductionNoProt).toBeCloseTo(0.8, 5);
      expect(reductionMaxProt).toBe(0.8);
    });
  });

  describe('getArmorMaxDurability()', () => {
    it('returns tier-correct durability values', () => {
      expect(getArmorMaxDurability(BlockType.LEATHER_HELMET)).toBe(55);
      expect(getArmorMaxDurability(BlockType.GOLD_BOOTS)).toBe(77);
      expect(getArmorMaxDurability(BlockType.IRON_CHESTPLATE)).toBe(165);
      expect(getArmorMaxDurability(BlockType.DIAMOND_LEGGINGS)).toBe(363);
    });

    it('returns 0 for non-armor types (no-op)', () => {
      expect(getArmorMaxDurability(BlockType.STONE)).toBe(0);
      expect(getArmorMaxDurability(BlockType.BOW)).toBe(0);
    });
  });

  describe('damageArmorPieces()', () => {
    it('decrements durability of each equipped piece by exactly 1', () => {
      const slots: ArmorSlots = {
        helmet: piece(BlockType.IRON_HELMET, 100),
        chestplate: piece(BlockType.DIAMOND_CHESTPLATE, 200),
        leggings: piece(BlockType.LEATHER_LEGGINGS, 30),
        boots: piece(BlockType.GOLD_BOOTS, 50),
      };
      damageArmorPieces(slots);
      expect(slots.helmet?.durability).toBe(99);
      expect(slots.chestplate?.durability).toBe(199);
      expect(slots.leggings?.durability).toBe(29);
      expect(slots.boots?.durability).toBe(49);
    });

    it('initialises durability from max when piece has none, then decrements', () => {
      const slots: ArmorSlots = {
        helmet: piece(BlockType.IRON_HELMET), // no durability set
        chestplate: null,
        leggings: null,
        boots: null,
      };
      damageArmorPieces(slots);
      expect(slots.helmet?.durability).toBe(165 - 1);
    });

    it('removes a piece (sets slot to null) when durability reaches 0', () => {
      const slots: ArmorSlots = {
        helmet: piece(BlockType.LEATHER_HELMET, 1),
        chestplate: piece(BlockType.IRON_CHESTPLATE, 5),
        leggings: null,
        boots: null,
      };
      damageArmorPieces(slots);
      expect(slots.helmet).toBeNull();
      expect(slots.chestplate?.durability).toBe(4);
    });

    it('is a safe no-op on empty armor (no throws)', () => {
      const slots = emptySlots();
      expect(() => damageArmorPieces(slots)).not.toThrow();
      expect(slots).toEqual(emptySlots());
    });
  });

  describe('armorSlots ComponentStore', () => {
    it('stores and retrieves armor per entity independently', () => {
      const a = world.spawn();
      const b = world.spawn();
      armorSlots.set(a, {
        helmet: piece(BlockType.DIAMOND_HELMET),
        chestplate: null,
        leggings: null,
        boots: null,
      });
      armorSlots.set(b, emptySlots());

      const ra = armorSlots.get(a);
      const rb = armorSlots.get(b);
      expect(ra?.helmet?.type).toBe(BlockType.DIAMOND_HELMET);
      expect(rb?.helmet).toBeNull();
    });
  });
});
