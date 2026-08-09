/** @vitest-environment jsdom */
/**
 * Phase 7.A — coverage for src/gameplay/systems/achievementSystem.ts.
 *
 * The module owns module-level state (`unlocked` set, `initialized` flag,
 * `toastContainer`). Tests use vi.resetModules + dynamic import so each
 * test sees a fresh state.
 *
 * What we pin:
 *   - initAchievements rehydrates from localStorage (and survives malformed JSON)
 *   - initAchievements is idempotent
 *   - unlockAchievement creates the entry and persists to localStorage
 *   - second unlock of the same id is a no-op (no duplicate, no extra toast)
 *   - unknown ids are ignored
 *   - a fresh unlock emits a toast (DOM side-effect == "event emitted on unlock")
 *   - getAllAchievements returns one entry per def with required fields
 *   - getAllAchievements order is stable across calls
 *   - getAllAchievements reflects per-entry unlock status
 *   - hasAchievement reads false before unlock, true after
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

const STORAGE_KEY = 'tomcraft_achievements';

async function load(): Promise<typeof import('../../gameplay/systems/achievementSystem')> {
  return import('../../gameplay/systems/achievementSystem');
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

describe('achievementSystem — initAchievements', () => {
  it('does not throw on an empty localStorage', async () => {
    const mod = await load();
    expect(() => mod.initAchievements()).not.toThrow();
  });

  it('rehydrates previously unlocked ids from localStorage', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(['first_wood', 'first_stone']));
    const mod = await load();
    mod.initAchievements();
    expect(mod.hasAchievement('first_wood')).toBe(true);
    expect(mod.hasAchievement('first_stone')).toBe(true);
    expect(mod.hasAchievement('first_diamond')).toBe(false);
  });

  it('survives malformed JSON in localStorage without throwing', async () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json');
    const mod = await load();
    expect(() => mod.initAchievements()).not.toThrow();
    const all = mod.getAllAchievements();
    expect(all.every((a) => !a.unlocked)).toBe(true);
  });

  it('is idempotent — second call does not reset unlocks made in-between', async () => {
    const mod = await load();
    mod.initAchievements();
    mod.unlockAchievement('first_wood');
    mod.initAchievements(); // should be a no-op
    expect(mod.hasAchievement('first_wood')).toBe(true);
  });
});

describe('achievementSystem — unlockAchievement', () => {
  it('creates the unlocked entry and persists it to localStorage', async () => {
    const mod = await load();
    mod.initAchievements();
    mod.unlockAchievement('first_wood');
    expect(mod.hasAchievement('first_wood')).toBe(true);
    const stored = localStorage.getItem(STORAGE_KEY);
    expect(stored).not.toBeNull();
    const parsed = JSON.parse(stored ?? '[]') as string[];
    expect(parsed).toContain('first_wood');
  });

  it('is a no-op on the second unlock of the same id (no duplicate, no extra toast)', async () => {
    const mod = await load();
    mod.initAchievements();
    mod.unlockAchievement('first_stone');
    const toastsAfterFirst = document.body.innerHTML;
    mod.unlockAchievement('first_stone');
    const toastsAfterSecond = document.body.innerHTML;
    expect(toastsAfterSecond).toBe(toastsAfterFirst);

    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as string[];
    const occurrences = parsed.filter((id) => id === 'first_stone').length;
    expect(occurrences).toBe(1);
  });

  it('ignores unknown achievement ids', async () => {
    const mod = await load();
    mod.initAchievements();
    expect(() => mod.unlockAchievement('does_not_exist')).not.toThrow();
    expect(mod.hasAchievement('does_not_exist')).toBe(false);
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as string[];
    expect(parsed).not.toContain('does_not_exist');
  });

  it('emits a toast (DOM side-effect) on a fresh unlock', async () => {
    const mod = await load();
    mod.initAchievements();
    const before = document.body.children.length;
    mod.unlockAchievement('first_diamond');
    expect(document.body.children.length).toBeGreaterThan(before);
    expect(document.body.textContent).toContain('Diamants');
  });
});

describe('achievementSystem — getAllAchievements', () => {
  it('returns one entry per definition with all required fields', async () => {
    const mod = await load();
    mod.initAchievements();
    const all = mod.getAllAchievements();
    expect(all.length).toBeGreaterThan(0);
    for (const a of all) {
      expect(typeof a.id).toBe('string');
      expect(typeof a.name).toBe('string');
      expect(typeof a.description).toBe('string');
      expect(typeof a.icon).toBe('string');
      expect(typeof a.unlocked).toBe('boolean');
    }
  });

  it('produces a stable order across calls', async () => {
    const mod = await load();
    mod.initAchievements();
    const ids1 = mod.getAllAchievements().map((a) => a.id);
    const ids2 = mod.getAllAchievements().map((a) => a.id);
    expect(ids2).toEqual(ids1);
  });

  it('reflects unlock state per entry', async () => {
    const mod = await load();
    mod.initAchievements();
    mod.unlockAchievement('first_craft');
    const all = mod.getAllAchievements();
    const craft = all.find((a) => a.id === 'first_craft');
    const furnace = all.find((a) => a.id === 'first_furnace');
    expect(craft?.unlocked).toBe(true);
    expect(furnace?.unlocked).toBe(false);
  });

  it('contains only unique ids', async () => {
    const mod = await load();
    mod.initAchievements();
    const ids = mod.getAllAchievements().map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('achievementSystem — hasAchievement', () => {
  it('returns false for an id that was never unlocked', async () => {
    const mod = await load();
    mod.initAchievements();
    expect(mod.hasAchievement('first_iron')).toBe(false);
  });

  it('returns true after a successful unlock', async () => {
    const mod = await load();
    mod.initAchievements();
    mod.unlockAchievement('first_iron');
    expect(mod.hasAchievement('first_iron')).toBe(true);
  });
});
