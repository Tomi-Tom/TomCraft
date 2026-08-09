/**
 * P3-5 — Ender Dragon flight AI coverage.
 *
 * Pins the behavior math (circle orbit, charge steering, perch descent) and
 * the state machine (circle↔charge↔land→perch_dragon↔circle), plus the
 * aiSystem filter that prevents the terrestrial loop from double-updating the
 * dragon. No THREE.js: the system depends only on transforms/velocities/
 * aiStates/mobTags + an optional ChunkManager (for perch ground detection).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EcsWorld } from '../../core/ecs/world';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { healths } from '../../gameplay/components/health';
import { aiStates, type AiState } from '../../gameplay/components/aiState';
import { mobTags, type MobTag } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { accessoryTags } from '../../gameplay/components/accessoryTag';
import { createDragonBossSystem } from '../../gameplay/systems/dragonBossSystem';
import { createAiSystem } from '../../gameplay/systems/aiSystem';
import {
  DRAGON_ORBIT_SPEED,
  DRAGON_CHARGE_SPEED,
  DRAGON_CHARGE_DURATION,
  DRAGON_CHARGE_COOLDOWN,
  DRAGON_PERCH_DURATION,
} from '../../gameplay/systems/aiDragon';

function clearAllStores(): void {
  transforms.clear();
  velocities.clear();
  colliders.clear();
  healths.clear();
  aiStates.clear();
  mobTags.clear();
  playerTags.clear();
  accessoryTags.clear();
}

const DRAGON_PRESET = { hp: 200, width: 16, height: 8, damage: 10, detection: 64, speed: 1.5 };

function makeMobTag(overrides: Partial<MobTag> = {}): MobTag {
  return {
    mobType: 'ender_dragon',
    attackCooldown: 0,
    detectionRange: DRAGON_PRESET.detection,
    attackDamage: DRAGON_PRESET.damage,
    moveSpeed: DRAGON_PRESET.speed,
    personality: 'aggressive',
    retaliating: false,
    isFlying: true,
    variant: 0,
    hunger: 0,
    fatigue: 0,
    homeX: 0,
    homeZ: 0,
    territoryRadius: 64,
    packId: 0,
    isBoss: true,
    ...overrides,
  };
}

function makeDragonAi(overrides: Partial<AiState> = {}): AiState {
  return {
    state: 'circle',
    target: 0,
    targetEntity: null,
    timer: 0,
    stuckTimer: 0,
    wanderChangeTimer: 0,
    headYaw: 0,
    lookTimer: 0,
    lastX: 0,
    lastZ: 0,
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
    flightTarget: { x: 0, y: 55, z: 0 },
    homeY: 55,
    orbitCenter: { x: 0, z: 0 },
    orbitRadius: 32,
    orbitAngle: 0,
    orbitDir: 1,
    chargeCooldown: 100,
    perchTimer: 100,
    fireballCooldown: 100,
    ...overrides,
  };
}

/** Spawn a dragon entity directly (no spawnSystem) so tests control every field.
 *  Uses a fresh EcsWorld so the dragon id never collides with a player id
 *  (each world starts its id counter at 0). */
function spawnDragon(
  world: EcsWorld,
  x: number,
  y: number,
  z: number,
  aiOverrides: Partial<AiState> = {},
): number {
  const e = world.spawn();
  transforms.set(e, { x, y, z, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx: 0, dy: 0, dz: 0 });
  colliders.set(e, { width: 16, height: 8, depth: 16 });
  healths.set(e, { current: 200, max: 200 });
  aiStates.set(e, makeDragonAi(aiOverrides));
  mobTags.set(e, makeMobTag({ homeX: x, homeZ: z }));
  return e;
}

/** Spawn a player entity on the given world. */
function spawnPlayer(world: EcsWorld, x: number, y: number, z: number): number {
  const p = world.spawn();
  transforms.set(p, { x, y, z, rx: 0, ry: 0, rz: 0 });
  playerTags.set(p, { creative: true, dimension: undefined });
  return p;
}

let bus: EventBus;
let cm: ChunkManager;
let world: EcsWorld;

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  world = new EcsWorld();
  clearAllStores();
});

afterEach(() => {
  clearAllStores();
});

