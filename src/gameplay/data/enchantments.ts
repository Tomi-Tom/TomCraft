/**
 * @file enchantments.ts
 * @description Enchantment definitions with applicability rules, roman numerals and random rolling
 * @author Tomi-Tom
 */

// ─── Enchantment definitions and helpers ──────────────────────────────────────
import { isToolItem, getToolDef } from '../systems/toolDefs';
import { isArmor } from '../components/armor';

type AppliesTo = 'tool' | 'weapon' | 'armor' | 'any';

export interface EnchantDef {
  name: string;
  maxLevel: number;
  appliesTo: AppliesTo;
}

export const ENCHANTS: Record<string, EnchantDef> = {
  efficiency: { name: 'Efficiency', maxLevel: 5, appliesTo: 'tool' },
  fortune: { name: 'Fortune', maxLevel: 3, appliesTo: 'tool' },
  unbreaking: { name: 'Unbreaking', maxLevel: 3, appliesTo: 'any' },
  sharpness: { name: 'Sharpness', maxLevel: 5, appliesTo: 'weapon' },
  knockback: { name: 'Knockback', maxLevel: 2, appliesTo: 'weapon' },
  protection: { name: 'Protection', maxLevel: 4, appliesTo: 'armor' },
  feather_falling: { name: 'Feather Falling', maxLevel: 4, appliesTo: 'armor' },
};

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

export function romanNumeral(n: number): string {
  return ROMAN[n] ?? String(n);
}

function isSword(type: number): boolean {
  const def = getToolDef(type);
  return def !== null && def.category === 'sword';
}

function isMiningTool(type: number): boolean {
  const def = getToolDef(type);
  return def !== null && def.category !== 'sword';
}

export function isEnchantable(itemType: number): boolean {
  return isToolItem(itemType) || isArmor(itemType);
}

export function getApplicableEnchants(itemType: number): string[] {
  const result: string[] = [];
  for (const [key, def] of Object.entries(ENCHANTS)) {
    if (def.appliesTo === 'any' && isEnchantable(itemType)) result.push(key);
    else if (def.appliesTo === 'tool' && isMiningTool(itemType)) result.push(key);
    else if (def.appliesTo === 'weapon' && isSword(itemType)) result.push(key);
    else if (def.appliesTo === 'armor' && isArmor(itemType)) result.push(key);
  }
  return result;
}

export function getRandomEnchant(
  itemType: number,
  seed: number,
): { key: string; level: number } | null {
  const applicable = getApplicableEnchants(itemType);
  if (applicable.length === 0) return null;
  const idx = Math.abs(seed) % applicable.length;
  const key = applicable[idx];
  const def = ENCHANTS[key];
  const level = 1 + (Math.abs(Math.floor(seed / applicable.length)) % def.maxLevel);
  return { key, level };
}

/** Get the enchantment level from an inventory slot. */
export function getEnchantLevel(
  enchantments: Record<string, number> | undefined,
  key: string,
): number {
  return enchantments?.[key] ?? 0;
}
