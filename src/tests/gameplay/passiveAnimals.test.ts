/**
 * P4-1 (#448-#499) — coverage for the 5 new passive animal MobTypes:
 * horse, donkey, mule, llama, cat.
 *
 * Pins the "completeness checklist": because MOB_COLORS, MOB_HEIGHT,
 * BUILDERS and PRESETS are `Record<MobType, ...>` (non-Partial), TypeScript
 * already guarantees exhaustiveness at compile time. These runtime tests
 * lock in the behavioral expectations for the new animals:
 *   - PASSIVE_TYPES includes all 5 (so they spawn in the overworld).
 *   - PRESETS values match the vanilla-like stats.
 *   - MOB_SOUND_MAP has an `idle` entry for each.
 *   - getMobLoot returns an array (possibly empty) without throwing.
 *   - MOB_COLORS / MOB_HEIGHT / BUILDERS have an entry for each.
 *   - buildMobMesh returns a Group for each.
 *   - isQuadruped is true for all 5 (they share the quadruped template).
 *   - cat is a predator of chicken/rabbit (foodChain).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { PRESETS, PASSIVE_TYPES } from '../../gameplay/systems/spawnSystem';
import { MOB_SOUND_MAP } from '../../audio/soundMappings';
import { getMobLoot } from '../../gameplay/data/lootTables';
import { PREY_MAP, isPredator } from '../../gameplay/data/foodChain';
import {
  MOB_COLORS,
  MOB_HEIGHT,
  BUILDERS,
  isQuadruped,
  buildMobMesh,
} from '../../render/systems/mobMeshBuilders';

const NEW_PASSIVE = ['horse', 'donkey', 'mule', 'llama', 'cat'] as const;
type NewPassive = (typeof NEW_PASSIVE)[number];

const EXPECTED_PRESETS: Record<
  NewPassive,
  { hp: number; speed: number; damage: number; detection: number }
> = {
  horse: { hp: 22, speed: 2.6, damage: 0, detection: 8 },
  donkey: { hp: 22, speed: 1.8, damage: 0, detection: 8 },
  mule: { hp: 24, speed: 2.0, damage: 0, detection: 8 },
  llama: { hp: 22, speed: 1.8, damage: 1, detection: 8 },
  cat: { hp: 10, speed: 2.4, damage: 0, detection: 12 },
};

describe('passive animals - PASSIVE_TYPES includes all 5 new', () => {
  it.each(NEW_PASSIVE)('%s is in PASSIVE_TYPES', (m) => {
    expect(PASSIVE_TYPES).toContain(m);
  });
});

describe('passive animals - PRESETS match vanilla-like stats', () => {
  it.each(NEW_PASSIVE)('%s has the expected preset', (m) => {
    const p = PRESETS[m];
    const e = EXPECTED_PRESETS[m];
    expect(p.hp).toBe(e.hp);
    expect(p.speed).toBe(e.speed);
    expect(p.damage).toBe(e.damage);
    expect(p.detection).toBe(e.detection);
  });
});

describe('passive animals - MOB_SOUND_MAP idle entry', () => {
  it.each(NEW_PASSIVE)('%s has at least one idle sound path', (m) => {
    const s = MOB_SOUND_MAP[m];
    expect(s).toBeDefined();
    expect(s?.idle).toBeDefined();
    expect(s?.idle?.length ?? 0).toBeGreaterThan(0);
  });
});

describe('passive animals - MOB_LOOT does not throw', () => {
  it.each(NEW_PASSIVE)('%s loot is an array (possibly empty)', (m) => {
    expect(() => getMobLoot(m)).not.toThrow();
    expect(Array.isArray(getMobLoot(m))).toBe(true);
  });
});

describe('passive animals - MOB_COLORS / MOB_HEIGHT / BUILDERS entries', () => {
  it.each(NEW_PASSIVE)('%s has a MOB_COLORS entry', (m) => {
    expect(MOB_COLORS[m]).toBeDefined();
  });
  it.each(NEW_PASSIVE)('%s has a MOB_HEIGHT entry', (m) => {
    expect(MOB_HEIGHT[m]).toBeDefined();
    expect(MOB_HEIGHT[m]).toBeGreaterThan(0);
  });
  it.each(NEW_PASSIVE)('%s has a BUILDERS entry', (m) => {
    expect(BUILDERS[m]).toBeDefined();
    expect(typeof BUILDERS[m]).toBe('function');
  });
});

describe('passive animals - buildMobMesh returns a Group', () => {
  it.each(NEW_PASSIVE)('%s builds a mesh without throwing', (m) => {
    expect(() => buildMobMesh(m)).not.toThrow();
    const g = buildMobMesh(m);
    expect(g).toBeDefined();
  });
});

describe('passive animals - isQuadruped', () => {
  it.each(NEW_PASSIVE)('%s is a quadruped', (m) => {
    expect(isQuadruped(m)).toBe(true);
  });
});

describe('passive animals - cat is a predator', () => {
  it('cat preys on chicken and rabbit', () => {
    expect(PREY_MAP.cat).toEqual(['chicken', 'rabbit']);
    expect(isPredator('cat')).toBe(true);
  });
});
