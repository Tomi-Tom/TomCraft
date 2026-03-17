import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { aiStates, type AiState } from '../../gameplay/components/aiState';
import { mobTags } from '../../gameplay/components/mobTag';
import { villagerTags, type VillagerTag } from '../../gameplay/components/villagerTag';
import {
  getSchedulePhase,
  doVillagerWork,
  updateChildGrowth,
} from '../../gameplay/systems/villagerAI';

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

function makeVillagerTag(overrides: Partial<VillagerTag> = {}): VillagerTag {
  return {
    profession: 'farmer',
    level: 1,
    tradeXp: 0,
    homeX: 0,
    homeZ: 0,
    workX: 10,
    workY: 50,
    workZ: 10,
    hasWorkedToday: false,
    isChild: false,
    growthTimer: 0,
    ...overrides,
  };
}

const MOB_TAG = {
  mobType: 'villager' as const,
  attackCooldown: 0,
  detectionRange: 8,
  attackDamage: 0,
  moveSpeed: 1.2,
  personality: 'social' as const,
  retaliating: false,
  isFlying: false,
  variant: 0,
  hunger: 0,
  fatigue: 0,
  homeX: 0,
  homeZ: 0,
  territoryRadius: 20,
  packId: 0,
};

describe('VillagerAI', () => {
  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    aiStates.clear();
    mobTags.clear();
    villagerTags.clear();
  });

  it('villager with work state stays near work position', () => {
    const e = 1;
    transforms.set(e, { x: 10, y: 50, z: 10, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    mobTags.set(e, { ...MOB_TAG });
    villagerTags.set(e, makeVillagerTag({ workX: 10, workZ: 10 }));
    aiStates.set(e, makeAiState({ state: 'work' }));

    doVillagerWork(e, 1 / 60);

    const vel = velocities.get(e);
    expect(vel?.dx).toBe(0);
    expect(vel?.dz).toBe(0);
    expect(villagerTags.get(e)?.hasWorkedToday).toBe(true);
  });

  it('schedule transitions based on game time', () => {
    expect(getSchedulePhase(0.05)).toBe('morning');
    expect(getSchedulePhase(0.3)).toBe('work_time');
    expect(getSchedulePhase(0.55)).toBe('social');
    expect(getSchedulePhase(0.65)).toBe('evening');
    expect(getSchedulePhase(0.8)).toBe('night');
    expect(getSchedulePhase(0.0)).toBe('morning');
    expect(getSchedulePhase(0.99)).toBe('night');
  });

  it('child villager growth timer decrements', () => {
    const e = 2;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    villagerTags.set(e, makeVillagerTag({ isChild: true, growthTimer: 100 }));

    updateChildGrowth(e, 10);
    expect(villagerTags.get(e)?.growthTimer).toBe(90);
    expect(villagerTags.get(e)?.isChild).toBe(true);

    updateChildGrowth(e, 90);
    expect(villagerTags.get(e)?.isChild).toBe(false);
  });

  it('villager walks toward work position when far away', () => {
    const e = 3;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    mobTags.set(e, { ...MOB_TAG });
    villagerTags.set(e, makeVillagerTag({ workX: 20, workZ: 20 }));
    aiStates.set(e, makeAiState({ state: 'work' }));

    doVillagerWork(e, 1 / 60);

    const vel = velocities.get(e);
    expect(vel?.dx).toBeGreaterThan(0);
    expect(vel?.dz).toBeGreaterThan(0);
  });
});
