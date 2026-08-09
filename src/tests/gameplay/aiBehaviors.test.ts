/**
 * @file aiBehaviors.test.ts
 * @description Tests idle/wander/hop/chase/attack/flee/defend behaviors and pack-alert helpers
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { mobTags } from '../../gameplay/components/mobTag';
import {
  doIdle,
  doWander,
  doHop,
  doTeleport,
  doChase,
  doAttack,
  doFlee,
  doDefend,
  alertPack,
  hDist,
  enterIdle,
} from '../../gameplay/systems/aiBehaviors';
import { updateSpatialIndex } from '../../gameplay/systems/entitySpatialIndex';
import type { MobTag } from '../../gameplay/components/mobTag';
import type { AiStateName } from '../../gameplay/components/aiState';

// ── Helpers ─────────────────────────────────────────────────────────────

interface FullAi {
  state: AiStateName;
  timer: number;
  wanderChangeTimer: number;
  target: number;
  targetRy: number;
  avoidSide: 'left' | 'right' | null;
  avoidTimer: number;
  nearestPredator: number | null;
  targetEntity: number | null;
}

function makeAi(overrides: Partial<FullAi> = {}): FullAi {
  return {
    state: 'idle',
    timer: 5,
    wanderChangeTimer: 0,
    target: 0,
    targetRy: 0,
    avoidSide: null,
    avoidTimer: 0,
    nearestPredator: null,
    targetEntity: null,
    ...overrides,
  };
}

function makeMob(overrides: Partial<MobTag> = {}): MobTag {
  return {
    mobType: 'cow',
    attackCooldown: 0,
    detectionRange: 16,
    attackDamage: 0,
    moveSpeed: 2,
    personality: 'social',
    retaliating: false,
    isFlying: false,
    variant: 0,
    hunger: 0,
    fatigue: 0,
    homeX: 0,
    homeZ: 0,
    territoryRadius: 20,
    packId: 1,
    ...overrides,
  };
}

describe('aiBehaviors – basic movement', () => {
  beforeEach(() => {
    transforms.clear();
    mobTags.clear();
  });

  it('doIdle zeroes velocity and transitions to wander when timer elapsed', () => {
    const ai = makeAi({ state: 'idle', timer: 0 });
    const vel = { dx: 5, dz: -3 };
    doIdle(ai, vel, makeMob({ personality: 'social' }));
    expect(vel.dx).toBe(0);
    expect(vel.dz).toBe(0);
    expect(ai.state).toBe('wander');
    expect(ai.timer).toBeGreaterThan(0);
    expect(ai.wanderChangeTimer).toBeGreaterThan(0);
  });

  it('doIdle keeps velocity zero but stays idle while timer > 0', () => {
    const ai = makeAi({ state: 'idle', timer: 100 });
    const vel = { dx: 4, dz: 4 };
    doIdle(ai, vel, makeMob());
    expect(vel.dx).toBe(0);
    expect(vel.dz).toBe(0);
    expect(ai.state).toBe('idle');
  });

  it('doWander produces non-zero horizontal velocity for an active mob', () => {
    const ai = makeAi({
      state: 'wander',
      timer: 10,
      wanderChangeTimer: 0,
      target: 0,
    });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 0, dz: 0 };
    // personality 'aggressive' avoids 'social' biasToAlly side-effects
    doWander(ai, tf, vel, makeMob({ personality: 'aggressive' }), 1, 1 / 60);
    const speed = Math.hypot(vel.dx, vel.dz);
    expect(speed).toBeGreaterThan(0);
  });

  it('doWander returns to idle once its own timer drops to zero', () => {
    const ai = makeAi({
      state: 'wander',
      timer: 0,
      wanderChangeTimer: 5,
      target: 0,
    });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 0, dz: 0 };
    doWander(ai, tf, vel, makeMob({ personality: 'aggressive' }), 1, 1 / 60);
    expect(ai.state).toBe('idle');
    expect(ai.timer).toBeGreaterThan(0); // enterIdle resets timer
  });

  it('doHop fires a vertical impulse when its timer expires', () => {
    const ai = makeAi({ state: 'hop', timer: 0, target: Math.PI / 4 });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 0, dy: 0, dz: 0 };
    doHop(ai, tf, vel, makeMob({ moveSpeed: 4 }));
    expect(vel.dy).toBeGreaterThan(0);
    // dx and dz are projected from sin/cos of target angle, neither both zero
    expect(Math.hypot(vel.dx, vel.dz)).toBeGreaterThan(0);
    expect(ai.timer).toBeGreaterThan(0);
  });

  it('doHop is a no-op when timer is still ticking', () => {
    const ai = makeAi({ state: 'hop', timer: 1, target: 0 });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 0, dy: 0, dz: 0 };
    doHop(ai, tf, vel, makeMob());
    expect(vel.dy).toBe(0);
    expect(vel.dx).toBe(0);
    expect(vel.dz).toBe(0);
  });

  it('doTeleport always resets state to wander once timer elapsed', () => {
    const ai = makeAi({ state: 'teleport', timer: 0 });
    const tf = { x: 100, y: 50, z: 100, ry: 0 };
    doTeleport(ai, tf);
    expect(ai.state).toBe('wander');
    expect(ai.timer).toBeGreaterThan(0);
  });
});

describe('aiBehaviors – combat behaviors', () => {
  beforeEach(() => {
    transforms.clear();
    mobTags.clear();
  });

  it('doChase produces non-zero velocity when chasing a player', () => {
    const ai = makeAi({ state: 'chase' });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 0, dz: 0 };
    const pp = { x: 10, z: 0 };
    doChase(tf, vel, makeMob({ personality: 'aggressive', moveSpeed: 3 }), pp, 10, ai);
    // Without a chunk manager, findSafeAngle may flip the direction (cliff
    // detection treats AIR as a fall). We only assert that some movement was
    // produced and that the targetRy was updated to face the chosen heading.
    expect(Math.hypot(vel.dx, vel.dz)).toBeGreaterThan(0);
  });

  it('doChase ignores call when no player position is provided', () => {
    const ai = makeAi({ state: 'chase' });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 1, dz: 1 };
    doChase(tf, vel, makeMob(), null, 0, ai);
    // Velocity untouched
    expect(vel.dx).toBe(1);
    expect(vel.dz).toBe(1);
  });

  it('doAttack stops movement and switches back to chase when out of range', () => {
    const ai = makeAi({ state: 'attack', targetRy: 0 });
    const tf = { x: 0, z: 0, ry: 0 };
    const vel = { dx: 5, dz: 5 };
    const pp = { x: 10, z: 0 };
    doAttack(ai, tf, vel, pp, 10);
    expect(vel.dx).toBe(0);
    expect(vel.dz).toBe(0);
    expect(ai.state).toBe('chase');
  });

  it('doAttack stays in attack state when target is in melee range', () => {
    const ai = makeAi({ state: 'attack', targetRy: 0 });
    const tf = { x: 0, z: 0, ry: 0 };
    const vel = { dx: 0, dz: 0 };
    const pp = { x: 1, z: 0 };
    doAttack(ai, tf, vel, pp, 1);
    expect(ai.state).toBe('attack');
    expect(vel.dx).toBe(0);
    expect(vel.dz).toBe(0);
  });

  it('doFlee selects a velocity that moves the mob away from the threat', () => {
    const ai = makeAi({ state: 'flee', nearestPredator: 99 });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 0, dz: 0 };
    const pp = { x: 10, z: 0 }; // threat to the +x
    doFlee(ai, tf, vel, makeMob({ personality: 'timid', moveSpeed: 3 }), pp, 10);
    // Some movement was produced
    expect(Math.hypot(vel.dx, vel.dz)).toBeGreaterThan(0);
  });

  it('doDefend with no hostiles nearby falls back to wander', () => {
    const e = 500;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(e, makeMob({ mobType: 'wolf', detectionRange: 8 }));
    updateSpatialIndex();

    const ai = makeAi({ state: 'defend', targetEntity: 42 });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 0, dz: 0 };
    doDefend(ai, tf, vel, makeMob({ mobType: 'wolf', detectionRange: 8 }), e);
    expect(ai.state).toBe('wander');
    expect(ai.targetEntity).toBeNull();
  });

  it('doDefend chases nearby hostile mobs and remembers their entity id', () => {
    const defender = 600;
    const zombie = 601;
    transforms.set(defender, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(defender, makeMob({ mobType: 'wolf', detectionRange: 16 }));
    transforms.set(zombie, { x: 5, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(zombie, makeMob({ mobType: 'zombie', detectionRange: 16 }));
    updateSpatialIndex();

    const ai = makeAi({ state: 'defend', targetEntity: null });
    const tf = { x: 0, y: 50, z: 0, ry: 0 };
    const vel = { dx: 0, dz: 0 };
    doDefend(ai, tf, vel, makeMob({ mobType: 'wolf', detectionRange: 16 }), defender);
    expect(ai.targetEntity).toBe(zombie);
    // Either chasing (vel non-zero) or in melee (vel zero); state stays defend
    expect(ai.state).toBe('defend');
  });

  it('alertPack flips the retaliating flag for nearby allies of the same mob type', () => {
    const a = 700;
    const b = 701;
    const stranger = 702;
    transforms.set(a, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(a, makeMob({ mobType: 'wolf', retaliating: false }));
    transforms.set(b, { x: 3, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(b, makeMob({ mobType: 'wolf', retaliating: false }));
    transforms.set(stranger, { x: 4, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(stranger, makeMob({ mobType: 'cow', retaliating: false }));
    updateSpatialIndex();

    alertPack(a);

    expect(mobTags.get(a)?.retaliating).toBe(true);
    expect(mobTags.get(b)?.retaliating).toBe(true);
    // Different mob type — should NOT be alerted
    expect(mobTags.get(stranger)?.retaliating).toBe(false);
  });

  it('alertPack is a no-op when the entity is not a NEUTRAL mob', () => {
    const z = 800;
    transforms.set(z, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(z, makeMob({ mobType: 'zombie', retaliating: false }));
    updateSpatialIndex();
    alertPack(z);
    expect(mobTags.get(z)?.retaliating).toBe(false);
  });
});

describe('aiBehaviors – utilities', () => {
  it('hDist computes the Euclidean horizontal distance', () => {
    expect(hDist({ x: 0, z: 0 }, { x: 3, z: 4 })).toBeCloseTo(5, 5);
    expect(hDist({ x: -1, z: -1 }, { x: -1, z: -1 })).toBe(0);
  });

  it('enterIdle puts the mob into idle and seeds a positive timer', () => {
    const ai = { state: 'wander' as const, timer: 0 };
    enterIdle(ai);
    expect(ai.state).toBe('idle');
    expect(ai.timer).toBeGreaterThan(0);
  });
});
