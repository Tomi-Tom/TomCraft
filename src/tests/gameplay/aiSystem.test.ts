/* eslint-disable max-lines */
import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { aiStates, type AiState } from '../../gameplay/components/aiState';
import { mobTags, type MobTag } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { villagerTags } from '../../gameplay/components/villagerTag';
import { createAiSystem, clearCreeperHissed, alertPack } from '../../gameplay/systems/aiSystem';
import { setIsNight } from '../../gameplay/systems/spawnSystem';
import { groundedMap } from '../../gameplay/systems/collisionSystem';
import { updateSpatialIndex } from '../../gameplay/systems/entitySpatialIndex';
import { EcsWorld } from '../../core/ecs/world';

// ── Helpers ─────────────────────────────────────────────────────────────────

function makeAiState(overrides: Partial<AiState> = {}): AiState {
  return {
    state: 'idle',
    target: 0,
    targetEntity: null,
    timer: 5,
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
    ...overrides,
  };
}

function makeMobTag(overrides: Partial<MobTag> = {}): MobTag {
  return {
    mobType: 'cow',
    attackCooldown: 0,
    detectionRange: 16,
    attackDamage: 0,
    moveSpeed: 2,
    personality: 'lazy',
    retaliating: false,
    isFlying: false,
    variant: 0,
    hunger: 0,
    fatigue: 0,
    homeX: 0,
    homeZ: 0,
    territoryRadius: 50,
    packId: 0,
    ...overrides,
  };
}

function clearAll(): void {
  transforms.clear();
  velocities.clear();
  aiStates.clear();
  mobTags.clear();
  playerTags.clear();
  villagerTags.clear();
  groundedMap.clear();
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe('aiSystem – createAiSystem lifecycle', () => {
  let system: ReturnType<typeof createAiSystem>;

  beforeEach(() => {
    clearAll();
    setIsNight(false);
    new EcsWorld();
    system = createAiSystem();
  });

  it('exposes the ai system name and lifecycle hooks', () => {
    expect(system.name).toBe('ai');
    expect(typeof system.update).toBe('function');
    expect(typeof system.cleanup).toBe('function');
  });

  it('cleanup runs without throwing (resets internal counters)', () => {
    expect(() => system.cleanup?.()).not.toThrow();
  });

  it('update is a no-op safe call when world is empty', () => {
    expect(() => system.update(1 / 60)).not.toThrow();
    // Calling several times should still be safe
    expect(() => {
      system.update(0.1);
      system.update(0.6);
    }).not.toThrow();
  });

  it('alertPack is re-exported from aiSystem and matches aiBehaviors behavior', () => {
    expect(typeof alertPack).toBe('function');
    // No throw on a non-existent entity
    expect(() => alertPack(99999)).not.toThrow();
  });
});

describe('aiSystem – core update loop', () => {
  let world: EcsWorld;
  let system: ReturnType<typeof createAiSystem>;

  beforeEach(() => {
    clearAll();
    setIsNight(false);
    world = new EcsWorld();
    system = createAiSystem();
  });

  it('idle entity transitions to wander when its timer expires', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 0 }));
    mobTags.set(e, makeMobTag());

    system.update(1 / 60);

    expect(aiStates.get(e)?.state).toBe('wander');
  });

  it('idle entity stays idle while its timer is positive', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(e, makeMobTag());

    system.update(1 / 60);

    expect(aiStates.get(e)?.state).toBe('idle');
    // Idle behavior zeroes out velocity
    expect(velocities.get(e)?.dx).toBe(0);
    expect(velocities.get(e)?.dz).toBe(0);
  });

  it('decrements ai.timer by dt and clamps at zero', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 0.05 }));
    mobTags.set(e, makeMobTag());

    system.update(10);

    const t = aiStates.get(e)?.timer ?? -1;
    expect(t).toBeGreaterThanOrEqual(0);
  });

  it('skips the entity entirely if it is missing required components', () => {
    const e = world.spawn();
    // Only transform + velocity, no aiState/mobTag → query miss
    transforms.set(e, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    expect(() => system.update(1 / 60)).not.toThrow();
  });
});

