/**
 * @file ironGolemSystem.test.ts
 * @description Tests iron golem spawning per village: villager/bed thresholds and duplicate-golem guards
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { mobTags } from '../../gameplay/components/mobTag';
import { aiStates } from '../../gameplay/components/aiState';
import { healths } from '../../gameplay/components/health';
import { colliders } from '../../gameplay/components/collider';
import { villagerTags } from '../../gameplay/components/villagerTag';
import { accessoryTags } from '../../gameplay/components/accessoryTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { createIronGolemSystem } from '../../gameplay/systems/ironGolemSystem';
import { getVillages, type VillageData } from '../../gameplay/systems/villagerSystem';
import { queryEntities } from '../../core/ecs/query';
import { EcsWorld } from '../../core/ecs/world';

const GOLEM_CHECK_INTERVAL = 300;

function clearAllStores(): void {
  transforms.clear();
  velocities.clear();
  mobTags.clear();
  aiStates.clear();
  healths.clear();
  colliders.clear();
  villagerTags.clear();
  accessoryTags.clear();
  playerTags.clear();
}

function clearVillages(): void {
  // The exported list is a readonly view of the same module-level array.
  // Truncating in place lets us seed a known village state for each test.
  const list = getVillages() as VillageData[];
  list.length = 0;
}

function seedVillage(overrides: Partial<VillageData> = {}): VillageData {
  const village: VillageData = {
    centerX: 0,
    centerZ: 0,
    bedCount: 30,
    villagerCount: 15,
    villagerEntities: [],
    hasGolem: false,
    ...overrides,
  };
  (getVillages() as VillageData[]).push(village);
  return village;
}

function tickGolemSystem(system: { update: (dt: number) => void }, ticks: number): void {
  for (let i = 0; i < ticks; i++) system.update(1 / 60);
}

function countGolems(): number {
  const ents = queryEntities([transforms, mobTags]);
  let n = 0;
  for (const e of ents) {
    const m = mobTags.get(e);
    if (m && m.mobType === 'iron_golem') n++;
  }
  return n;
}

describe('ironGolemSystem', () => {
  let world: EcsWorld;
  let system: ReturnType<typeof createIronGolemSystem>;

  // The module's checkTick counter is shared across system instances and tests.
  // Each test simply runs 2 * INTERVAL ticks so it is guaranteed to encounter
  // at least one full spawn check, regardless of where the counter started.
  const RUN_TICKS = GOLEM_CHECK_INTERVAL * 2;

  beforeEach(() => {
    clearAllStores();
    clearVillages();
    world = new EcsWorld();
    system = createIronGolemSystem(world);
  });

  it('returns a system named "ironGolem"', () => {
    expect(system.name).toBe('ironGolem');
  });

  it('does not throw and spawns nothing when no villages exist', () => {
    expect(() => tickGolemSystem(system, RUN_TICKS)).not.toThrow();
    expect(countGolems()).toBe(0);
  });

  it('does not spawn when villager count is below the threshold', () => {
    seedVillage({ centerX: 50, centerZ: 50, villagerCount: 5, bedCount: 40 });
    tickGolemSystem(system, RUN_TICKS);
    expect(countGolems()).toBe(0);
    expect(getVillages()[0].hasGolem).toBe(false);
  });

  it('does not spawn when bed count is below the threshold', () => {
    seedVillage({ centerX: 100, centerZ: 100, villagerCount: 20, bedCount: 10 });
    tickGolemSystem(system, RUN_TICKS);
    expect(countGolems()).toBe(0);
    expect(getVillages()[0].hasGolem).toBe(false);
  });

  it('does not spawn when the village already has a golem flag', () => {
    seedVillage({
      centerX: -50,
      centerZ: -50,
      villagerCount: 20,
      bedCount: 40,
      hasGolem: true,
    });
    tickGolemSystem(system, RUN_TICKS);
    expect(countGolems()).toBe(0);
  });

  it('spawns an iron golem at the village centre when thresholds are met', () => {
    const v = seedVillage({ centerX: 25, centerZ: -10, villagerCount: 20, bedCount: 40 });
    tickGolemSystem(system, RUN_TICKS);
    expect(countGolems()).toBe(1);
    expect(v.hasGolem).toBe(true);

    const ents = queryEntities([transforms, mobTags]);
    const golem = ents.find((e) => mobTags.get(e)?.mobType === 'iron_golem');
    expect(golem).toBeDefined();
    if (golem !== undefined) {
      const tf = transforms.get(golem);
      expect(tf?.x).toBe(25);
      expect(tf?.z).toBe(-10);
    }
  });

  it('does not spawn a second golem after the village hasGolem flag is set', () => {
    seedVillage({ centerX: 0, centerZ: 0, villagerCount: 20, bedCount: 40 });
    tickGolemSystem(system, RUN_TICKS);
    expect(countGolems()).toBe(1);
    // Run more time — hasGolem flag should suppress further spawns
    tickGolemSystem(system, RUN_TICKS);
    expect(countGolems()).toBe(1);
  });

  it('skips a village if a golem entity already exists nearby', () => {
    // Pre-spawn a golem entity into the world close to the village centre
    const preExisting = world.spawn();
    transforms.set(preExisting, { x: 5, y: 50, z: 5, rx: 0, ry: 0, rz: 0 });
    mobTags.set(preExisting, {
      mobType: 'iron_golem',
      attackCooldown: 0,
      detectionRange: 16,
      attackDamage: 7,
      moveSpeed: 1,
      personality: 'aggressive',
      retaliating: false,
      isFlying: false,
      variant: 0,
      hunger: 0,
      fatigue: 0,
      homeX: 5,
      homeZ: 5,
      territoryRadius: 0,
      packId: 0,
    });

    const v = seedVillage({ centerX: 0, centerZ: 0, villagerCount: 20, bedCount: 40 });
    tickGolemSystem(system, RUN_TICKS);

    // Pre-existing golem still there, no new spawn (count stays at 1)
    expect(countGolems()).toBe(1);
    // hasGolem stays false because trySpawnGolems short-circuits via hasGolemNearby
    expect(v.hasGolem).toBe(false);
  });

  it('handles multiple villages independently', () => {
    seedVillage({ centerX: 0, centerZ: 0, villagerCount: 20, bedCount: 40 });
    seedVillage({ centerX: 200, centerZ: 200, villagerCount: 20, bedCount: 40 });
    seedVillage({ centerX: -200, centerZ: 200, villagerCount: 5, bedCount: 40 });
    tickGolemSystem(system, RUN_TICKS);
    // Two qualifying villages → two golems; the under-staffed third spawns nothing
    expect(countGolems()).toBe(2);
  });
});
