import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { healths } from '../../gameplay/components/health';
import { mobTags } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { colliders } from '../../gameplay/components/collider';
import { aiStates } from '../../gameplay/components/aiState';
import { inputState } from '../../gameplay/components/inputState';
import { createCombatSystem } from '../../gameplay/systems/combatSystem';
import { EcsWorld } from '../../core/ecs/world';
import { EventBus } from '../../core/events/eventBus';

describe('CombatSystem', () => {
  let world: EcsWorld;
  let bus: EventBus;
  let system: ReturnType<typeof createCombatSystem>;

  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    healths.clear();
    mobTags.clear();
    playerTags.clear();
    colliders.clear();
    aiStates.clear();
    // Reset module-level inputState to known defaults
    inputState.attack = false;
    world = new EcsWorld();
    bus = new EventBus();
    system = createCombatSystem(world, bus);
  });

  it('does not crash with no entities', () => {
    expect(() => system.update(1 / 60)).not.toThrow();
  });

  it('does not damage mob outside attack range', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    const mob = world.spawn();
    transforms.set(mob, { x: 100, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    healths.set(mob, { current: 20, max: 20 });
    mobTags.set(mob, {
      mobType: 'zombie',
      attackCooldown: 0,
      detectionRange: 16,
      attackDamage: 3,
      moveSpeed: 3,
      personality: 'aggressive',
      retaliating: false,
      isFlying: false,
      variant: 0,
      hunger: 0,
      fatigue: 0,
      homeX: 0,
      homeZ: 0,
      territoryRadius: 0,
      packId: 0,
    });

    system.update(1 / 60);

    const hp = healths.get(mob);
    expect(hp?.current).toBe(20);
  });

  it('damages mob when player attacks within range', () => {
    // Force the module-level playerAttackTimer to 0 by creating a fresh system
    // and ensuring attack input is on
    inputState.attack = true;

    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    const mob = world.spawn();
    // Place mob within ATTACK_RANGE (3.0)
    transforms.set(mob, { x: 2, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    healths.set(mob, { current: 20, max: 20 });
    velocities.set(mob, { dx: 0, dy: 0, dz: 0 });
    mobTags.set(mob, {
      mobType: 'zombie',
      attackCooldown: 0,
      detectionRange: 16,
      attackDamage: 3,
      moveSpeed: 3,
      personality: 'aggressive',
      retaliating: false,
      isFlying: false,
      variant: 0,
      hunger: 0,
      fatigue: 0,
      homeX: 0,
      homeZ: 0,
      territoryRadius: 0,
      packId: 0,
    });

    system.update(1 / 60);

    // Mob should have taken damage (PLAYER_ATTACK_DAMAGE = 1 bare-hand)
    const hp = healths.get(mob);
    expect(hp?.current).toBeLessThan(20);
  });

  it('does not damage mob again during iframe cooldown', () => {
    inputState.attack = true;

    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    const mob = world.spawn();
    transforms.set(mob, { x: 2, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    // Pre-set iframeCooldown to simulate the mob was just hit
    healths.set(mob, { current: 20, max: 20, iframeCooldown: 0.5 });
    velocities.set(mob, { dx: 0, dy: 0, dz: 0 });
    mobTags.set(mob, {
      mobType: 'zombie',
      attackCooldown: 0,
      detectionRange: 16,
      attackDamage: 3,
      moveSpeed: 3,
      personality: 'aggressive',
      retaliating: false,
      isFlying: false,
      variant: 0,
      hunger: 0,
      fatigue: 0,
      homeX: 0,
      homeZ: 0,
      territoryRadius: 0,
      packId: 0,
    });

    system.update(1 / 60);

    // HP should still be 20 because iframe is active
    const hp = healths.get(mob);
    expect(hp?.current).toBe(20);
  });

  it('mob does not damage player in creative mode', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    healths.set(player, { current: 20, max: 20 });
    playerTags.set(player, { creative: true });

    const mob = world.spawn();
    transforms.set(mob, { x: 1, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(mob, {
      mobType: 'zombie',
      attackCooldown: 0,
      detectionRange: 16,
      attackDamage: 3,
      moveSpeed: 3,
      personality: 'aggressive',
      retaliating: false,
      isFlying: false,
      variant: 0,
      hunger: 0,
      fatigue: 0,
      homeX: 0,
      homeZ: 0,
      territoryRadius: 0,
      packId: 0,
    });
    aiStates.set(mob, {
      state: 'attack',
      target: player,
      targetEntity: player,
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
    });

    system.update(1 / 60);

    const php = healths.get(player);
    expect(php?.current).toBe(20);
  });

  it('applies knockback in the correct direction when mob is hit', () => {
    inputState.attack = true;

    const player = world.spawn();
    // Player at origin
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    const mob = world.spawn();
    // Mob is 2 units to the positive-x side of the player
    transforms.set(mob, { x: 2, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    healths.set(mob, { current: 20, max: 20 });
    velocities.set(mob, { dx: 0, dy: 0, dz: 0 });
    mobTags.set(mob, {
      mobType: 'zombie',
      attackCooldown: 0,
      detectionRange: 16,
      attackDamage: 3,
      moveSpeed: 3,
      personality: 'aggressive',
      retaliating: false,
      isFlying: false,
      variant: 0,
      hunger: 0,
      fatigue: 0,
      homeX: 0,
      homeZ: 0,
      territoryRadius: 0,
      packId: 0,
    });

    // playerAttackTimer is module-scoped and may be non-zero from a prior test.
    // Drain it by advancing time by more than PLAYER_ATTACK_COOLDOWN (0.4 s).
    system.update(0.5);

    const vel = velocities.get(mob);
    // Knockback should push mob away from player (positive x direction)
    expect(vel?.dx).toBeGreaterThan(0);
    // Knockback always adds upward impulse
    expect(vel?.dy).toBeGreaterThan(0);
  });
});
