/**
 * @file fallDamageSystem.test.ts
 * @description Tests fall damage thresholds, scaling, creative/ladder cancellation, events and Feather Falling
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { healths } from '../../gameplay/components/health';
import { playerTags } from '../../gameplay/components/playerTag';
import { armorSlots } from '../../gameplay/components/armor';
import { createFallDamageSystem } from '../../gameplay/systems/fallDamageSystem';
import { groundedMap } from '../../gameplay/systems/collisionSystem';
import { onLadderMap } from '../../gameplay/systems/physicsSystem';
import { EcsWorld } from '../../core/ecs/world';
import { EventBus } from '../../core/events/eventBus';
import { BlockType } from '../../world/block/blockType';

/**
 * Drives one fall+land cycle: simulate `fallTicks` ticks of free-fall starting
 * at `originY`, then place the entity on the ground at `landY` and run one
 * grounded tick. Returns the entity id.
 */
function simulateFall(
  world: EcsWorld,
  system: { update: (dt: number) => void },
  originY: number,
  landY: number,
  fallTicks = 4,
  options: { creative?: boolean; withHealth?: boolean } = {},
): number {
  const player = world.spawn();
  transforms.set(player, { x: 0, y: originY, z: 0, rx: 0, ry: 0, rz: 0 });
  velocities.set(player, { dx: 0, dy: -10, dz: 0 });
  colliders.set(player, { width: 0.6, height: 1.8, depth: 0.6 });
  playerTags.set(player, { creative: options.creative ?? false });
  if (options.withHealth !== false) {
    healths.set(player, { current: 20, max: 20 });
  }

  // Falling phase — not grounded, dy < -0.5.
  // Keep tf.y at originY so the system captures it as `highestY`. The actual
  // descent is collapsed into the landing snap below; only highestY and landY
  // matter to the damage formula.
  groundedMap.set(player, false);
  onLadderMap.set(player, false);
  for (let i = 0; i < fallTicks; i++) {
    system.update(1 / 60);
  }

  // Landing phase — snap to landY, mark grounded. Keep dy < -0.5 so the
  // system still classifies this tick as a "falling" tick (one extra fall
  // tick is incremented before the grounded reset can run).
  const tf = transforms.get(player);
  if (tf) tf.y = landY;
  groundedMap.set(player, true);
  system.update(1 / 60);

  return player;
}

