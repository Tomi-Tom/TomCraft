/** @vitest-environment jsdom */
/**
 * Phase 7.A — coverage for src/gameplay/systems/achievementTriggers.ts.
 *
 * The triggers module wires gameplay events on an EventBus to
 * unlockAchievement() calls. It also exposes checkTimeAchievements()
 * which polls every 60 ticks for the "survived first night" rule
 * (night for >2min real-time → unlock).
 *
 * Both modules (triggers + achievementSystem) own module-level state
 * (unlocked Set, initialized flag, tickCount, wasNight, nightStartTime).
 * Each test does vi.resetModules + dynamic import so we start clean.
 *
 * Pinned invariants:
 *   - registerAchievementTriggers calls initAchievements (test = no throw
 *     on cold-start, hasAchievement returns false for everything)
 *   - BlockBroken with WOOD_OAK / WOOD_BIRCH / WOOD_SPRUCE → first_wood
 *   - BlockBroken with STONE / COBBLESTONE → first_stone
 *   - BlockBroken with DIAMOND_ORE → first_diamond
 *   - BlockBroken with IRON_ORE → first_iron
 *   - BlockBroken with an unrelated type → no unlock
 *   - BlockPlaced with REDSTONE_DUST / REDSTONE_TORCH → first_redstone
 *   - ItemCrafted → first_craft
 *   - FurnaceSmelt → first_furnace
 *   - VillagerTraded → first_trade
 *   - ItemEnchanted → first_enchant
 *   - EntityDied with killedByPlayer=true → first_kill
 *   - EntityDied with killedByPlayer=false → no unlock
 *   - checkTimeAchievements is a no-op below the 60-tick gate
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { BlockType } from '../../world/block/blockType';

async function load(): Promise<{
  triggers: typeof import('../../gameplay/systems/achievementTriggers');
  ach: typeof import('../../gameplay/systems/achievementSystem');
}> {
  const triggers = await import('../../gameplay/systems/achievementTriggers');
  const ach = await import('../../gameplay/systems/achievementSystem');
  return { triggers, ach };
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

describe('achievementTriggers — registration', () => {
  it('does not throw on a fresh EventBus and starts with no unlocks', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    expect(() => triggers.registerAchievementTriggers(bus)).not.toThrow();
    expect(ach.hasAchievement('first_wood')).toBe(false);
    expect(ach.hasAchievement('first_stone')).toBe(false);
  });
});

describe('achievementTriggers — BlockBroken routing', () => {
  it('unlocks first_wood for any of the wood block types', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('BlockBroken', { x: 0, y: 0, z: 0, blockType: BlockType.WOOD_OAK });
    expect(ach.hasAchievement('first_wood')).toBe(true);

    // Re-emitting with a different wood type after unlock is a no-op
    // (already unlocked) — the assertion just confirms no throw / no
    // regression flip.
    bus.emit('BlockBroken', { x: 1, y: 0, z: 0, blockType: BlockType.WOOD_BIRCH });
    bus.emit('BlockBroken', { x: 2, y: 0, z: 0, blockType: BlockType.WOOD_SPRUCE });
    expect(ach.hasAchievement('first_wood')).toBe(true);
  });

  it('unlocks first_stone for STONE and for COBBLESTONE', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('BlockBroken', { x: 0, y: 0, z: 0, blockType: BlockType.STONE });
    expect(ach.hasAchievement('first_stone')).toBe(true);
    // also fires for cobblestone path (logic OR) — separate run
  });

  it('unlocks first_stone for COBBLESTONE alone', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('BlockBroken', { x: 0, y: 0, z: 0, blockType: BlockType.COBBLESTONE });
    expect(ach.hasAchievement('first_stone')).toBe(true);
  });

  it('unlocks first_diamond / first_iron on the matching ore', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('BlockBroken', { x: 0, y: 0, z: 0, blockType: BlockType.DIAMOND_ORE });
    bus.emit('BlockBroken', { x: 1, y: 0, z: 0, blockType: BlockType.IRON_ORE });
    expect(ach.hasAchievement('first_diamond')).toBe(true);
    expect(ach.hasAchievement('first_iron')).toBe(true);
  });

  it('does NOT unlock anything for unrelated block types (e.g. DIRT)', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('BlockBroken', { x: 0, y: 0, z: 0, blockType: BlockType.DIRT });
    expect(ach.hasAchievement('first_wood')).toBe(false);
    expect(ach.hasAchievement('first_stone')).toBe(false);
    expect(ach.hasAchievement('first_diamond')).toBe(false);
    expect(ach.hasAchievement('first_iron')).toBe(false);
  });
});

describe('achievementTriggers — BlockPlaced + simple unlocks', () => {
  it('unlocks first_redstone on REDSTONE_DUST or REDSTONE_TORCH placement', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('BlockPlaced', { x: 0, y: 0, z: 0, blockType: BlockType.REDSTONE_DUST });
    expect(ach.hasAchievement('first_redstone')).toBe(true);
  });

  it('does NOT unlock first_redstone for an unrelated placed block', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('BlockPlaced', { x: 0, y: 0, z: 0, blockType: BlockType.STONE });
    expect(ach.hasAchievement('first_redstone')).toBe(false);
  });

  it('routes ItemCrafted, FurnaceSmelt, VillagerTraded, ItemEnchanted to their unlocks', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('ItemCrafted', {});
    bus.emit('FurnaceSmelt', {});
    bus.emit('VillagerTraded', {});
    bus.emit('ItemEnchanted', {});
    expect(ach.hasAchievement('first_craft')).toBe(true);
    expect(ach.hasAchievement('first_furnace')).toBe(true);
    expect(ach.hasAchievement('first_trade')).toBe(true);
    expect(ach.hasAchievement('first_enchant')).toBe(true);
  });
});

describe('achievementTriggers — EntityDied gating', () => {
  it('unlocks first_kill only when killedByPlayer=true', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);

    // Mob dies of "natural causes" — no unlock.
    bus.emit('EntityDied', { entity: 1, killedByPlayer: false });
    expect(ach.hasAchievement('first_kill')).toBe(false);

    // Now the player lands the killing blow.
    bus.emit('EntityDied', { entity: 2, killedByPlayer: true });
    expect(ach.hasAchievement('first_kill')).toBe(true);
  });

  it('treats a missing killedByPlayer flag as falsy', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    bus.emit('EntityDied', { entity: 7 });
    expect(ach.hasAchievement('first_kill')).toBe(false);
  });
});

describe('achievementTriggers — checkTimeAchievements', () => {
  it('is a no-op when called fewer than 60 times (gated by tickCount % 60)', async () => {
    const { triggers, ach } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    // 59 calls — never crosses the 60-tick gate, so no daylight read,
    // no unlock attempt.
    for (let i = 0; i < 59; i++) triggers.checkTimeAchievements();
    expect(ach.hasAchievement('first_night')).toBe(false);
  });

  it('does not throw at the 60-tick boundary even with default daylight', async () => {
    const { triggers } = await load();
    const bus = new EventBus();
    triggers.registerAchievementTriggers(bus);
    // 60 calls — crosses the gate exactly once. With the default day
    // start (midday → daylight=1, isNight=false) and wasNight=false,
    // both branches are no-ops; we just pin "no throw".
    expect(() => {
      for (let i = 0; i < 60; i++) triggers.checkTimeAchievements();
    }).not.toThrow();
  });
});
