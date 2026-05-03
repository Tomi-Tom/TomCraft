/**
 * Phase 7.A — coverage for src/gameplay/systems/ecosystemSystem.ts.
 *
 * The ecosystem system runs every TICK_INTERVAL=1.0s and on each tick
 * walks every mob entity and updates four invariants:
 *   1. hunger increases at getHungerRate(mobType)/60 per tick (clamped 0..100)
 *      fatigue evolves based on (nocturnal, isNight, ai.state):
 *        - sleeping → -5/60
 *        - "in its right phase" (nocturnal-at-night OR diurnal-by-day) → -2/60
 *        - else → +1.5/60
 *   2. predators (PREY_MAP[mobType] defined) with hunger > 40 scan their
 *      detectionRange for the nearest prey from PREY_MAP and write it to
 *      ai.nearestPrey. Below the hunger threshold → cleared to null.
 *   3. potential prey (PREDATOR_MAP[mobType] defined) scan
 *      detectionRange * PREY_DETECTION_MULTIPLIER (1.5) for the nearest
 *      predator from PREDATOR_MAP and write it to ai.nearestPredator.
 *   4. wolves and bears scan their territoryRadius around (homeX, homeZ)
 *      for an intruder of the same mobType but different packId.
 *
 * Predator/prey/territory scans rely on the entitySpatialIndex spatial
 * hash, so each test that needs a scan calls updateSpatialIndex() AFTER
 * placing the entities.
 *
 * The accumulator is module-local but the closure is per createEcosystemSystem
 * call, so each test creates a fresh System.
 *
 * Pinned invariants:
 *   - exposes System contract { name='ecosystem', update }
 *   - update(dt) below 1.0 is a no-op (accumulator gate)
 *   - update(>=1.0) ticks once and clears the accumulator
 *   - hunger increases by getHungerRate(mob)/60 per tick
 *   - hunger is clamped to [0, 100]
 *   - sleeping mobs lose fatigue at 5/60
 *   - diurnal mob during day → fatigue ↓ 2/60
 *   - diurnal mob during night → fatigue ↑ 1.5/60
 *   - predator with hunger > 40 detects nearby prey
 *   - predator with hunger <= 40 has nearestPrey cleared to null
 *   - prey detects nearby predator
 *   - wolves with same mobType but different packId trigger territoryIntruder
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { mobTags, type MobTag, type MobType } from '../../gameplay/components/mobTag';
import { aiStates, type AiStateName } from '../../gameplay/components/aiState';
import { createEcosystemSystem } from '../../gameplay/systems/ecosystemSystem';
import { setIsNight } from '../../gameplay/systems/spawnSystem';
import { updateSpatialIndex } from '../../gameplay/systems/entitySpatialIndex';
import { getHungerRate } from '../../gameplay/data/foodChain';

let world: EcsWorld;

function clearStores(): void {
  transforms.clear();
  mobTags.clear();
  aiStates.clear();
}

function defaultMob(overrides: Partial<MobTag> = {}): MobTag {
  return {
    mobType: 'cow',
    attackCooldown: 0,
    detectionRange: 8,
    attackDamage: 0,
    moveSpeed: 1.5,
    personality: 'social',
    retaliating: false,
    isFlying: false,
    variant: 0,
    hunger: 0,
    fatigue: 50,
    homeX: 0,
    homeZ: 0,
    territoryRadius: 20,
    packId: 0,
    ...overrides,
  };
}

function placeMob(
  x: number,
  z: number,
  mobOverrides: Partial<MobTag> = {},
  aiState: AiStateName = 'idle',
): Entity {
  const e = world.spawn();
  transforms.set(e, { x, y: 64, z, rx: 0, ry: 0, rz: 0 });
  mobTags.set(e, defaultMob(mobOverrides));
  aiStates.set(e, {
    state: aiState,
    target: 0,
    targetEntity: null,
    timer: 0,
    stuckTimer: 0,
    wanderChangeTimer: 0,
    headYaw: 0,
    lookTimer: 0,
    lastX: x,
    lastZ: z,
    headPitch: 0,
    lookTarget: null,
    targetRy: 0,
    avoidSide: null,
    avoidTimer: 0,
    nearestPrey: null,
    nearestPredator: null,
    territoryIntruder: null,
    symbiosisTarget: null,
    symbiosisTimer: 0,
  });
  return e;
}

beforeEach(() => {
  world = new EcsWorld();
  clearStores();
  setIsNight(false);
  updateSpatialIndex();
});

describe('ecosystemSystem — System contract & accumulator gate', () => {
  it('exposes { name="ecosystem", update }', () => {
    const sys = createEcosystemSystem();
    expect(sys.name).toBe('ecosystem');
    expect(typeof sys.update).toBe('function');
  });

  it('update(dt < 1.0) does not advance the simulation', () => {
    const e = placeMob(0, 0, { mobType: 'cow', hunger: 10 });
    const before = mobTags.get(e);
    if (!before) throw new Error('mob missing');
    const beforeHunger = before.hunger;

    const sys = createEcosystemSystem();
    sys.update(0.5);
    sys.update(0.4); // total 0.9 — still under TICK_INTERVAL
    const after = mobTags.get(e);
    expect(after?.hunger).toBe(beforeHunger);
  });

  it('update(>=1.0) ticks once and consumes exactly TICK_INTERVAL from the accumulator', () => {
    const e = placeMob(0, 0, { mobType: 'cow', hunger: 0 });
    const sys = createEcosystemSystem();
    sys.update(1.0);
    const tag = mobTags.get(e);
    if (!tag) throw new Error('mob missing');
    // Cow is not a predator → hunger rate = 1/60 per tick.
    expect(tag.hunger).toBeCloseTo(1 / 60, 6);

    // Now an additional 0.9s should NOT trigger another tick (acc=0.9).
    sys.update(0.9);
    expect(tag.hunger).toBeCloseTo(1 / 60, 6);
  });
});

describe('ecosystemSystem — hunger/fatigue', () => {
  it('hunger increases by getHungerRate(mobType)/60 each tick', () => {
    const cow = placeMob(0, 0, { mobType: 'cow', hunger: 0 });
    const wolf = placeMob(50, 50, { mobType: 'wolf', hunger: 0 });
    const sys = createEcosystemSystem();
    sys.update(1.0);

    const cowTag = mobTags.get(cow);
    const wolfTag = mobTags.get(wolf);
    if (!cowTag || !wolfTag) throw new Error('mob missing');
    expect(cowTag.hunger).toBeCloseTo(getHungerRate('cow') / 60, 6); // 1/60
    expect(wolfTag.hunger).toBeCloseTo(getHungerRate('wolf') / 60, 6); // 2/60
  });

  it('clamps hunger to <= 100', () => {
    const e = placeMob(0, 0, { mobType: 'cow', hunger: 100 });
    const sys = createEcosystemSystem();
    sys.update(1.0);
    expect(mobTags.get(e)?.hunger).toBe(100);
  });

  it('sleeping mob loses fatigue at 5/60 per tick', () => {
    const e = placeMob(0, 0, { mobType: 'cow', fatigue: 50 }, 'sleep');
    const sys = createEcosystemSystem();
    sys.update(1.0);
    expect(mobTags.get(e)?.fatigue).toBeCloseTo(50 - 5 / 60, 6);
  });

  it('diurnal mob during the day rests (fatigue -2/60)', () => {
    setIsNight(false);
    const e = placeMob(0, 0, { mobType: 'cow', fatigue: 50 });
    const sys = createEcosystemSystem();
    sys.update(1.0);
    expect(mobTags.get(e)?.fatigue).toBeCloseTo(50 - 2 / 60, 6);
  });

  it('diurnal mob during the night accumulates fatigue (+1.5/60)', () => {
    setIsNight(true);
    const e = placeMob(0, 0, { mobType: 'cow', fatigue: 50 });
    const sys = createEcosystemSystem();
    sys.update(1.0);
    expect(mobTags.get(e)?.fatigue).toBeCloseTo(50 + 1.5 / 60, 6);
  });

  it('clamps fatigue into [0, 100]', () => {
    const e = placeMob(0, 0, { mobType: 'cow', fatigue: 0 }, 'sleep');
    const sys = createEcosystemSystem();
    sys.update(1.0);
    expect(mobTags.get(e)?.fatigue).toBe(0);

    const e2 = placeMob(0, 0, { mobType: 'cow', fatigue: 100 });
    setIsNight(true);
    const sys2 = createEcosystemSystem();
    sys2.update(1.0);
    expect(mobTags.get(e2)?.fatigue).toBe(100);
  });
});

describe('ecosystemSystem — predator scan', () => {
  it('predator with hunger > 40 picks up a nearby prey of the right type', () => {
    // wolf hunts sheep / rabbit / chicken
    const wolf = placeMob(0, 0, {
      mobType: 'wolf' as MobType,
      hunger: 80,
      detectionRange: 16,
    });
    const sheep = placeMob(3, 3, { mobType: 'sheep' as MobType });
    updateSpatialIndex();

    const sys = createEcosystemSystem();
    sys.update(1.0);

    expect(aiStates.get(wolf)?.nearestPrey).toBe(sheep);
  });

  it('predator with hunger <= 40 keeps nearestPrey=null even with prey nearby', () => {
    const wolf = placeMob(0, 0, {
      mobType: 'wolf' as MobType,
      hunger: 30, // below the 40 threshold
      detectionRange: 16,
    });
    placeMob(3, 3, { mobType: 'sheep' as MobType });
    updateSpatialIndex();

    const sys = createEcosystemSystem();
    sys.update(1.0);

    expect(aiStates.get(wolf)?.nearestPrey).toBeNull();
  });

  it('predator does not pick up an unrelated mob type as prey', () => {
    // wolf does NOT eat cows (PREY_MAP.wolf = sheep|rabbit|chicken)
    const wolf = placeMob(0, 0, {
      mobType: 'wolf' as MobType,
      hunger: 80,
      detectionRange: 16,
    });
    placeMob(3, 3, { mobType: 'cow' as MobType });
    updateSpatialIndex();

    const sys = createEcosystemSystem();
    sys.update(1.0);

    expect(aiStates.get(wolf)?.nearestPrey).toBeNull();
  });
});

describe('ecosystemSystem — prey scan', () => {
  it('a sheep detects a nearby wolf in its (1.5×detectionRange) window', () => {
    // sheep has wolf in PREDATOR_MAP. detectionRange*1.5 → 12.
    const sheep = placeMob(0, 0, { mobType: 'sheep' as MobType, detectionRange: 8 });
    const wolf = placeMob(5, 5, { mobType: 'wolf' as MobType });
    updateSpatialIndex();

    const sys = createEcosystemSystem();
    sys.update(1.0);

    expect(aiStates.get(sheep)?.nearestPredator).toBe(wolf);
  });

  it('a cow has no PREDATOR_MAP entry → nearestPredator stays null', () => {
    const cow = placeMob(0, 0, { mobType: 'cow' as MobType });
    placeMob(3, 3, { mobType: 'wolf' as MobType });
    updateSpatialIndex();

    const sys = createEcosystemSystem();
    sys.update(1.0);

    expect(aiStates.get(cow)?.nearestPredator).toBeNull();
  });
});

describe('ecosystemSystem — territory scan', () => {
  it('a wolf flags an intruding wolf of a different pack inside its territory', () => {
    const home = placeMob(0, 0, {
      mobType: 'wolf' as MobType,
      packId: 1,
      homeX: 0,
      homeZ: 0,
      territoryRadius: 30,
    });
    const intruder = placeMob(5, 5, {
      mobType: 'wolf' as MobType,
      packId: 2,
    });
    updateSpatialIndex();

    const sys = createEcosystemSystem();
    sys.update(1.0);

    expect(aiStates.get(home)?.territoryIntruder).toBe(intruder);
  });

  it('a wolf does not flag a same-pack wolf as an intruder', () => {
    const home = placeMob(0, 0, {
      mobType: 'wolf' as MobType,
      packId: 7,
      homeX: 0,
      homeZ: 0,
      territoryRadius: 30,
    });
    placeMob(5, 5, { mobType: 'wolf' as MobType, packId: 7 });
    updateSpatialIndex();

    const sys = createEcosystemSystem();
    sys.update(1.0);

    expect(aiStates.get(home)?.territoryIntruder).toBeNull();
  });

  it('non-territorial mobs (e.g. cow) never flag territoryIntruder', () => {
    const cow = placeMob(0, 0, { mobType: 'cow' as MobType });
    placeMob(3, 3, { mobType: 'cow' as MobType, packId: 99 });
    updateSpatialIndex();

    const sys = createEcosystemSystem();
    sys.update(1.0);

    expect(aiStates.get(cow)?.territoryIntruder).toBeNull();
  });
});