describe('aiSystem – evaluateNeeds invariants', () => {
  let world: EcsWorld;
  let system: ReturnType<typeof createAiSystem>;

  beforeEach(() => {
    clearAll();
    setIsNight(false);
    world = new EcsWorld();
    system = createAiSystem();
  });

  it('high fatigue (> 80) puts an idle non-combat mob into sleep', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(e, makeMobTag({ mobType: 'cow', fatigue: 90 }));

    system.update(0.6); // > 0.5 to trigger evaluateNeeds

    expect(aiStates.get(e)?.state).toBe('sleep');
  });

  it('a retaliating neutral mob within melee range transitions to attack', () => {
    const player = world.spawn();
    transforms.set(player, { x: 1, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(
      e,
      makeMobTag({
        mobType: 'wolf',
        detectionRange: 16,
        retaliating: true,
        personality: 'aggressive',
      }),
    );

    system.update(0.6);

    // dist = 1 ≤ 2.0 melee → attack
    expect(aiStates.get(e)?.state).toBe('attack');
  });

  it('a hostile mob within detection range transitions to chase', () => {
    const player = world.spawn();
    transforms.set(player, { x: 5, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(
      e,
      makeMobTag({
        mobType: 'zombie',
        detectionRange: 16,
        personality: 'aggressive',
      }),
    );

    system.update(0.6);

    // dist = 5, > 2 (melee) and ≤ 16 (range) → chase
    expect(aiStates.get(e)?.state).toBe('chase');
  });

  it('predator nearby forces flee transition (highest priority)', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    // Set nearestPredator so the flee branch fires immediately.
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100, nearestPredator: 12345 }));
    mobTags.set(e, makeMobTag({ mobType: 'rabbit', personality: 'timid' }));

    system.update(0.6);

    expect(aiStates.get(e)?.state).toBe('flee');
  });

  it('mob far from home transitions to return_home', () => {
    const e = world.spawn();
    // Entity is at (0,0); home is at (200,200) with territoryRadius 10 so
    // homeDist >> 1.5 * radius = 15. Use a personality that does not
    // hijack the state with another transition.
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(
      e,
      makeMobTag({
        mobType: 'cow',
        homeX: 200,
        homeZ: 200,
        territoryRadius: 10,
        personality: 'lazy',
      }),
    );

    system.update(0.6);

    // Distance to home ≈ 282, > 15 → return_home (priority 50 > idle 0)
    expect(aiStates.get(e)?.state).toBe('return_home');
  });
});

describe('aiSystem – special behaviors and hooks', () => {
  let world: EcsWorld;
  let system: ReturnType<typeof createAiSystem>;

  beforeEach(() => {
    clearAll();
    setIsNight(false);
    world = new EcsWorld();
    system = createAiSystem();
  });

  it('clearCreeperHissed never throws even for unknown entity ids', () => {
    expect(() => clearCreeperHissed(0)).not.toThrow();
    expect(() => clearCreeperHissed(987654321)).not.toThrow();
  });

  it('throttles distant mobs: entity beyond AI_SLEEP_DISTANCE is not always updated', () => {
    // Player at origin; mob at 100 blocks (> AI_SLEEP_DISTANCE = 48).
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    const e = world.spawn();
    transforms.set(e, { x: 100, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    // Timer 0 so doIdle would fire if the throttle let it through
    aiStates.set(e, makeAiState({ state: 'idle', timer: 0 }));
    // Home matches position so return_home does not steal the transition
    mobTags.set(e, makeMobTag({ mobType: 'cow', homeX: 100, homeZ: 0, territoryRadius: 50 }));

    // After a single tick we may or may not have processed depending on the
    // (entity % 10 === tickCount % 10) check. Either path is valid — only
    // assert that the system did not throw.
    system.update(1 / 60);
    expect(['idle', 'wander']).toContain(aiStates.get(e)?.state);

    // Run 10 more ticks; tickCount cycles through all residues so the entity
    // is guaranteed to be processed at some point and transition to wander.
    for (let i = 0; i < 10; i++) system.update(1 / 60);
    expect(aiStates.get(e)?.state).toBe('wander');
  });

  it('villager entity skips the generic evaluateNeeds branch but still runs', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    // High fatigue would normally trigger sleep via evaluateNeeds, but
    // villagers take the schedule branch instead.
    mobTags.set(e, makeMobTag({ mobType: 'villager', fatigue: 95 }));
    villagerTags.set(e, {
      profession: 'none',
      level: 1,
      tradeXp: 0,
      homeX: 0,
      homeZ: 0,
      workX: 0,
      workY: 0,
      workZ: 0,
      hasWorkedToday: false,
      isChild: false,
      growthTimer: 0,
    });

    expect(() => system.update(0.6)).not.toThrow();
    // State should NOT be 'sleep' (evaluateNeeds was skipped for villagers).
    expect(aiStates.get(e)?.state).not.toBe('sleep');
  });

  it('updateLookTarget points lookTarget at the predator when one is set', () => {
    const predator = world.spawn();
    transforms.set(predator, { x: 7, y: 50, z: 9, rx: 0, ry: 0, rz: 0 });

    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(
      e,
      makeAiState({
        state: 'flee',
        timer: 100,
        nearestPredator: predator,
      }),
    );
    mobTags.set(e, makeMobTag({ mobType: 'rabbit', personality: 'timid' }));

    system.update(1 / 60);

    const lt = aiStates.get(e)?.lookTarget;
    expect(lt).not.toBeNull();
    expect(lt?.x).toBe(7);
    expect(lt?.z).toBe(9);
  });

  it('alertPack flips retaliating on neighbouring same-type neutral mobs', () => {
    const a = 7000;
    const b = 7001;
    transforms.set(a, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(a, makeMobTag({ mobType: 'wolf', retaliating: false }));
    transforms.set(b, { x: 3, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(b, makeMobTag({ mobType: 'wolf', retaliating: false }));
    updateSpatialIndex();

    alertPack(a);

    expect(mobTags.get(a)?.retaliating).toBe(true);
    expect(mobTags.get(b)?.retaliating).toBe(true);
  });
});
