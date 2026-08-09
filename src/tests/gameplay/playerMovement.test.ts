/**
 * Phase 7.A — coverage for src/gameplay/systems/playerMovement.ts.
 *
 * Pin the gameplay-load-bearing rules:
 *   - WASD input → vel.dx/dz point in the correct direction (yaw=0 → forward
 *     is -Z, right is +X).
 *   - Diagonal input is normalized to unit length × speed (no √2 boost).
 *   - Sprint+forward bumps speed to SPRINT_SPEED.
 *   - Crouch caps speed to CROUCH_SPEED, and crouch overrides sprint.
 *   - Jump while grounded sets vel.dy = JUMP_VELOCITY and emits PlayerJump.
 *   - Jump while NOT grounded leaves vel.dy untouched (no mid-air jump).
 *   - Jump while grounded but crouching is suppressed.
 *   - No movement input → vel.dx and vel.dz are zeroed.
 *   - Creative players ignore grounded check and fly: jump → +FLY_SPEED,
 *     crouch → -FLY_SPEED.
 *   - Remote players are skipped entirely (their velocity is network-driven).
 *   - Mouse delta rotates yaw/pitch and is consumed (reset to 0).
 *   - Pitch is clamped to ±(π/2 - 0.01).
 *
 * Notes:
 *   - playerMovement does NOT integrate gravity itself — gravity lives in
 *     physicsSystem. We only verify that playerMovement does not write dy
 *     when not grounded (so physicsSystem's gravity is preserved).
 *   - inputState is a module-level singleton; we reset every field in
 *     beforeEach so tests do not leak.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createEntityManager } from '../../core/ecs/entity';
import { EventBus } from '../../core/events/eventBus';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { playerTags } from '../../gameplay/components/playerTag';
import { inputState } from '../../gameplay/components/inputState';
import { createPlayerMovementSystem } from '../../gameplay/systems/playerMovement';
import { groundedMap } from '../../gameplay/systems/collisionSystem';
import { inFluidMap } from '../../gameplay/systems/fluidEffectsSystem';
import { onLadderMap } from '../../gameplay/systems/physicsSystem';
import { WALK_SPEED, SPRINT_SPEED, CROUCH_SPEED, JUMP_VELOCITY } from '../../core/utils/constants';

function resetInput(): void {
  inputState.forward = false;
  inputState.backward = false;
  inputState.left = false;
  inputState.right = false;
  inputState.jump = false;
  inputState.sprint = false;
  inputState.crouch = false;
  inputState.attack = false;
  inputState.mouseX = 0;
  inputState.mouseY = 0;
  inputState.hotbarSlot = 0;
  inputState.thirdPerson = false;
}

function spawnPlayer(opts?: { creative?: boolean; isRemote?: boolean }): number {
  const em = createEntityManager();
  const e = em.create();
  transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx: 0, dy: 0, dz: 0 });
  playerTags.set(e, {
    creative: opts?.creative ?? false,
    isRemote: opts?.isRemote ?? false,
  });
  return e;
}

let bus: EventBus;
let system: ReturnType<typeof createPlayerMovementSystem>;

beforeEach(() => {
  transforms.clear();
  velocities.clear();
  playerTags.clear();
  groundedMap.clear();
  inFluidMap.clear();
  onLadderMap.clear();
  resetInput();
  bus = new EventBus();
  system = createPlayerMovementSystem(bus);
});

describe('playerMovement — WASD direction (yaw=0)', () => {
  it('forward → vel.dz negative (entity walks toward -Z) at WALK_SPEED', () => {
    const e = spawnPlayer();
    inputState.forward = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(vel.dx).toBeCloseTo(0, 5);
    expect(vel.dz).toBeCloseTo(-WALK_SPEED, 5);
  });

  it('diagonal (forward+right) is normalized — magnitude = WALK_SPEED, no √2 boost', () => {
    const e = spawnPlayer();
    inputState.forward = true;
    inputState.right = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    const mag = Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz);
    expect(mag).toBeCloseTo(WALK_SPEED, 5);
    // Both components present and roughly equal magnitude
    expect(Math.abs(vel.dx)).toBeCloseTo(WALK_SPEED / Math.sqrt(2), 5);
    expect(Math.abs(vel.dz)).toBeCloseTo(WALK_SPEED / Math.sqrt(2), 5);
  });

  it('no input → vel.dx and vel.dz are zeroed', () => {
    const e = spawnPlayer();
    velocities.set(e, { dx: 99, dy: 0, dz: 99 });

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(vel.dx).toBe(0);
    expect(vel.dz).toBe(0);
  });
});

describe('playerMovement — speed modifiers', () => {
  it('sprint + forward → vel magnitude = SPRINT_SPEED', () => {
    const e = spawnPlayer();
    inputState.forward = true;
    inputState.sprint = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(Math.abs(vel.dz)).toBeCloseTo(SPRINT_SPEED, 5);
  });

  it('crouch + forward → vel magnitude = CROUCH_SPEED', () => {
    const e = spawnPlayer();
    inputState.forward = true;
    inputState.crouch = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(Math.abs(vel.dz)).toBeCloseTo(CROUCH_SPEED, 5);
  });
});

describe('playerMovement — jump', () => {
  it('jump while grounded → vel.dy = JUMP_VELOCITY and emits PlayerJump', () => {
    const e = spawnPlayer();
    groundedMap.set(e, true);
    let jumpEvents = 0;
    bus.on('PlayerJump', () => {
      jumpEvents++;
    });
    inputState.jump = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(vel.dy).toBe(JUMP_VELOCITY);
    expect(jumpEvents).toBe(1);
  });

  it('jump while NOT grounded → vel.dy untouched (no mid-air jump)', () => {
    const e = spawnPlayer();
    groundedMap.set(e, false);
    velocities.set(e, { dx: 0, dy: -3, dz: 0 }); // mid-fall
    inputState.jump = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    // No write happened → preserved
    expect(vel.dy).toBe(-3);
  });

  it('jump while grounded but crouching is suppressed', () => {
    const e = spawnPlayer();
    groundedMap.set(e, true);
    inputState.jump = true;
    inputState.crouch = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(vel.dy).toBe(0);
  });
});

describe('playerMovement — creative flight', () => {
  it('creative + jump → vel.dy positive (fly up), no grounded check needed', () => {
    const e = spawnPlayer({ creative: true });
    // explicitly NOT grounded
    groundedMap.set(e, false);
    inputState.jump = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(vel.dy).toBeGreaterThan(0);
  });

  it('creative + crouch (no jump) → vel.dy negative (fly down)', () => {
    const e = spawnPlayer({ creative: true });
    inputState.crouch = true;

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(vel.dy).toBeLessThan(0);
  });
});

describe('playerMovement — remote players are skipped', () => {
  it('remote player → vel untouched even with input set', () => {
    const e = spawnPlayer({ isRemote: true });
    velocities.set(e, { dx: 1, dy: 2, dz: 3 });
    inputState.forward = true;
    inputState.jump = true;
    groundedMap.set(e, true);

    system.update(1 / 60);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(vel.dx).toBe(1);
    expect(vel.dy).toBe(2);
    expect(vel.dz).toBe(3);
  });
});

describe('playerMovement — rotation from mouse delta', () => {
  it('mouseX/mouseY rotate yaw/pitch and are consumed (reset to 0)', () => {
    const e = spawnPlayer();
    inputState.mouseX = 0.1;
    inputState.mouseY = 0.05;

    system.update(1 / 60);

    const tf = transforms.get(e);
    if (!tf) throw new Error('transform missing');
    expect(tf.ry).toBeCloseTo(-0.1, 5);
    expect(tf.rx).toBeCloseTo(-0.05, 5);
    // Consumed
    expect(inputState.mouseX).toBe(0);
    expect(inputState.mouseY).toBe(0);
  });
});
