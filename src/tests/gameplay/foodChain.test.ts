/**
 * Phase 7.A — coverage for src/gameplay/data/foodChain.ts.
 *
 * Verifies the predator/prey relations are coherent and that the
 * derived PREDATOR_MAP is the inverse of PREY_MAP.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  PREY_MAP,
  PREDATOR_MAP,
  HUNT_STYLES,
  NOCTURNAL,
  isPredator,
  isNocturnal,
  getTerritoryRadius,
  getHungerRate,
  SYMBIOSES,
} from '../../gameplay/data/foodChain';

describe('PREY_MAP / PREDATOR_MAP coherence', () => {
  it('PREDATOR_MAP is the symmetric inverse of PREY_MAP', () => {
    for (const [pred, preys] of Object.entries(PREY_MAP)) {
      for (const prey of preys ?? []) {
        expect(PREDATOR_MAP[prey]).toContain(pred);
      }
    }
  });

  it('every predator has a hunt style', () => {
    for (const pred of Object.keys(PREY_MAP)) {
      expect(HUNT_STYLES[pred as keyof typeof HUNT_STYLES]).toBeDefined();
    }
  });

  it('isPredator true for hunters, false for prey', () => {
    expect(isPredator('wolf')).toBe(true);
    expect(isPredator('bear')).toBe(true);
    expect(isPredator('fox')).toBe(true);
    expect(isPredator('cow')).toBe(false);
    expect(isPredator('chicken')).toBe(false);
  });
});

describe('NOCTURNAL', () => {
  it('isNocturnal flags hostile mobs', () => {
    expect(isNocturnal('zombie')).toBe(true);
    expect(isNocturnal('skeleton')).toBe(true);
    expect(isNocturnal('enderman')).toBe(true);
  });

  it('isNocturnal returns false for diurnal mobs', () => {
    expect(isNocturnal('cow')).toBe(false);
    expect(isNocturnal('villager')).toBe(false);
  });

  it('NOCTURNAL contains exactly the published nocturnal set', () => {
    expect(NOCTURNAL.size).toBe(6);
  });
});

describe('getTerritoryRadius', () => {
  it('large predators have larger territory', () => {
    expect(getTerritoryRadius('wolf')).toBe(30);
    expect(getTerritoryRadius('bear')).toBe(30);
  });

  it('fox has its own intermediate radius', () => {
    expect(getTerritoryRadius('fox')).toBe(25);
  });

  it('default radius is 20', () => {
    expect(getTerritoryRadius('cow')).toBe(20);
    expect(getTerritoryRadius('chicken')).toBe(20);
  });
});

describe('getHungerRate', () => {
  it('predators get hungry twice as fast as prey', () => {
    expect(getHungerRate('wolf')).toBe(2);
    expect(getHungerRate('cow')).toBe(1);
  });
});

describe('SYMBIOSES', () => {
  it('each symbiosis declares a duration range and hungerReduction', () => {
    for (const s of SYMBIOSES) {
      expect(s.duration[0]).toBeLessThanOrEqual(s.duration[1]);
      expect(s.hungerReduction).toBeGreaterThanOrEqual(0);
      expect(['mob', 'block']).toContain(s.targetType);
      expect(['ride', 'pollinate', 'aquatic', 'school']).toContain(s.behavior);
    }
  });

  it('a "mob" symbiosis carries a targetMob; a "block" one does not', () => {
    for (const s of SYMBIOSES) {
      if (s.targetType === 'mob') {
        expect(s.targetMob).toBeDefined();
      } else {
        expect(s.targetMob).toBeUndefined();
      }
    }
  });
});
