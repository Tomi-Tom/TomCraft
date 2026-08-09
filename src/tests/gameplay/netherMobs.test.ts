/**
 * Phase 7.C — Nether mobs spawn-system coverage.
 *
 * Pins:
 *   - `MobType` accepts the 6 new Nether values (blaze, ghast, zombified_piglin,
 *     wither_skeleton, piglin, magma_cube).
 *   - `NETHER_HOSTILE` is exported and contains 'blaze'.
 *   - `NETHER_NEUTRAL` is exported and contains 'piglin'.
 *   - `getPlayerDimension()` defaults to OVERWORLD when no player is set.
 *   - `pickCategory()` in the Nether only ever returns Nether mob lists,
 *     regardless of the day/night toggle, and never returns Overworld mobs.
 *   - `pickCategory()` in Overworld preserves the legacy behavior (the
 *     Overworld lists never contain Nether mobs).
 *   - `spawnMob` honors FLYING_TYPES for the new Nether flyers (blaze/ghast).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { EcsWorld } from '../../core/ecs/world';
import { transforms } from '../../gameplay/components/transform';
import { mobTags, type MobType } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { DimensionId } from '../../world/dimension/dimensionId';
import {
  spawnMob,
  setIsNight,
  pickCategory,
  getPlayerDimension,
  NETHER_HOSTILE,
  NETHER_NEUTRAL,
} from '../../gameplay/systems/spawnSystem';

const NETHER_MOB_TYPES: MobType[] = [
  'blaze',
  'ghast',
  'zombified_piglin',
  'wither_skeleton',
  'piglin',
  'magma_cube',
];

const OVERWORLD_MOB_TYPES: MobType[] = [
  'zombie',
  'cow',
  'wolf',
  'enderman',
  'slime',
  'ghost',
  'bat',
];

function clearAllStores(): void {
  transforms.clear();
  mobTags.clear();
  playerTags.clear();
}

let world: EcsWorld;
let bus: EventBus;
let randomSpy: ReturnType<typeof vi.spyOn> | null = null;

beforeEach(() => {
  bus = new EventBus();
  new ChunkManager(bus);
  world = new EcsWorld();
  clearAllStores();
  setIsNight(false);
});

afterEach(() => {
  if (randomSpy) {
    randomSpy.mockRestore();
    randomSpy = null;
  }
  clearAllStores();
});

describe('netherMobs - MobType union accepts new values', () => {
  it.each(NETHER_MOB_TYPES)('accepts %s as a MobType', (m) => {
    const typed: MobType = m;
    expect(typed).toBeTruthy();
  });
});

describe('netherMobs - exported Nether lists', () => {
  it('NETHER_HOSTILE is exported and contains blaze', () => {
    expect(Array.isArray(NETHER_HOSTILE)).toBe(true);
    expect(NETHER_HOSTILE).toContain('blaze');
  });

  it('NETHER_HOSTILE contains only Nether mobs (no Overworld leak)', () => {
    for (const m of NETHER_HOSTILE) {
      expect(NETHER_MOB_TYPES).toContain(m);
    }
  });

  it('NETHER_NEUTRAL is exported and contains piglin', () => {
    expect(Array.isArray(NETHER_NEUTRAL)).toBe(true);
    expect(NETHER_NEUTRAL).toContain('piglin');
  });

  it('NETHER_NEUTRAL contains only Nether mobs (no Overworld leak)', () => {
    for (const m of NETHER_NEUTRAL) {
      expect(NETHER_MOB_TYPES).toContain(m);
    }
  });
});

describe('netherMobs - getPlayerDimension default', () => {
  it('returns OVERWORLD when no player entity exists', () => {
    expect(getPlayerDimension()).toBe(DimensionId.OVERWORLD);
  });

  it('returns OVERWORLD when player has no dimension set', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    expect(getPlayerDimension()).toBe(DimensionId.OVERWORLD);
  });

  it('returns NETHER when player is in the Nether', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false, dimension: DimensionId.NETHER });
    expect(getPlayerDimension()).toBe(DimensionId.NETHER);
  });
});

describe('netherMobs - pickCategory dimension filter', () => {
  it('in the Nether, only returns Nether mob lists (day)', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false, dimension: DimensionId.NETHER });
    setIsNight(false);

    const allNether = [...NETHER_HOSTILE, ...NETHER_NEUTRAL];
    // Sweep random across [0,1) to cover both branches (hostile < 0.7, neutral >= 0.7).
    for (const r of [0.0, 0.3, 0.69, 0.7, 0.9, 0.99]) {
      randomSpy = vi.spyOn(Math, 'random').mockReturnValue(r);
      const cat = pickCategory();
      for (const m of cat) {
        expect(allNether).toContain(m);
      }
      randomSpy.mockRestore();
      randomSpy = null;
    }
  });

  it('in the Nether, ignores the day/night toggle (night still Nether-only)', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false, dimension: DimensionId.NETHER });
    setIsNight(true);

    const allNether = [...NETHER_HOSTILE, ...NETHER_NEUTRAL];
    for (const r of [0.0, 0.5, 0.8]) {
      randomSpy = vi.spyOn(Math, 'random').mockReturnValue(r);
      const cat = pickCategory();
      for (const m of cat) {
        expect(allNether).toContain(m);
      }
      randomSpy.mockRestore();
      randomSpy = null;
    }
  });

  it('in the Nether, never returns Overworld mobs', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false, dimension: DimensionId.NETHER });

    for (const r of [0.0, 0.5, 0.7, 0.99]) {
      randomSpy = vi.spyOn(Math, 'random').mockReturnValue(r);
      const cat = pickCategory();
      for (const m of cat) {
        expect(OVERWORLD_MOB_TYPES).not.toContain(m);
      }
      randomSpy.mockRestore();
      randomSpy = null;
    }
  });

  it('in Overworld (default, no player), never returns Nether mobs', () => {
    // No player -> getPlayerDimension() returns OVERWORLD.
    for (const r of [0.0, 0.3, 0.5, 0.7, 0.9, 0.99]) {
      randomSpy = vi.spyOn(Math, 'random').mockReturnValue(r);
      const cat = pickCategory();
      for (const m of cat) {
        expect(NETHER_MOB_TYPES).not.toContain(m);
      }
      randomSpy.mockRestore();
      randomSpy = null;
    }
  });

  it('in Overworld at night, never returns Nether mobs', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false, dimension: DimensionId.OVERWORLD });
    setIsNight(true);

    for (const r of [0.0, 0.5, 0.75, 0.99]) {
      randomSpy = vi.spyOn(Math, 'random').mockReturnValue(r);
      const cat = pickCategory();
      for (const m of cat) {
        expect(NETHER_MOB_TYPES).not.toContain(m);
      }
      randomSpy.mockRestore();
      randomSpy = null;
    }
  });
});

describe('netherMobs - spawnMob Nether flying types', () => {
  it('sets isFlying=true for blaze', () => {
    spawnMob(world, 'blaze', 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.isFlying).toBe(true);
  });

  it('sets isFlying=true for ghast', () => {
    spawnMob(world, 'ghast', 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.isFlying).toBe(true);
  });

  it('sets isFlying=false for ground Nether mob (magma_cube)', () => {
    spawnMob(world, 'magma_cube', 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.isFlying).toBe(false);
  });
});

describe('netherMobs - spawnMob Nether presets', () => {
  it('blaze preset is applied (hp/damage/speed)', () => {
    spawnMob(world, 'blaze', 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.attackDamage).toBe(6);
    expect(mob.moveSpeed).toBe(1.0);
    expect(mob.detectionRange).toBe(16);
    const hp = mob;
    // health is on the healths store; just check mobTag fields here.
    expect(hp.mobType).toBe('blaze');
  });

  it('ghast preset is applied (large damage/detection)', () => {
    spawnMob(world, 'ghast', 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.attackDamage).toBe(17);
    expect(mob.detectionRange).toBe(28);
    expect(mob.mobType).toBe('ghast');
  });
});
