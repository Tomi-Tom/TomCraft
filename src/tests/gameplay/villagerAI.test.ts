import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { aiStates, type AiState } from '../../gameplay/components/aiState';
import { mobTags } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { villagerTags, type VillagerTag } from '../../gameplay/components/villagerTag';
import { setGameTime } from '../../gameplay/systems/dayNightSystem';
import {
  getSchedulePhase,
  updateVillagerSchedule,
  doGoHomeVillager,
  doVillagerTrade,
  doVillagerBreed,
  updateChildGrowth,
  VILLAGER_CHILD_GROWTH_TICKS,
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

describe('VillagerAI – schedule transitions', () => {
  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    aiStates.clear();
    mobTags.clear();
    villagerTags.clear();
    playerTags.clear();
  });

  it('exposes a positive child growth ticks constant', () => {
    expect(VILLAGER_CHILD_GROWTH_TICKS).toBeGreaterThan(0);
  });

  it('getSchedulePhase boundaries are exclusive at the upper end', () => {
    // Exactly at 0.1 the first branch (< 0.1) fails, so it must be work_time
    expect(getSchedulePhase(0.1)).toBe('work_time');
    // Exactly at 0.5 we fall through to social
    expect(getSchedulePhase(0.5)).toBe('social');
    // Exactly at 0.6 we fall through to evening
    expect(getSchedulePhase(0.6)).toBe('evening');
    // Exactly at 0.7 we fall through to night
    expect(getSchedulePhase(0.7)).toBe('night');
  });

  it('morning phase forces villager into go_home unless fleeing', () => {
    setGameTime(0.05); // morning
    const ai = makeAiState({ state: 'wander' });
    const vt = makeVillagerTag({ profession: 'farmer' });
    updateVillagerSchedule(ai, vt);
    expect(ai.state).toBe('go_home');
  });

  it('flee state is preserved across all schedule phases', () => {
    const vt = makeVillagerTag({ profession: 'farmer' });
    for (const t of [0.05, 0.3, 0.55, 0.65, 0.8]) {
      setGameTime(t);
      const ai = makeAiState({ state: 'flee' });
      updateVillagerSchedule(ai, vt);
      expect(ai.state).toBe('flee');
    }
  });

  it('work_time routes profession villagers to work and unemployed to wander', () => {
    setGameTime(0.3); // work_time

    const employedAi = makeAiState({ state: 'idle' });
    updateVillagerSchedule(employedAi, makeVillagerTag({ profession: 'librarian' }));
    expect(employedAi.state).toBe('work');

    const unemployedAi = makeAiState({ state: 'idle' });
    updateVillagerSchedule(unemployedAi, makeVillagerTag({ profession: 'none' }));
    expect(unemployedAi.state).toBe('wander');
  });

  it('work_time leaves trade state untouched (talking to a player)', () => {
    setGameTime(0.3);
    const ai = makeAiState({ state: 'trade' });
    updateVillagerSchedule(ai, makeVillagerTag({ profession: 'cleric' }));
    expect(ai.state).toBe('trade');
  });

  it('night phase forces idle for non-fleeing villagers', () => {
    setGameTime(0.85);
    const ai = makeAiState({ state: 'wander' });
    updateVillagerSchedule(ai, makeVillagerTag({ profession: 'farmer' }));
    expect(ai.state).toBe('idle');
  });

  it('social phase pushes villager to wander', () => {
    setGameTime(0.55);
    const ai = makeAiState({ state: 'idle' });
    updateVillagerSchedule(ai, makeVillagerTag({ profession: 'butcher' }));
    expect(ai.state).toBe('wander');
  });
});