describe('dragonBossSystem - circle math', () => {
  it('advances the orbit angle by DRAGON_ORBIT_SPEED * dt each tick', () => {
    const e = spawnDragon(world, 32, 55, 0, { orbitAngle: 0, orbitDir: 1 });
    const sys = createDragonBossSystem(world, cm);
    sys.update(1);
    const ai = aiStates.get(e);
    expect(ai).toBeDefined();
    expect(ai?.orbitAngle).toBeCloseTo(DRAGON_ORBIT_SPEED * 1, 5);
  });

  it('sets tangential velocity (-sin*r*speed*dir, cos*r*speed*dir)', () => {
    const e = spawnDragon(world, 32, 55, 0, { orbitAngle: 0, orbitDir: 1, orbitRadius: 32 });
    const sys = createDragonBossSystem(world, cm);
    const dt = 0.1;
    sys.update(dt);
    const vel = velocities.get(e);
    expect(vel).toBeDefined();
    // Velocity is computed at the post-increment angle (speed*dt).
    const angle = DRAGON_ORBIT_SPEED * dt;
    expect(vel?.dx).toBeCloseTo(-Math.sin(angle) * 32 * DRAGON_ORBIT_SPEED, 5);
    expect(vel?.dz).toBeCloseTo(Math.cos(angle) * 32 * DRAGON_ORBIT_SPEED, 5);
  });

  it('reverses direction when orbitDir is -1', () => {
    const e = spawnDragon(world, 32, 55, 0, { orbitAngle: 0, orbitDir: -1, orbitRadius: 32 });
    const sys = createDragonBossSystem(world, cm);
    const dt = 0.1;
    sys.update(dt);
    const vel = velocities.get(e);
    // angle = orbitDir * speed * dt (negative here), velocity uses the same
    // orbitDir factor, so dz stays positive but dx flips sign vs dir=1.
    const angle = -DRAGON_ORBIT_SPEED * dt;
    expect(vel?.dx).toBeCloseTo(-Math.sin(angle) * 32 * DRAGON_ORBIT_SPEED * -1, 5);
    expect(vel?.dz).toBeCloseTo(Math.cos(angle) * 32 * DRAGON_ORBIT_SPEED * -1, 5);
  });
});

describe('dragonBossSystem - charge steering', () => {
  it('steers toward the player at DRAGON_CHARGE_SPEED in 3D', () => {
    // timer > 0 keeps the dragon in 'charge' for the tick (fromCharge only
    // transitions back when the timer has expired).
    const e = spawnDragon(world, 0, 55, 0, {
      state: 'charge',
      timer: 1,
      orbitRadius: 32,
    });
    spawnPlayer(world, 10, 55, 0); // player at +X → charge steers +X
    const sys = createDragonBossSystem(world, cm);
    sys.update(0.016);
    const vel = velocities.get(e);
    expect(vel).toBeDefined();
    expect(vel?.dx).toBeGreaterThan(0);
    const speed = Math.hypot(vel?.dx ?? 0, vel?.dy ?? 0, vel?.dz ?? 0);
    expect(speed).toBeCloseTo(DRAGON_CHARGE_SPEED, 3);
  });

  it('returns to circle when no player is present', () => {
    const e = spawnDragon(world, 0, 55, 0, { state: 'charge' });
    // fromCharge rolls 25% → land; force the circle branch deterministically.
    const rand = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sys = createDragonBossSystem(world, cm);
    sys.update(0.016);
    rand.mockRestore();
    expect(aiStates.get(e)?.state).toBe('circle');
  });

  it('clamps back to circle + sets cooldown when leaving the territory', () => {
    // Dragon far off-island (distance from center 100 > territoryRadius 64).
    const e = spawnDragon(world, 100, 55, 0, {
      state: 'charge',
      timer: 1,
      orbitRadius: 32,
    });
    spawnPlayer(world, 110, 55, 0);
    const sys = createDragonBossSystem(world, cm);
    sys.update(0.016);
    const ai = aiStates.get(e);
    expect(ai?.state).toBe('circle');
    expect(ai?.chargeCooldown).toBe(DRAGON_CHARGE_COOLDOWN);
  });
});