describe('FallDamageSystem', () => {
  let world: EcsWorld;
  let bus: EventBus;
  let system: ReturnType<typeof createFallDamageSystem>;

  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    colliders.clear();
    healths.clear();
    playerTags.clear();
    armorSlots.clear();
    groundedMap.clear();
    onLadderMap.clear();
    world = new EcsWorld();
    bus = new EventBus();
    system = createFallDamageSystem(bus);
  });

  it('does not crash with no entities', () => {
    expect(() => system.update(1 / 60)).not.toThrow();
  });

  it('does not damage when fall distance is at or below the 3-block threshold', () => {
    // 3-block fall — exactly at threshold, no damage in MC.
    const player = simulateFall(world, system, 53, 50);
    const hp = healths.get(player);
    expect(hp?.current).toBe(20);
  });

  it('does not damage on a 1-block hop', () => {
    const player = simulateFall(world, system, 51, 50);
    const hp = healths.get(player);
    expect(hp?.current).toBe(20);
  });

  it('applies damage proportional to fall distance above the threshold', () => {
    // 8-block fall: damage = floor((8-3) * 2) = 10.
    const player = simulateFall(world, system, 58, 50);
    const hp = healths.get(player);
    expect(hp?.current).toBe(10);
  });

  it('scales damage with bigger falls (more distance => more damage)', () => {
    const small = simulateFall(world, system, 55, 50); // 5 blocks -> 4 damage
    const big = simulateFall(world, system, 60, 50); // 10 blocks -> 14 damage
    const smallHp = healths.get(small);
    const bigHp = healths.get(big);
    expect(smallHp?.current).toBeGreaterThan(bigHp?.current ?? 0);
  });

  it('kills the player on a fall far exceeding max HP (HP clamps to 0)', () => {
    // 100-block fall: floor((100-3)*2) = 194 -> capped at MAX_DAMAGE=40 -> HP = 0.
    const player = simulateFall(world, system, 150, 50);
    const hp = healths.get(player);
    expect(hp?.current).toBe(0);
  });

  it('skips fall damage entirely in creative mode', () => {
    const player = simulateFall(world, system, 100, 50, 4, { creative: true });
    const hp = healths.get(player);
    expect(hp?.current).toBe(20);
  });

  it('grabbing a ladder during the fall cancels accumulated fall damage', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 100, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(player, { dx: 0, dy: -10, dz: 0 });
    colliders.set(player, { width: 0.6, height: 1.8, depth: 0.6 });
    playerTags.set(player, { creative: false });
    healths.set(player, { current: 20, max: 20 });
    groundedMap.set(player, false);
    onLadderMap.set(player, false);

    // Fall a long way first — keep tf.y high so highestY is captured.
    for (let i = 0; i < 4; i++) {
      system.update(1 / 60);
    }

    // Grab a ladder mid-air — this should reset fall tracking.
    onLadderMap.set(player, true);
    system.update(1 / 60);

    // Step off the ladder and land just below.
    onLadderMap.set(player, false);
    const tf = transforms.get(player);
    if (tf) tf.y -= 1;
    const vel = velocities.get(player);
    if (vel) vel.dy = 0;
    groundedMap.set(player, true);
    system.update(1 / 60);

    const hp = healths.get(player);
    expect(hp?.current).toBe(20);
  });

  it('does not damage if the entity never accumulates the minimum fall ticks', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 60, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(player, { dx: 0, dy: -10, dz: 0 });
    colliders.set(player, { width: 0.6, height: 1.8, depth: 0.6 });
    playerTags.set(player, { creative: false });
    healths.set(player, { current: 20, max: 20 });

    // One fall tick only, then immediately grounded.
    groundedMap.set(player, false);
    onLadderMap.set(player, false);
    system.update(1 / 60);

    const tf = transforms.get(player);
    if (tf) tf.y = 50;
    const vel = velocities.get(player);
    if (vel) vel.dy = 0;
    groundedMap.set(player, true);
    system.update(1 / 60);

    const hp = healths.get(player);
    expect(hp?.current).toBe(20);
  });

  it('emits a PlayerLand event with the fall distance when a player lands', () => {
    let observedDist: number | null = null;
    bus.on<{ fallDist: number }>('PlayerLand', (data) => {
      observedDist = data.fallDist;
    });

    simulateFall(world, system, 60, 50); // 10-block fall
    expect(observedDist).not.toBeNull();
    expect(observedDist ?? 0).toBeCloseTo(10, 5);
  });

  it('emits a FallDamage event when damage is applied', () => {
    let observedDamage = 0;
    bus.on<{ damage: number }>('FallDamage', (data) => {
      observedDamage = data.damage;
    });

    simulateFall(world, system, 58, 50); // 8 blocks -> 10 damage
    expect(observedDamage).toBe(10);
  });

  it('Feather Falling boots reduce fall damage', () => {
    // Same fall, with vs without feather falling IV.
    const baseline = simulateFall(world, system, 60, 50); // 10 blocks -> 14 damage
    const baselineHp = healths.get(baseline)?.current ?? 0;

    // New entity with feather falling boots.
    const protectedPlayer = world.spawn();
    transforms.set(protectedPlayer, { x: 0, y: 60, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(protectedPlayer, { dx: 0, dy: -10, dz: 0 });
    colliders.set(protectedPlayer, { width: 0.6, height: 1.8, depth: 0.6 });
    playerTags.set(protectedPlayer, { creative: false });
    healths.set(protectedPlayer, { current: 20, max: 20 });
    armorSlots.set(protectedPlayer, {
      helmet: null,
      chestplate: null,
      leggings: null,
      boots: {
        type: BlockType.DIAMOND_BOOTS,
        count: 1,
        durability: 363,
        enchantments: { feather_falling: 4 },
      },
    });

    groundedMap.set(protectedPlayer, false);
    onLadderMap.set(protectedPlayer, false);
    for (let i = 0; i < 4; i++) {
      system.update(1 / 60);
    }
    const tf = transforms.get(protectedPlayer);
    if (tf) tf.y = 50;
    const vel = velocities.get(protectedPlayer);
    if (vel) vel.dy = 0;
    groundedMap.set(protectedPlayer, true);
    system.update(1 / 60);

    const protectedHp = healths.get(protectedPlayer)?.current ?? 0;
    expect(protectedHp).toBeGreaterThan(baselineHp);
  });
});
