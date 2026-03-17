import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { aiStates } from '../../gameplay/components/aiState';
import { mobTags } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { createAiSystem } from '../../gameplay/systems/aiSystem';
import { EcsWorld } from '../../core/ecs/world';
import type { AiState } from '../../gameplay/components/aiState';
import type { MobTag } from '../../gameplay/components/mobTag';

// Helper: build a complete default AiState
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

// Helper: build a complete default MobTag
function makeMobTag(overrides: Partial<MobTag> = {}): MobTag {
  return {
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
    territoryRadius: 20,
    packId: 0,
    ...overrides,
  };
}

describe('AiSystem', () => {
  let world: EcsWorld;
  let system: ReturnType<typeof createAiSystem>;

  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    aiStates.clear();
    mobTags.clear();
    playerTags.clear();
    world = new EcsWorld();
    system = createAiSystem();
  });

  // -------------------------------------------------------------------------
  // Basic robustness
  // -------------------------------------------------------------------------

  it('does not crash with no entities', () => {
    expect(() => system.update(1 / 60)).not.toThrow();
  });

  it('does not crash when called multiple times with no entities', () => {
    expect(() => {
      system.update(1 / 60);
      system.update(1 / 60);
      system.update(1);
    }).not.toThrow();
  });

  // -------------------------------------------------------------------------
  // Component-gating: entities missing required components are skipped
  // -------------------------------------------------------------------------

  it('skips entity that has transform and velocity but no aiState', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    // No aiState or mobTag — system should not throw
    expect(() => system.update(1 / 60)).not.toThrow();
  });

  it('skips entity that has aiState but no mobTag', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState());
    // No mobTag — queryEntities requires all four stores so entity won't match
    expect(() => system.update(1 / 60)).not.toThrow();
    // State should remain unchanged because the entity was never processed
    expect(aiStates.get(e)?.state).toBe('idle');
  });

  it('skips entity that has mobTag but no aiState', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    mobTags.set(e, makeMobTag());
    // No aiState — system should not throw
    expect(() => system.update(1 / 60)).not.toThrow();
  });

  // -------------------------------------------------------------------------
  // Processing: entity with all required components is processed
  // -------------------------------------------------------------------------

  it('processes entity with all required components without throwing', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 5 }));
    mobTags.set(e, makeMobTag());

    expect(() => system.update(1 / 60)).not.toThrow();
  });

  it('decrements ai.timer each update', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 10 }));
    mobTags.set(e, makeMobTag());

    system.update(1); // dt = 1 second

    // Timer should have decreased by dt (1s), clamped to >= 0
    expect(aiStates.get(e)?.timer).toBeLessThan(10);
  });

  it('timer does not go below zero', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 0.01 }));
    mobTags.set(e, makeMobTag());

    system.update(5); // much larger than timer value

    expect(aiStates.get(e)?.timer).toBeGreaterThanOrEqual(0);
  });

  // -------------------------------------------------------------------------
  // State transitions: idle timer expires → transitions to wander
  // -------------------------------------------------------------------------

  it('idle entity transitions to wander once timer expires', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    aiStates.set(e, makeAiState({ state: 'idle', timer: 0 }));
    mobTags.set(e, makeMobTag({ mobType: 'cow', personality: 'lazy' }));

    // Run one tick; timer is already 0, so doIdle should switch to wander
    system.update(1 / 60);

    expect(aiStates.get(e)?.state).toBe('wander');
  });

  it('idle entity stays idle while timer > 0', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    // Large timer so it won't expire within one tick
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(e, makeMobTag({ mobType: 'cow', personality: 'lazy' }));

    system.update(1 / 60);

    expect(aiStates.get(e)?.state).toBe('idle');
  });

  // -------------------------------------------------------------------------
  // Multiple entities: each independently tracked
  // -------------------------------------------------------------------------

  it('two entities can hold different ai states simultaneously', () => {
    const e1 = world.spawn();
    transforms.set(e1, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e1, { dx: 0, dy: 0, dz: 0 });
    // Large timer so e1 remains idle throughout the single tick
    aiStates.set(e1, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(e1, makeMobTag({ mobType: 'cow', homeX: 0, homeZ: 0, territoryRadius: 20 }));

    const e2 = world.spawn();
    // Place e2 exactly at its home position so return_home does not trigger
    transforms.set(e2, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e2, { dx: 0, dy: 0, dz: 0 });
    // Timer = 0 so doIdle fires immediately and sets state to wander
    aiStates.set(e2, makeAiState({ state: 'idle', timer: 0 }));
    mobTags.set(e2, makeMobTag({ mobType: 'pig', homeX: 0, homeZ: 0, territoryRadius: 20 }));

    // Use a very small dt so the 0.5 s needs accumulator does NOT fire,
    // avoiding side-effects from evaluateNeeds (hunger, fatigue, etc.)
    system.update(1 / 60);

    // e1 timer was large — still idle
    expect(aiStates.get(e1)?.state).toBe('idle');
    // e2 timer was 0 — doIdle transitioned it to wander
    expect(aiStates.get(e2)?.state).toBe('wander');
  });

  it('velocity is zeroed for an idle entity', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 5, dy: 0, dz: 5 });
    // Large timer so stays idle
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(e, makeMobTag({ mobType: 'cow' }));

    system.update(1 / 60);

    // doIdle sets dx and dz to 0
    expect(velocities.get(e)?.dx).toBe(0);
    expect(velocities.get(e)?.dz).toBe(0);
  });

  // -------------------------------------------------------------------------
  // Needs evaluation: high fatigue pushes mob toward sleep
  // -------------------------------------------------------------------------

  it('mob with high fatigue transitions to sleep after needs evaluation', () => {
    const e = world.spawn();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    // Timer 0 so evaluateNeeds runs, large timer would block wander transition
    aiStates.set(e, makeAiState({ state: 'idle', timer: 100 }));
    mobTags.set(e, makeMobTag({ mobType: 'cow', fatigue: 85 }));

    // Advance enough for the 0.5 s needs accumulator to fire
    system.update(0.6);

    // sleep has priority 70 > idle (0), so tryTransition should succeed
    expect(aiStates.get(e)?.state).toBe('sleep');
  });

  // -------------------------------------------------------------------------
  // Needs evaluation: retaliating flag triggers retaliate/attack
  // -------------------------------------------------------------------------

  it('retaliating mob within detection range transitions to retaliate', () => {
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
        mobType: 'wolf',
        detectionRange: 16,
        retaliating: true,
      }),
    );

    // Advance past 0.5 s to trigger evaluateNeeds
    system.update(0.6);

    // Player is at dist 5, within detectionRange 16, so retaliate or attack
    expect(['retaliate', 'attack']).toContain(aiStates.get(e)?.state);
  });
});
