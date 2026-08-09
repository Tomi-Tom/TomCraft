/**
 * Phase 7.A — coverage for src/gameplay/data/enchantments.ts.
 *
 * Pure helpers only — no toolDefs / armor side-effects need stubbing
 * since both modules are themselves pure data lookups.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  ENCHANTS,
  romanNumeral,
  getApplicableEnchants,
  getRandomEnchant,
  getEnchantLevel,
  isEnchantable,
} from '../../gameplay/data/enchantments';
import { BlockType } from '../../world/block/blockType';

describe('romanNumeral', () => {
  it('handles 0 (empty string) through V', () => {
    expect(romanNumeral(0)).toBe('');
    expect(romanNumeral(1)).toBe('I');
    expect(romanNumeral(2)).toBe('II');
    expect(romanNumeral(3)).toBe('III');
    expect(romanNumeral(4)).toBe('IV');
    expect(romanNumeral(5)).toBe('V');
  });

  it('falls back to numeric string for VI+ (no roman defined)', () => {
    expect(romanNumeral(6)).toBe('6');
    expect(romanNumeral(99)).toBe('99');
  });
});

describe('ENCHANTS table', () => {
  it('every entry has name + maxLevel + appliesTo', () => {
    for (const def of Object.values(ENCHANTS)) {
      expect(typeof def.name).toBe('string');
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.maxLevel).toBeGreaterThan(0);
      expect(['tool', 'weapon', 'armor', 'any']).toContain(def.appliesTo);
    }
  });

  it('Sharpness caps at level V', () => {
    expect(ENCHANTS.sharpness.maxLevel).toBe(5);
  });

  it('Knockback caps at level II', () => {
    expect(ENCHANTS.knockback.maxLevel).toBe(2);
  });
});

describe('isEnchantable / getApplicableEnchants', () => {
  it('a sword is enchantable and can take Sharpness + Knockback', () => {
    expect(isEnchantable(BlockType.IRON_SWORD)).toBe(true);
    const apps = getApplicableEnchants(BlockType.IRON_SWORD);
    expect(apps).toContain('sharpness');
    expect(apps).toContain('knockback');
    // Tool-only enchants must NOT show up on a sword
    expect(apps).not.toContain('efficiency');
    expect(apps).not.toContain('fortune');
  });

  it('a pickaxe is enchantable with Efficiency + Fortune but not Sharpness', () => {
    expect(isEnchantable(BlockType.IRON_PICKAXE)).toBe(true);
    const apps = getApplicableEnchants(BlockType.IRON_PICKAXE);
    expect(apps).toContain('efficiency');
    expect(apps).toContain('fortune');
    expect(apps).not.toContain('sharpness');
  });

  it('armor is enchantable with Protection + Feather Falling', () => {
    const apps = getApplicableEnchants(BlockType.IRON_HELMET);
    expect(apps).toContain('protection');
    expect(apps).toContain('feather_falling');
    expect(apps).not.toContain('sharpness');
  });

  it('Unbreaking applies to anything enchantable', () => {
    expect(getApplicableEnchants(BlockType.IRON_SWORD)).toContain('unbreaking');
    expect(getApplicableEnchants(BlockType.IRON_PICKAXE)).toContain('unbreaking');
    expect(getApplicableEnchants(BlockType.IRON_HELMET)).toContain('unbreaking');
  });

  it('plain blocks are not enchantable', () => {
    expect(isEnchantable(BlockType.STONE)).toBe(false);
    expect(getApplicableEnchants(BlockType.STONE)).toEqual([]);
  });
});

describe('getRandomEnchant', () => {
  it('returns null for non-enchantable items', () => {
    expect(getRandomEnchant(BlockType.STONE, 42)).toBeNull();
  });

  it('returns a deterministic enchant for the same seed', () => {
    const a = getRandomEnchant(BlockType.IRON_SWORD, 12345);
    const b = getRandomEnchant(BlockType.IRON_SWORD, 12345);
    expect(a).toEqual(b);
  });

  it('result level is within [1, maxLevel]', () => {
    for (let seed = 0; seed < 50; seed++) {
      const r = getRandomEnchant(BlockType.IRON_PICKAXE, seed);
      if (r) {
        const def = ENCHANTS[r.key];
        expect(r.level).toBeGreaterThanOrEqual(1);
        expect(r.level).toBeLessThanOrEqual(def.maxLevel);
      }
    }
  });

  it('result key is one of the applicable enchants', () => {
    const apps = getApplicableEnchants(BlockType.IRON_SWORD);
    for (let seed = 0; seed < 20; seed++) {
      const r = getRandomEnchant(BlockType.IRON_SWORD, seed);
      if (r) expect(apps).toContain(r.key);
    }
  });
});

describe('getEnchantLevel', () => {
  it('returns 0 for missing enchantments map', () => {
    expect(getEnchantLevel(undefined, 'sharpness')).toBe(0);
  });

  it('returns 0 for unknown key', () => {
    expect(getEnchantLevel({ sharpness: 3 }, 'fortune')).toBe(0);
  });

  it('returns the stored level', () => {
    expect(getEnchantLevel({ sharpness: 3 }, 'sharpness')).toBe(3);
  });
});
