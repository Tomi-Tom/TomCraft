/**
 * @file villagerInteraction.test.ts
 * @description Tests villager trade targeting by range, facing, profession and child filtering
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { villagerTags, type VillagerTag } from '../../gameplay/components/villagerTag';
import { EventBus } from '../../core/events/eventBus';
import { tryInteractVillager } from '../../gameplay/systems/villagerInteraction';

function makeVillagerTag(overrides: Partial<VillagerTag> = {}): VillagerTag {
  return {
    profession: 'farmer',
    level: 1,
    tradeXp: 0,
    homeX: 0,
    homeZ: 0,
    workX: 0,
    workY: 50,
    workZ: 0,
    hasWorkedToday: false,
    isChild: false,
    growthTimer: 0,
    ...overrides,
  };
}

interface TradeEvent {
  entity: number;
}

function captureTradeEvents(bus: EventBus): TradeEvent[] {
  const captured: TradeEvent[] = [];
  bus.on<TradeEvent>('OpenVillagerTrade', (d) => {
    captured.push(d);
  });
  return captured;
}

describe('VillagerInteraction', () => {
  let bus: EventBus;

  beforeEach(() => {
    transforms.clear();
    villagerTags.clear();
    bus = new EventBus();
  });

  it('returns false when no villagers exist', () => {
    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);
    expect(result).toBe(false);
    expect(events.length).toBe(0);
  });

  it('opens trade with a profession villager directly in front and in range', () => {
    const e = 1;
    // Player at (0,50,0) facing -Z (ry=0), villager 2 blocks ahead on -Z
    transforms.set(e, { x: 0, y: 50, z: -2, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(e, makeVillagerTag({ profession: 'farmer' }));

    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);

    expect(result).toBe(true);
    expect(events.length).toBe(1);
    expect(events[0].entity).toBe(e);
  });

  it('ignores villagers with profession "none"', () => {
    const e = 5;
    transforms.set(e, { x: 0, y: 50, z: -2, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(e, makeVillagerTag({ profession: 'none' }));

    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);

    expect(result).toBe(false);
    expect(events.length).toBe(0);
  });

  it('ignores child villagers even if profession is set', () => {
    const e = 7;
    transforms.set(e, { x: 0, y: 50, z: -2, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(e, makeVillagerTag({ profession: 'cleric', isChild: true }));

    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);

    expect(result).toBe(false);
    expect(events.length).toBe(0);
  });

  it('ignores villagers outside trade range (>3 blocks)', () => {
    const e = 9;
    // 10 blocks away, well outside VILLAGER_TRADE_RANGE = 3
    transforms.set(e, { x: 0, y: 50, z: -10, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(e, makeVillagerTag({ profession: 'librarian' }));

    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);

    expect(result).toBe(false);
    expect(events.length).toBe(0);
  });

  it('ignores villager when player is not looking at it', () => {
    const e = 11;
    // Villager directly in front on -Z but player is facing +Z (ry = π)
    transforms.set(e, { x: 0, y: 50, z: -2, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(e, makeVillagerTag({ profession: 'blacksmith' }));

    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: Math.PI }, bus);

    expect(result).toBe(false);
    expect(events.length).toBe(0);
  });

  it('selects nearest valid villager among multiple candidates in front', () => {
    const near = 21;
    const far = 22;
    // Both directly in front of player (player faces -Z)
    transforms.set(near, { x: 0, y: 50, z: -1.5, rx: 0, ry: 0, rz: 0 });
    transforms.set(far, { x: 0, y: 50, z: -2.8, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(near, makeVillagerTag({ profession: 'fisherman' }));
    villagerTags.set(far, makeVillagerTag({ profession: 'butcher' }));

    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);

    expect(result).toBe(true);
    expect(events.length).toBe(1);
    expect(events[0].entity).toBe(near);
  });

  it('skips a "none" villager but still picks a valid villager nearby', () => {
    const noProf = 31;
    const valid = 32;
    transforms.set(noProf, { x: 0, y: 50, z: -1.5, rx: 0, ry: 0, rz: 0 });
    transforms.set(valid, { x: 0, y: 50, z: -2.5, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(noProf, makeVillagerTag({ profession: 'none' }));
    villagerTags.set(valid, makeVillagerTag({ profession: 'cleric' }));

    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);

    expect(result).toBe(true);
    expect(events.length).toBe(1);
    expect(events[0].entity).toBe(valid);
  });

  it('does not emit when villager is too close (<0.5 blocks)', () => {
    const e = 41;
    // Place villager almost coincident with player position (dist < 0.5)
    transforms.set(e, { x: 0, y: 50, z: -0.1, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(e, makeVillagerTag({ profession: 'farmer' }));

    const events = captureTradeEvents(bus);
    const result = tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);

    expect(result).toBe(false);
    expect(events.length).toBe(0);
  });

  it('emits exactly one event per successful interaction call', () => {
    const e = 51;
    transforms.set(e, { x: 0, y: 50, z: -2, rx: 0, ry: 0, rz: 0 });
    villagerTags.set(e, makeVillagerTag({ profession: 'farmer' }));

    const events = captureTradeEvents(bus);
    tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);
    tryInteractVillager({ x: 0, y: 50, z: 0, rx: 0, ry: 0 }, bus);

    expect(events.length).toBe(2);
    expect(events[0].entity).toBe(e);
    expect(events[1].entity).toBe(e);
  });
});
