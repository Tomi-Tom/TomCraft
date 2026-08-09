/**
 * Phase 7.A — coverage for src/gameplay/systems/spawnerSystem.ts.
 *
 * The spawner system iterates a module-level Set of registered SPAWNER
 * positions, looks up their TileEntity (a SpawnerData with cooldown +
 * mobType), counts down on each tick, and on cooldown <= 0 picks a
 * spawn point inside SPAWN_RADIUS=4 of the spawner and calls spawnMob.
 *
 * Pinned invariants:
 *   - distance gating: spawners outside SPAWNER_RANGE of the player
 *     are skipped entirely (cooldown does NOT decrement)
 *   - no-player short-circuit: with no player entity, nothing happens
 *   - cooldown gating: while cooldown > 0, no mob spawns; the cooldown
 *     is decremented by dt
 *   - on fire, exactly one mob spawns and cooldown is reset to a value
 *     in [MIN_COOLDOWN, MAX_COOLDOWN] = [20, 40]
 *   - the spawned mob carries the spawner's mobType
 *   - missing tile / wrong tile.kind is silently skipped (no throw)
 *   - unregisterSpawner removes the spawner from the iteration set
 *
 * The spawn finder requires a real ChunkManager + chunk with a solid
 * platform under the spawnable area, so we build a 16x16 stone floor
 * at y=10 — findSpawnY returns 11, which is comfortably inside the
 * spawner's [2..62] gating window.
 *
 * Math.random is stubbed to (0) for determinism: cooldown reset =
 * MIN_COOLDOWN exactly, spawn offsets = -SPAWN_RADIUS, and the mob's
 * randomized fields collapse to predictable values.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { EcsWorld } from '../../core/ecs/world';
import { transforms } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { mobTags } from '../../gameplay/components/mobTag';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { healths } from '../../gameplay/components/health';
import { aiStates } from '../../gameplay/components/aiState';
import { accessoryTags } from '../../gameplay/components/accessoryTag';
import {
  setTile,
  getTile,
  createSpawner,
  clearAllTiles,
  type SpawnerData,
} from '../../world/block/tileEntity';
import {
  registerSpawner,
  unregisterSpawner,
  createSpawnerSystem,
} from '../../gameplay/systems/spawnerSystem';
import { SPAWNER_RANGE } from '../../gameplay/data/gameplayConstants';

let cm: ChunkManager;
let bus: EventBus;
let world: EcsWorld;
let randomSpy: ReturnType<typeof vi.spyOn> | null = null;
// Track spawners we register so we can clean the module-level Set
// between tests (no public clear() exposed).
const registered: Array<[number, number, number]> = [];

function clearAllComponentStores(): void {
  transforms.clear();
  playerTags.clear();
  mobTags.clear();
  velocities.clear();
  colliders.clear();
  healths.clear();
  aiStates.clear();
  accessoryTags.clear();
}

function buildFloorChunk(): void {
  const chunk = new Chunk(0, 0);
  // Solid stone slab across the full 16x16 footprint at y=10. Air
  // above guarantees findSpawnY -> 11 anywhere in the chunk.
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      chunk.setBlock(x, 10, z, BlockType.STONE);
    }
  }
  cm.set(0, 0, chunk);
}

function spawnPlayerAt(x: number, y: number, z: number): void {
  const player = world.spawn();
  transforms.set(player, { x, y, z, rx: 0, ry: 0, rz: 0 });
  playerTags.set(player, { creative: false });
}

function placeSpawner(x: number, y: number, z: number, mobType: string, cooldown: number): void {
  const tile = createSpawner(mobType);
  tile.cooldown = cooldown;
  setTile(x, y, z, tile);
  registerSpawner(x, y, z);
  registered.push([x, y, z]);
}

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  world = new EcsWorld();
  clearAllTiles();
  clearAllComponentStores();
  buildFloorChunk();
  // Pin random to 0 → cooldown reset = MIN_COOLDOWN, spawn offsets
  // collapse to deterministic floor positions.
  randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  for (const [x, y, z] of registered) unregisterSpawner(x, y, z);
  registered.length = 0;
  if (randomSpy) {
    randomSpy.mockRestore();
    randomSpy = null;
  }
});

describe('spawnerSystem - no-op short-circuits', () => {
  it('does nothing when there is no player entity', () => {
    placeSpawner(8, 11, 8, 'zombie', 0); // cooldown ready
    const sys = createSpawnerSystem(world, cm);
    sys.update(1.0);
    expect(mobTags.size).toBe(0);
    // Cooldown stays at 0 since the system bailed before touching it.
    const tile = setTileSnapshot(8, 11, 8);
    expect(tile?.cooldown).toBe(0);
  });

  it('skips spawners further than SPAWNER_RANGE from the player', () => {
    // Spawner at (8,11,8). Place player FAR away (well past SPAWNER_RANGE).
    spawnPlayerAt(8 + SPAWNER_RANGE + 5, 11, 8);
    placeSpawner(8, 11, 8, 'zombie', 0);
    const sys = createSpawnerSystem(world, cm);
    sys.update(5.0);
    expect(mobTags.size).toBe(0);
    // And cooldown was NOT decremented — the distance check happens
    // before the cooldown subtraction.
    const tile = setTileSnapshot(8, 11, 8);
    expect(tile?.cooldown).toBe(0);
  });

  it('silently skips when the registered position has no tile entity', () => {
    spawnPlayerAt(8, 11, 8);
    // Register without placing a tile.
    registerSpawner(8, 11, 8);
    registered.push([8, 11, 8]);
    const sys = createSpawnerSystem(world, cm);
    expect(() => sys.update(1.0)).not.toThrow();
    expect(mobTags.size).toBe(0);
  });
});

describe('spawnerSystem - cooldown gating', () => {
  it('decrements cooldown by dt without spawning while cooldown > 0', () => {
    spawnPlayerAt(8, 11, 8);
    placeSpawner(8, 11, 8, 'zombie', 5.0);
    const sys = createSpawnerSystem(world, cm);
    sys.update(2.0);
    expect(mobTags.size).toBe(0);
    const tile = setTileSnapshot(8, 11, 8);
    expect(tile?.cooldown).toBeCloseTo(3.0, 5);
  });
});

describe('spawnerSystem - firing behaviour', () => {
  it('spawns exactly one mob of the spawner mobType when cooldown elapses', () => {
    spawnPlayerAt(8, 11, 8);
    placeSpawner(8, 11, 8, 'zombie', 0);
    const sys = createSpawnerSystem(world, cm);
    sys.update(1.0);

    expect(mobTags.size).toBe(1);
    const [[, mob]] = [...mobTags.entries()];
    expect(mob.mobType).toBe('zombie');
  });

  it('resets cooldown to MIN_COOLDOWN (20) when Math.random() == 0', () => {
    // MIN_COOLDOWN + random()*(MAX_COOLDOWN-MIN_COOLDOWN). With
    // random()=0 the result is exactly MIN_COOLDOWN=20. The system
    // also subtracts dt FIRST (5), then on fire writes the new cooldown
    // — the final stored value is 20, not 15.
    spawnPlayerAt(8, 11, 8);
    placeSpawner(8, 11, 8, 'pig', 5.0);
    const sys = createSpawnerSystem(world, cm);
    // Big dt drives cooldown <= 0 immediately.
    sys.update(10.0);

    expect(mobTags.size).toBe(1);
    const tile = setTileSnapshot(8, 11, 8);
    expect(tile?.cooldown).toBe(20);
  });

  it('places the spawned mob inside [-SPAWN_RADIUS..SPAWN_RADIUS] of the spawner XZ', () => {
    spawnPlayerAt(8, 11, 8);
    placeSpawner(8, 11, 8, 'cow', 0);
    const sys = createSpawnerSystem(world, cm);
    sys.update(1.0);

    expect(mobTags.size).toBe(1);
    const [[entity]] = [...mobTags.entries()];
    const tf = transforms.get(entity);
    expect(tf).toBeDefined();
    if (!tf) return;
    // SPAWN_RADIUS = 4 in the spawner module.
    expect(Math.abs(tf.x - 8)).toBeLessThanOrEqual(5);
    expect(Math.abs(tf.z - 8)).toBeLessThanOrEqual(5);
    // findSpawnY on a flat floor at y=10 returns 11; mob y = 11 + 0.1.
    expect(tf.y).toBeCloseTo(11.1, 5);
  });
});

describe('spawnerSystem - registry hygiene', () => {
  it('unregisterSpawner stops the spawner from firing', () => {
    spawnPlayerAt(8, 11, 8);
    placeSpawner(8, 11, 8, 'zombie', 0);
    unregisterSpawner(8, 11, 8);
    // Pop from cleanup list — already unregistered.
    registered.pop();

    const sys = createSpawnerSystem(world, cm);
    sys.update(1.0);
    expect(mobTags.size).toBe(0);
  });

  it('skips a registered position whose tile.kind is not "spawner"', () => {
    spawnPlayerAt(8, 11, 8);
    // Register a position, but plant a non-spawner tile (a chest).
    registerSpawner(8, 11, 8);
    registered.push([8, 11, 8]);
    setTile(8, 11, 8, { kind: 'sign', lines: ['', '', '', ''] });

    const sys = createSpawnerSystem(world, cm);
    expect(() => sys.update(1.0)).not.toThrow();
    expect(mobTags.size).toBe(0);
  });
});

// ─── helpers ────────────────────────────────────────────────────────────────

function setTileSnapshot(x: number, y: number, z: number): SpawnerData | undefined {
  // Read the live tile back; narrow to SpawnerData when present so
  // tests can probe `cooldown` without a `!` assertion.
  const t = getTile(x, y, z);
  if (!t) return undefined;
  return t.kind === 'spawner' ? t : undefined;
}