describe('dragonBossSystem - state transitions', () => {
  it('circle → charge when the player is in detectionRange and cooldown is 0', () => {
    const e = spawnDragon(world, 0, 55, 0, {
      state: 'circle',
      orbitRadius: 32,
      chargeCooldown: 0,
    });
    spawnPlayer(world, 5, 55, 0); // within 8 blocks → charge, not fireball
    const sys = createDragonBossSystem(world, cm);
    sys.update(0.016);
    const ai = aiStates.get(e);
    expect(ai?.state).toBe('charge');
    expect(ai?.timer).toBeCloseTo(DRAGON_CHARGE_DURATION, 5);
  });

  it('circle stays circle when the player is out of detectionRange', () => {
    const e = spawnDragon(world, 0, 55, 0, { state: 'circle', orbitRadius: 32 });
    spawnPlayer(world, 200, 55, 0);
    const sys = createDragonBossSystem(world, cm);
    sys.update(0.016);
    expect(aiStates.get(e)?.state).toBe('circle');
  });

  it('charge → circle with cooldown when the charge timer expires', () => {
    const e = spawnDragon(world, 0, 55, 0, { state: 'charge', timer: 0.001, orbitRadius: 32 });
    spawnPlayer(world, 5, 55, 0);
    // fromCharge rolls 25% → land; force the circle branch deterministically.
    const rand = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sys = createDragonBossSystem(world, cm);
    sys.update(0.016);
    rand.mockRestore();
    const ai = aiStates.get(e);
    expect(ai?.state).toBe('circle');
    expect(ai?.chargeCooldown).toBe(DRAGON_CHARGE_COOLDOWN);
  });

  it('perch_dragon → circle when the perch timer expires', () => {
    const e = spawnDragon(world, 0, 57, 0, { state: 'perch_dragon', perchTimer: 0.001 });
    const sys = createDragonBossSystem(world, cm);
    sys.update(0.016);
    expect(aiStates.get(e)?.state).toBe('circle');
  });

  it('land → perch_dragon with armed perchTimer once near the ground', () => {
    // heightAt returns 50 → targetY = 52. Dragon at y=51.5 is within 0.5.
    cm.set(0, 0, new Chunk(0, 0));
    const chunk = cm.get(0, 0);
    expect(chunk).toBeDefined();
    chunk?.setBlock(0, 50, 0, BlockType.STONE);
    const e = spawnDragon(world, 0.5, 51.5, 0.5, { state: 'land' });
    const sys = createDragonBossSystem(world, cm);
    sys.update(0.016);
    const ai = aiStates.get(e);
    expect(ai?.state).toBe('perch_dragon');
    expect(ai?.perchTimer).toBeCloseTo(DRAGON_PERCH_DURATION, 5);
  });
});

describe('dragonBossSystem - robustness', () => {
  it('does not crash with no dragon entities', () => {
    const sys = createDragonBossSystem(world, cm);
    expect(() => sys.update(0.016)).not.toThrow();
  });

  it('does not crash with no player (pp = null)', () => {
    const e = spawnDragon(world, 32, 55, 0, { state: 'circle', orbitRadius: 32 });
    const sys = createDragonBossSystem(world, cm);
    expect(() => sys.update(0.016)).not.toThrow();
    expect(aiStates.get(e)?.state).toBe('circle');
  });

  it('is deterministic: 100 ticks from the same seed produce the same orbit angle', () => {
    // No player + perchTimer held positive keeps `fromCircle` from rolling its
    // 1% `→ land` chance, so the orbit angle is a pure integral of speed*dt
    // and two independent runs must converge identically.
    function run(): number {
      clearAllStores();
      const w = new EcsWorld();
      const e = spawnDragon(w, 32, 55, 0, {
        orbitAngle: 0,
        orbitDir: 1,
        orbitRadius: 32,
        perchTimer: 100,
        chargeCooldown: 100,
      });
      const sys = createDragonBossSystem(world, cm);
      for (let i = 0; i < 100; i++) sys.update(0.016);
      return aiStates.get(e)?.orbitAngle ?? -1;
    }
    const a = run();
    const b = run();
    expect(a).toBeCloseTo(b, 8);
  });
});

describe('dragonBossSystem - aiSystem filter', () => {
  it('the generic aiSystem does not transition the dragon out of circle', () => {
    // A terrestrial mob in 'idle' would wander after its timer expires. The
    // dragon must stay in 'circle' because the aiSystem filters it out.
    const e = spawnDragon(world, 32, 55, 0, { state: 'circle', timer: 0, orbitRadius: 32 });
    const ai = createAiSystem(cm);
    // Many ticks with runNeeds true — a terrestrial mob would have wandered.
    for (let i = 0; i < 60; i++) ai.update(0.05);
    expect(aiStates.get(e)?.state).toBe('circle');
  });
});
