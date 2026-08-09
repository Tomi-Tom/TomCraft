/**
 * Phase 7.A — coverage for src/gameplay/components/experience.ts.
 * Pins the XP curve (monotonic, level 0 = 0), addXp accumulation +
 * multi-level-up, getLevel default for unknown entities, and the
 * 0..1 range invariant of getXpProgress.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  experiences,
  xpForLevel,
  addXp,
  getLevel,
  getXpProgress,
} from '../../gameplay/components/experience';

describe('experience component', () => {
  beforeEach(() => {
    experiences.clear();
  });

  describe('xpForLevel', () => {
    it('returns 0 for level 0', () => {
      expect(xpForLevel(0)).toBe(0);
    });

    it('is strictly monotonic across the first 30 levels', () => {
      for (let level = 1; level <= 30; level++) {
        expect(xpForLevel(level)).toBeGreaterThan(xpForLevel(level - 1));
      }
    });

    it('returns finite integer values for reasonable level inputs', () => {
      for (const level of [1, 5, 10, 25, 50, 100]) {
        const xp = xpForLevel(level);
        expect(Number.isFinite(xp)).toBe(true);
        expect(Number.isInteger(xp)).toBe(true);
        expect(xp).toBeGreaterThan(0);
      }
    });
  });

  describe('addXp', () => {
    it('is a no-op when entity has no experience component', () => {
      // Unknown entity — should not throw, should not create a component.
      expect(() => addXp(42, 100)).not.toThrow();
      expect(experiences.has(42)).toBe(false);
      expect(getLevel(42)).toBe(0);
    });

    it('accumulates xp without leveling up below the level-1 threshold', () => {
      const id = 1;
      experiences.set(id, { xp: 0, level: 0 });
      const threshold = xpForLevel(1);
      addXp(id, threshold - 1);
      const exp = experiences.get(id);
      expect(exp?.xp).toBe(threshold - 1);
      expect(exp?.level).toBe(0);
    });

    it('levels up exactly once when crossing a single threshold', () => {
      const id = 2;
      experiences.set(id, { xp: 0, level: 0 });
      addXp(id, xpForLevel(1));
      expect(getLevel(id)).toBe(1);
    });

    it('handles multiple level-ups in a single addXp call', () => {
      const id = 3;
      experiences.set(id, { xp: 0, level: 0 });
      // A big chunk of XP that crosses several thresholds at once.
      const huge = xpForLevel(10);
      addXp(id, huge);
      const level = getLevel(id);
      expect(level).toBeGreaterThanOrEqual(10);
      // And not absurdly above what the curve allows.
      const exp = experiences.get(id);
      expect(exp?.xp).toBe(huge);
      expect(exp?.xp).toBeLessThan(xpForLevel(level + 1));
    });

    it('accumulates additively across multiple addXp calls', () => {
      const id = 4;
      experiences.set(id, { xp: 0, level: 0 });
      addXp(id, 3);
      addXp(id, 4);
      addXp(id, 5);
      expect(experiences.get(id)?.xp).toBe(12);
    });
  });

  describe('getLevel', () => {
    it('defaults to 0 for an unknown entity', () => {
      expect(getLevel(9999)).toBe(0);
    });

    it('returns the stored level for a known entity', () => {
      const id = 5;
      experiences.set(id, { xp: 0, level: 7 });
      expect(getLevel(id)).toBe(7);
    });
  });

  describe('getXpProgress', () => {
    it('returns 0 for an unknown entity', () => {
      expect(getXpProgress(123456)).toBe(0);
    });

    it('returns 0 right after leveling up (xp == currentLevelXp)', () => {
      const id = 6;
      experiences.set(id, { xp: xpForLevel(3), level: 3 });
      expect(getXpProgress(id)).toBe(0);
    });

    it('stays within [0, 1] across many random states', () => {
      const id = 7;
      for (let level = 0; level < 20; level++) {
        const range = xpForLevel(level + 1) - xpForLevel(level);
        for (const offset of [0, 1, Math.floor(range / 2), range - 1, range]) {
          experiences.set(id, { xp: xpForLevel(level) + offset, level });
          const p = getXpProgress(id);
          expect(p).toBeGreaterThanOrEqual(0);
          expect(p).toBeLessThanOrEqual(1);
        }
      }
    });

    it('reports ~0.5 progress when halfway between thresholds', () => {
      const id = 8;
      const level = 4;
      const lo = xpForLevel(level);
      const hi = xpForLevel(level + 1);
      const mid = lo + Math.floor((hi - lo) / 2);
      experiences.set(id, { xp: mid, level });
      const p = getXpProgress(id);
      expect(p).toBeGreaterThan(0.45);
      expect(p).toBeLessThan(0.55);
    });
  });
});
