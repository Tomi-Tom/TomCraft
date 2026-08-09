/**
 * Phase 7.A — coverage for src/gameplay/systems/spawnSystem.ts.
 *
 * The spawn system maintains module-level state (spawnTimer, isNightTime,
 * chunkMgr, spawnBus). Each tick it accumulates dt and, every SPAWN_INTERVAL
 * = 3.0 seconds, attempts to spawn a group of mobs. Spawning bails when:
 *   - currentCount >= MAX_MOBS (50)
 *   - no player entity is registered
 *   - findSpawnPos returns null (no valid Y in 5 attempts)
 *
 * Pinned invariants:
 *   - SPAWN_INTERVAL gating: dt < 3.0 -> no spawn attempt
 *   - no-player short-circuit: trySpawn bails if no playerTag entity exists
 *   - MAX_MOBS cap: spawnGroup stops once currentCount + i >= 50
 *   - day/night toggle via setIsNight()/getIsNight()
 *   - spawnMob writes all 7 components for the entity (transform, velocity,
 *     collider, health, aiState, mobTag, accessoryTag) with values pulled
 *     from the per-mob PRESETS table
 *   - spawnMob honors FLYING_TYPES (bat/bird/bee/ghost) -> isFlying=true
 *   - spawnMob honors VARIANT_TYPES (fish/bird) -> variant in [0..5]
 *   - spawnMob emits 'MobSpawned' on the configured bus
 *
 * Math.random is stubbed to deterministic values where needed. The randomized
 * spawn placement (angle, dist, group offset) is not asserted exhaustively —
 * we only pin the deterministic invariants above.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { EcsWorld } from '../../core/ecs/world';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { healths } from '../../gameplay/components/health';
import { aiStates } from '../../gameplay/components/aiState';
import { mobTags } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { accessoryTags } from '../../gameplay/components/accessoryTag';
import {
  createSpawnSystem,
  spawnMob,
  setIsNight,
  getIsNight,
} from '../../gameplay/systems/spawnSystem';

let bus: EventBus;
let cm: ChunkManager;
let world: EcsWorld;
let randomSpy: ReturnType<typeof vi.spyOn> | null = null;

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

function spawnPlayerAt(x: number, y: number, z: number): void {
  const player = world.spawn();
  transforms.set(player, { x, y, z, rx: 0, ry: 0, rz: 0 });
  playerTags.set(player, { creative: false });
}

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  world = new EcsWorld();
  clearAllStores();
  // Reset module-level day/night toggle.
  setIsNight(false);
});

afterEach(() => {
  if (randomSpy) {
    randomSpy.mockRestore();
    randomSpy = null;
  }
});

describe('spawnSystem - day/night toggle', () => {
  it('setIsNight / getIsNight round-trip', () => {
    expect(getIsNight()).toBe(false);
    setIsNight(true);
    expect(getIsNight()).toBe(true);
    setIsNight(false);
    expect(getIsNight()).toBe(false);
  });
});

describe('spawnSystem - update gating', () => {
  it('does not attempt to spawn when dt accumulates below SPAWN_INTERVAL', () => {
    spawnPlayerAt(8, 11, 8);
    const sys = createSpawnSystem(world, cm, bus);
    // Three small ticks summing to 1.5s — well under SPAWN_INTERVAL = 3.0.
    sys.update(0.5);
    sys.update(0.5);
    sys.update(0.5);
    expect(mobTags.size).toBe(0);
  });

  it('does nothing when no player entity exists, even past SPAWN_INTERVAL', () => {
    // No player spawned. The system increments its timer but trySpawn bails.
    const sys = createSpawnSystem(world, cm, bus);
    sys.update(5.0);
    expect(mobTags.size).toBe(0);
  });
});

describe('spawnSystem - MAX_MOBS cap', () => {
  it('does not spawn additional mobs once MAX_MOBS (50) is reached', () => {
    // Pre-populate the world with 50 mob tags. The spawn system queries
    // mobTags.length and bails immediately when >= 50.
    for (let i = 0; i < 50; i++) {
      const e = world.spawn();
      mobTags.set(e, {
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
        fatigue: 0,
        homeX: 0,
        homeZ: 0,
        territoryRadius: 20,
        packId: 0,
      });
    }
    spawnPlayerAt(8, 11, 8);
    const sys = createSpawnSystem(world, cm, bus);
    sys.update(5.0);
    expect(mobTags.size).toBe(50);
  });
});

describe('spawnSystem - spawnMob component wiring', () => {
  it('writes all 7 components with preset values for a basic mob', () => {
    spawnMob(world, 'zombie', 1, 2, 3);
    expect(mobTags.size).toBe(1);

    const [[entity, mob]] = [...mobTags.entries()];
    // Preset zombie: hp=20, width=0.6, height=1.9, damage=3, detection=16, speed=2.1
    expect(mob.mobType).toBe('zombie');
    expect(mob.detectionRange).toBe(16);
    expect(mob.attackDamage).toBe(3);
    expect(mob.moveSpeed).toBe(2.1);
    expect(mob.attackCooldown).toBe(0);
    expect(mob.retaliating).toBe(false);
    expect(mob.isFlying).toBe(false);
    expect(mob.packId).toBe(0);

    const tf = transforms.get(entity);
    expect(tf?.x).toBe(1);
    expect(tf?.y).toBe(2);
    expect(tf?.z).toBe(3);

    const col = colliders.get(entity);
    expect(col?.width).toBe(0.6);
    expect(col?.height).toBe(1.9);
    expect(col?.depth).toBe(0.6);

    const hp = healths.get(entity);
    expect(hp?.current).toBe(20);
    expect(hp?.max).toBe(20);

    const vel = velocities.get(entity);
    expect(vel?.dx).toBe(0);
    expect(vel?.dy).toBe(0);
    expect(vel?.dz).toBe(0);

    expect(aiStates.has(entity)).toBe(true);
    expect(accessoryTags.has(entity)).toBe(true);
  });

  it('sets isFlying=true for FLYING_TYPES (bat)', () => {
    spawnMob(world, 'bat', 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.isFlying).toBe(true);
  });

  it('sets isFlying=false for ground-type mob (cow)', () => {
    spawnMob(world, 'cow', 0, 50, 0);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.isFlying).toBe(false);
  });

  it('rolls variant in [0..5] for VARIANT_TYPES (fish), 0 otherwise', () => {
    // Pin random to a known value; variant = floor(random * 6).
    randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    spawnMob(world, 'fish', 0, 50, 0);
    const fishMob = [...mobTags.entries()][0][1];
    expect(fishMob.variant).toBeGreaterThanOrEqual(0);
    expect(fishMob.variant).toBeLessThanOrEqual(5);

    spawnMob(world, 'cow', 0, 50, 0);
    const cowMob = [...mobTags.entries()][1][1];
    expect(cowMob.variant).toBe(0);
  });

  it('honors the supplied packId argument', () => {
    spawnMob(world, 'wolf', 0, 50, 0, 42);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.packId).toBe(42);
  });

  it('emits MobSpawned on the bus when one was registered via createSpawnSystem', () => {
    // Wire the bus by constructing the system; we discard the System object.
    createSpawnSystem(world, cm, bus);
    const events: { x: number; y: number; z: number }[] = [];
    bus.on<{ x: number; y: number; z: number }>('MobSpawned', (d) => {
      events.push(d);
    });
    spawnMob(world, 'pig', 7, 11, 9);
    expect(events.length).toBe(1);
    expect(events[0]).toEqual({ x: 7, y: 11, z: 9 });
  });

  it('homeX/homeZ in mobTag default to spawn coordinates', () => {
    spawnMob(world, 'sheep', 12, 11, -4);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.homeX).toBe(12);
    expect(mob.homeZ).toBe(-4);
  });

  it('aiState is initialized in idle with cleared targets', () => {
    spawnMob(world, 'creeper', 0, 50, 0);
    const [[entity]] = [...mobTags.entries()];
    const ai = aiStates.get(entity);
    expect(ai?.state).toBe('idle');
    expect(ai?.targetEntity).toBeNull();
    expect(ai?.lookTarget).toBeNull();
    expect(ai?.symbiosisTarget).toBeNull();
    expect(ai?.avoidSide).toBeNull();
  });
});