describe('VillagerAI – go_home', () => {
  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    aiStates.clear();
    mobTags.clear();
    villagerTags.clear();
  });

  it('walks toward home position when far away', () => {
    const e = 100;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    mobTags.set(e, { ...MOB_TAG });
    villagerTags.set(e, makeVillagerTag({ homeX: 20, homeZ: 0 }));

    doGoHomeVillager(e, 1 / 60);

    const vel = velocities.get(e);
    expect(vel?.dx).toBeGreaterThan(0);
    expect(vel?.dz).toBe(0);
  });

  it('stops moving once home is reached', () => {
    const e = 101;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 5, dy: 0, dz: 5 });
    mobTags.set(e, { ...MOB_TAG });
    villagerTags.set(e, makeVillagerTag({ homeX: 0, homeZ: 0 }));

    doGoHomeVillager(e, 1 / 60);

    const vel = velocities.get(e);
    expect(vel?.dx).toBe(0);
    expect(vel?.dz).toBe(0);
  });

  it('is a no-op for entities missing a velocity component', () => {
    const e = 102;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(e, makeVillagerTag({ homeX: 20, homeZ: 0 }));
    expect(() => doGoHomeVillager(e, 1 / 60)).not.toThrow();
  });
});

describe('VillagerAI – trade behavior', () => {
  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    aiStates.clear();
    mobTags.clear();
    villagerTags.clear();
    playerTags.clear();
  });

  it('zeroes velocity and faces nearest player', () => {
    const villager = 200;
    const player = 201;
    transforms.set(villager, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(villager, { dx: 4, dy: 0, dz: -4 });
    transforms.set(player, { x: 5, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    doVillagerTrade(villager, 1 / 60);

    const vel = velocities.get(villager);
    expect(vel?.dx).toBe(0);
    expect(vel?.dz).toBe(0);
    // Facing +X means ry = atan2(-(5-0), -(0-0)) = atan2(-5, 0) ≈ -π/2
    expect(transforms.get(villager)?.ry).toBeCloseTo(-Math.PI / 2, 5);
  });

  it('still zeroes velocity when no player exists', () => {
    const villager = 210;
    transforms.set(villager, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(villager, { dx: 1, dy: 0, dz: 1 });

    expect(() => doVillagerTrade(villager, 1 / 60)).not.toThrow();
    const vel = velocities.get(villager);
    expect(vel?.dx).toBe(0);
    expect(vel?.dz).toBe(0);
  });
});

describe('VillagerAI – breed behavior', () => {
  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    aiStates.clear();
    mobTags.clear();
    villagerTags.clear();
  });

  it('returns false until the breed timer expires', () => {
    const e = 300;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    const ai = makeAiState({ state: 'breed', timer: 1, targetEntity: null });

    const ready = doVillagerBreed(e, ai, 0.1);
    expect(ready).toBe(false);
    expect(ai.timer).toBeCloseTo(0.9, 5);
  });

  it('returns true once timer hits zero', () => {
    const e = 301;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    const ai = makeAiState({ state: 'breed', timer: 0.05, targetEntity: null });

    const ready = doVillagerBreed(e, ai, 1);
    expect(ready).toBe(true);
    expect(ai.timer).toBeLessThanOrEqual(0);
  });

  it('approaches partner when far away', () => {
    const a = 310;
    const partner = 311;
    transforms.set(a, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(a, { dx: 0, dy: 0, dz: 0 });
    mobTags.set(a, { ...MOB_TAG });
    transforms.set(partner, { x: 5, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });

    const ai = makeAiState({ state: 'breed', timer: 5, targetEntity: partner });
    doVillagerBreed(a, ai, 1 / 60);

    const vel = velocities.get(a);
    expect(vel?.dx).toBeGreaterThan(0);
    expect(vel?.dz).toBe(0);
  });
});

describe('VillagerAI – child growth', () => {
  beforeEach(() => {
    villagerTags.clear();
  });

  it('does nothing for an adult villager', () => {
    const e = 400;
    villagerTags.set(e, makeVillagerTag({ isChild: false, growthTimer: 50 }));
    updateChildGrowth(e, 10);
    expect(villagerTags.get(e)?.growthTimer).toBe(50);
    expect(villagerTags.get(e)?.isChild).toBe(false);
  });

  it('clamps growth timer to zero on maturity', () => {
    const e = 401;
    villagerTags.set(e, makeVillagerTag({ isChild: true, growthTimer: 5 }));
    updateChildGrowth(e, 100);
    const vt = villagerTags.get(e);
    expect(vt?.isChild).toBe(false);
    expect(vt?.growthTimer).toBe(0);
  });
});
