/**
 * @file aiNeutralMobs.test.ts
 * @description Pins the in-game consequences of the NEUTRAL_MOBS classification: hurt neutral mobs retaliate and alert their kin, unprovoked ones do not hunt the player, and guardians hold their ground where skittish neutrals back off
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { aiStates, type AiStateName } from '../../gameplay/components/aiState';
import { mobTags, type MobTag } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { villagerTags } from '../../gameplay/components/villagerTag';
import { createAiSystem, alertPack } from '../../gameplay/systems/aiSystem';
import { setIsNight } from '../../gameplay/systems/spawnSystem';
import { groundedMap } from '../../gameplay/systems/collisionSystem';
import { updateSpatialIndex } from '../../gameplay/systems/entitySpatialIndex';
import { EcsWorld } from '../../core/ecs/world';
import { makeAiState } from './helpers/aiStateFactory';

function makeMobTag(overrides: Partial<MobTag> = {}): MobTag {
  return {
    mobType: 'iron_golem',
    attackCooldown: 0,
    detectionRange: 16,
    attackDamage: 7,
    moveSpeed: 1,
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

/** Spawns a player at the origin plus a mob `dist` blocks away along +X. */
function spawnPlayerAndMob(
  world: EcsWorld,
  dist: number,
  mob: Partial<MobTag> = {},
  state: AiStateName = 'idle',
): number {
  const player = world.spawn();
  transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
  playerTags.set(player, { creative: false });

  const e = world.spawn();
  transforms.set(e, { x: dist, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx: 0, dy: 0, dz: 0 });
  aiStates.set(e, makeAiState({ state, timer: 5 }));
  // Home on the spot so return_home never steals the transition.
  mobTags.set(e, makeMobTag({ homeX: dist, homeZ: 0, ...mob }));
  updateSpatialIndex();
  return e;
}

describe('aiSystem – the village iron golem is a first-class neutral mob', () => {
  let world: EcsWorld;
  let system: ReturnType<typeof createAiSystem>;

  beforeEach(() => {
    clearAll();
    setIsNight(false);
    world = new EcsWorld();
    system = createAiSystem();
  });

  it('turns on the player once hurt instead of running away', () => {
    // 1.5 blocks sits inside the <= 2.0 melee band a retaliating mob uses AND
    // inside the r * 0.25 flee band a calm neutral mob uses, so the two
    // outcomes are told apart at this exact distance.
    const golem = spawnPlayerAndMob(world, 1.5);

    alertPack(golem); // exactly what combatSystem.applyDamage does on a player hit
    system.update(0.5); // one evaluateNeeds window

    expect(mobTags.get(golem)?.retaliating).toBe(true);
    // 'attack' is the state processSingleMobAttack requires to damage the player.
    expect(aiStates.get(golem)?.state).toBe('attack');
  });

  it('alerts the other golems of its village when hurt', () => {
    const hit = spawnPlayerAndMob(world, 20);
    const ally = world.spawn();
    transforms.set(ally, { x: 23, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    mobTags.set(ally, makeMobTag({ homeX: 23 }));
    updateSpatialIndex();

    alertPack(hit);

    expect(mobTags.get(ally)?.retaliating).toBe(true);
  });

  it('stays neutral and does not hunt an unprovoked player', () => {
    // Guards the other side of the classification: were iron_golem to fall
    // through to the hostile default it would attack on sight at 1.5 blocks.
    const golem = spawnPlayerAndMob(world, 1.5);

    system.update(0.5);

    expect(mobTags.get(golem)?.retaliating).toBe(false);
    expect(['attack', 'chase']).not.toContain(aiStates.get(golem)?.state);
  });

  it('treats the wild golem the same way, both share one NEUTRAL_MOBS set', () => {
    const golem = spawnPlayerAndMob(world, 1.5, { mobType: 'golem', attackDamage: 8 });

    alertPack(golem);
    system.update(0.5);

    expect(mobTags.get(golem)?.retaliating).toBe(true);
    expect(aiStates.get(golem)?.state).toBe('attack');
  });
});

describe('aiSystem – guardian neutrals hold their ground, skittish neutrals back off', () => {
  let world: EcsWorld;
  let system: ReturnType<typeof createAiSystem>;

  beforeEach(() => {
    clearAll();
    setIsNight(false);
    world = new EcsWorld();
    system = createAiSystem();
  });

  // 1.5 blocks is well inside r * 0.25 (detectionRange 16 => 4 blocks), the band
  // that used to push *every* unprovoked neutral into 'flee' — doFlee then drives
  // the mob away from the player at moveSpeed * 1.1.
  const CLOSE = 1.5;

  it('does not make an unprovoked iron golem retreat from the player', () => {
    const golem = spawnPlayerAndMob(world, CLOSE);

    system.update(0.5);

    expect(aiStates.get(golem)?.state).not.toBe('flee');
  });

  it('does not make an unprovoked wild golem retreat from the player', () => {
    const golem = spawnPlayerAndMob(world, CLOSE, { mobType: 'golem' });

    system.update(0.5);

    expect(aiStates.get(golem)?.state).not.toBe('flee');
  });

  it('still makes a skittish neutral back off at the same distance', () => {
    // Same numbers as the golem cases: only the family differs, so this is the
    // control that proves the guardian exemption is not a blanket disabling of
    // the neutral flee rule.
    const wolf = spawnPlayerAndMob(world, CLOSE, { mobType: 'wolf' });

    system.update(0.5);

    expect(aiStates.get(wolf)?.state).toBe('flee');
  });

  it('sends a guardian left in flee back to its post once the threat is gone', () => {
    const golem = spawnPlayerAndMob(world, CLOSE, {}, 'flee');

    system.update(0.5);

    expect(aiStates.get(golem)?.state).toBe('idle');
  });

  it('keeps a hurt guardian able to retaliate at range', () => {
    // 10 blocks: outside the <= 2.0 melee band, inside detectionRange 16.
    const golem = spawnPlayerAndMob(world, 10);

    alertPack(golem);
    system.update(0.5);

    expect(aiStates.get(golem)?.state).toBe('retaliate');
  });

  it('keeps a hurt guardian able to attack in melee', () => {
    const golem = spawnPlayerAndMob(world, CLOSE);

    alertPack(golem);
    system.update(0.5);

    expect(aiStates.get(golem)?.state).toBe('attack');
  });
});
