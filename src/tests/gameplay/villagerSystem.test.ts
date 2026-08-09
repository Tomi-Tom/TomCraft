/**
 * Phase 7.A — coverage for src/gameplay/systems/villagerSystem.ts.
 *
 * The villager system has three responsibilities each tick:
 *   1. Drain pendingVillagerQueue (populated by world generation) and
 *      spawn one villager per queued position, deduping by integer
 *      world-position key and refusing positions already occupied by
 *      villagers within 8 blocks.
 *   2. Every DETECT_INTERVAL = 200 ticks, cluster all live villagers by
 *      VILLAGE_RADIUS = 48 to rebuild the village list.
 *   3. After clustering, run tryBreed: for each village whose bedCount
 *      exceeds villagerCount and which has >= 2 adults, push the first
 *      two adults into the 'breed' state and spawn a child villager.
 *
 * Pinned invariants:
 *   - VILLAGE_RADIUS is a positive constant
 *   - getVillages() starts empty and is read-only-ish (returns the live
 *     module array so we just check structural shape)
 *   - queueVillagerSpawn + a single update() spawns exactly one villager
 *   - duplicate queued positions (same integer floor) spawn only one
 *   - queued position next to an existing villager (<8 blocks) is skipped
 *   - spawnVillagerAt(adult) assigns one of the 6 PROFESSIONS, never 'none'
 *   - spawnVillagerAt(child) assigns profession 'none' and a positive
 *     growthTimer = VILLAGER_CHILD_GROWTH_TICKS
 *   - after 200 update ticks with two villagers nearby, getVillages()
 *     reports a single village containing both entities
 *   - breeding is gated: with < 2 adults nothing transitions to 'breed'
 *   - breeding fires when conditions are met: two adults switch to
 *     'breed' state with mutual targetEntity refs and a child appears
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { EcsWorld } from '../../core/ecs/world';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { healths } from '../../gameplay/components/health';
import { aiStates } from '../../gameplay/components/aiState';
import { mobTags } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { accessoryTags } from '../../gameplay/components/accessoryTag';
import { villagerTags } from '../../gameplay/components/villagerTag';
import { VILLAGER_CHILD_GROWTH_TICKS } from '../../gameplay/systems/villagerAI';
import {
  createVillagerSystem,
  spawnVillagerAt,
  queueVillagerSpawn,
  getVillages,
  VILLAGE_RADIUS,
} from '../../gameplay/systems/villagerSystem';

const VALID_PROFESSIONS = new Set([
  'farmer',
  'blacksmith',
  'butcher',
  'librarian',
  'fisherman',
  'cleric',
]);

let bus: EventBus;
let cm: ChunkManager;
let world: EcsWorld;

function clearAllStores(): void {
  transforms.clear();
  velocities.clear();
  colliders.clear();
  healths.clear();
  aiStates.clear();
  mobTags.clear();
  playerTags.clear();
  accessoryTags.clear();
  villagerTags.clear();
}

function buildFloorChunk(): void {
  const chunk = new Chunk(0, 0);
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      chunk.setBlock(x, 10, z, BlockType.STONE);
    }
  }
  cm.set(0, 0, chunk);
}

function drainPendingQueue(): void {
  // Force the system to drain its pending queue by running a single tick.
  const sys = createVillagerSystem(world);
  sys.update(0.016);
}

function runDetectionTick(): void {
  // detectTick is incremented once per update(), and resets at >= 200.
  const sys = createVillagerSystem(world);
  for (let i = 0; i < 200; i++) sys.update(0.016);
}

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  world = new EcsWorld();
  clearAllStores();
  buildFloorChunk();
  // Drain any stale pending positions from prior tests by ticking once
  // with no fresh queue entries — pop() is destructive.
  drainPendingQueue();
  // Wipe any villagers that previous test residue may have left behind.
  clearAllStores();
});

describe('villagerSystem - constants and initial state', () => {
  it('exposes a positive VILLAGE_RADIUS', () => {
    expect(VILLAGE_RADIUS).toBeGreaterThan(0);
  });

  it('getVillages() returns an array (possibly empty after a fresh init)', () => {
    // Trigger a detection pass with zero villagers — the village list should
    // become empty.
    runDetectionTick();
    const villages = getVillages();
    expect(Array.isArray(villages)).toBe(true);
    expect(villages.length).toBe(0);
  });
});

describe('villagerSystem - queueVillagerSpawn', () => {
  it('spawns one villager per queued position on the next update', () => {
    queueVillagerSpawn(2, 11, 2);
    const sys = createVillagerSystem(world);
    sys.update(0.016);

    const villagers = [...villagerTags.entries()];
    expect(villagers.length).toBe(1);
    const tf = transforms.get(villagers[0][0]);
    expect(tf?.x).toBe(2);
    expect(tf?.z).toBe(2);
  });

  it('deduplicates a position that has already been spawned', () => {
    // Queue once and consume.
    queueVillagerSpawn(5, 11, 5);
    const sys = createVillagerSystem(world);
    sys.update(0.016);
    expect(villagerTags.size).toBe(1);

    // Remove the existing villager so the "nearby" guard doesn't dominate
    // — we want to assert the position-key dedupe specifically.
    clearAllStores();

    // Queue the SAME (floored) position again — dedupe by spawnedPositions
    // means no spawn happens.
    queueVillagerSpawn(5, 11, 5);
    sys.update(0.016);
    expect(villagerTags.size).toBe(0);
  });

  it('skips a queued spawn when a villager already exists within 8 blocks', () => {
    // Plant an existing villager at (10,11,10).
    spawnVillagerAt(world, 10, 11, 10);
    expect(villagerTags.size).toBe(1);

    // Queue a new spawn at (12,11,12) — distance ≈ 2.83 < 8, so skipped.
    queueVillagerSpawn(12, 11, 12);
    const sys = createVillagerSystem(world);
    sys.update(0.016);
    expect(villagerTags.size).toBe(1);
  });
});

describe('villagerSystem - profession assignment', () => {
  it('adult villager gets one of the six valid professions', () => {
    spawnVillagerAt(world, 0, 11, 0, false);
    const [[, vt]] = [...villagerTags.entries()];
    expect(VALID_PROFESSIONS.has(vt.profession)).toBe(true);
    expect(vt.profession).not.toBe('none');
    expect(vt.isChild).toBe(false);
    expect(vt.growthTimer).toBe(0);
  });

  it('child villager has profession "none" and a positive growth timer', () => {
    spawnVillagerAt(world, 0, 11, 0, true);
    const [[, vt]] = [...villagerTags.entries()];
    expect(vt.profession).toBe('none');
    expect(vt.isChild).toBe(true);
    expect(vt.growthTimer).toBe(VILLAGER_CHILD_GROWTH_TICKS);
  });

  it('homeX/homeZ default to spawn coords; workX/workZ are within 5 blocks of home', () => {
    spawnVillagerAt(world, 100, 11, -50, false);
    const [[, vt]] = [...villagerTags.entries()];
    expect(vt.homeX).toBe(100);
    expect(vt.homeZ).toBe(-50);
    expect(vt.workY).toBe(11);
    expect(Math.abs(vt.workX - 100)).toBeLessThanOrEqual(5);
    expect(Math.abs(vt.workZ - -50)).toBeLessThanOrEqual(5);
  });
});

describe('villagerSystem - village detection', () => {
  it('clusters two nearby villagers into a single village', () => {
    spawnVillagerAt(world, 0, 11, 0, false);
    spawnVillagerAt(world, 10, 11, 10, false); // distance ≈ 14.14, < 48
    runDetectionTick();

    const villages = getVillages();
    expect(villages.length).toBe(1);
    expect(villages[0].villagerCount).toBe(2);
    expect(villages[0].villagerEntities.length).toBe(2);
    expect(villages[0].bedCount).toBe(4); // villagerCount * 2
    expect(villages[0].hasGolem).toBe(false);
  });

  it('does not cluster two villagers separated by more than VILLAGE_RADIUS', () => {
    spawnVillagerAt(world, 0, 11, 0, false);
    spawnVillagerAt(world, VILLAGE_RADIUS + 20, 11, 0, false);
    runDetectionTick();

    const villages = getVillages();
    expect(villages.length).toBe(2);
    for (const v of villages) {
      expect(v.villagerCount).toBe(1);
    }
  });
});

describe('villagerSystem - breeding', () => {
  it('does not breed when only one adult is present', () => {
    spawnVillagerAt(world, 0, 11, 0, false);
    runDetectionTick();

    const [[entity]] = [...villagerTags.entries()];
    const ai = aiStates.get(entity);
    expect(ai?.state).not.toBe('breed');
    // Still only one villager — no child spawned.
    expect(villagerTags.size).toBe(1);
  });

  it('flips two adults into breed state and spawns a child when conditions hold', () => {
    spawnVillagerAt(world, 0, 11, 0, false);
    spawnVillagerAt(world, 5, 11, 5, false);
    expect(villagerTags.size).toBe(2);

    runDetectionTick();

    // After breeding, a new child villager exists.
    const all = [...villagerTags.entries()];
    const children = all.filter(([, vt]) => vt.isChild);
    expect(children.length).toBeGreaterThanOrEqual(1);

    // The two original adults should now be in breed state with mutual
    // targetEntity refs.
    const adults = all.filter(([, vt]) => !vt.isChild);
    const breedingAdults = adults.filter(([e]) => aiStates.get(e)?.state === 'breed');
    expect(breedingAdults.length).toBe(2);

    const [[a1], [a2]] = breedingAdults;
    expect(aiStates.get(a1)?.targetEntity).toBe(a2);
    expect(aiStates.get(a2)?.targetEntity).toBe(a1);
  });

  it('does not breed when the cluster has only child villagers (no adults)', () => {
    spawnVillagerAt(world, 0, 11, 0, true);
    spawnVillagerAt(world, 5, 11, 5, true);
    expect(villagerTags.size).toBe(2);

    runDetectionTick();

    // Still only the original two children — none transitioned to breed
    // and no new child appeared.
    expect(villagerTags.size).toBe(2);
    for (const [e] of villagerTags.entries()) {
      expect(aiStates.get(e)?.state).not.toBe('breed');
    }
  });
});
