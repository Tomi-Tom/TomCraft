/**
 * Phase 7.A — coverage for src/gameplay/systems/eatingSystem.ts.
 * Pins eating mechanic invariants: food/saturation restoration, item
 * consumption, refusal when food bar is full, eat duration timer, and
 * interrupt behavior.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  startEating,
  cancelEating,
  isCurrentlyEating,
  getEatProgress,
  canEat,
  createEatingSystem,
} from '../../gameplay/systems/eatingSystem';
import { transforms } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { hungers } from '../../gameplay/components/hunger';
import { inventories, type Inventory } from '../../gameplay/components/inventory';
import { EcsWorld } from '../../core/ecs/world';
import { EventBus } from '../../core/events/eventBus';
import { BlockType } from '../../world/block/blockType';
import { getFoodValue } from '../../gameplay/data/foodValues';

const EAT_DURATION = 1.5;
const HOTBAR_OFFSET = 27;
const INVENTORY_SIZE = 36;

function makeEmptyInventory(): Inventory {
  return {
    slots: new Array<Inventory['slots'][number]>(INVENTORY_SIZE).fill(null),
    size: INVENTORY_SIZE,
  };
}

describe('EatingSystem', () => {
  let world: EcsWorld;
  let bus: EventBus;
  let system: ReturnType<typeof createEatingSystem>;
  let player: number;

  beforeEach(() => {
    transforms.clear();
    playerTags.clear();
    hungers.clear();
    inventories.clear();

    cancelEating();

    world = new EcsWorld();
    bus = new EventBus();
    system = createEatingSystem(bus);

    player = world.spawn();
    transforms.set(player, { x: 1, y: 2, z: 3, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    hungers.set(player, { food: 10, saturation: 0, exhaustion: 0, tickTimer: 0 });

    const inv = makeEmptyInventory();
    inv.slots[HOTBAR_OFFSET] = { type: BlockType.BREAD, count: 3 };
    inventories.set(player, inv);
  });

  it('startEating sets eating state for a food item', () => {
    expect(isCurrentlyEating()).toBe(false);
    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    expect(isCurrentlyEating()).toBe(true);
    expect(getEatProgress()).toBe(0);
  });

  it('startEating refuses non-food items (no state change)', () => {
    startEating(BlockType.STONE, HOTBAR_OFFSET);
    expect(isCurrentlyEating()).toBe(false);
    expect(getEatProgress()).toBe(0);
  });

  it('eating progresses with dt and reports fractional progress', () => {
    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    system.update(EAT_DURATION / 2);
    const progress = getEatProgress();
    expect(progress).toBeGreaterThan(0);
    expect(progress).toBeLessThan(1);
    // Still eating, no consumption yet
    expect(isCurrentlyEating()).toBe(true);
    const inv = inventories.get(player);
    expect(inv?.slots[HOTBAR_OFFSET]?.count).toBe(3);
  });

  it('completing the eat duration restores food and saturation per foodValues', () => {
    const expected = getFoodValue(BlockType.BREAD);
    expect(expected).toBeDefined();
    if (!expected) return;

    const startFood = 10;
    const startSat = 0;
    hungers.set(player, {
      food: startFood,
      saturation: startSat,
      exhaustion: 0,
      tickTimer: 0,
    });

    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    system.update(EAT_DURATION + 0.01);

    const hunger = hungers.get(player);
    expect(hunger?.food).toBe(startFood + expected.food);
    // Saturation gained, but never exceeds new food value
    const expectedSat = Math.min(hunger?.food ?? 0, startSat + expected.saturation);
    expect(hunger?.saturation).toBeCloseTo(expectedSat, 6);
  });

  it('consumes exactly one item when eating completes', () => {
    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    system.update(EAT_DURATION + 0.01);

    const inv = inventories.get(player);
    expect(inv?.slots[HOTBAR_OFFSET]?.count).toBe(2);
    // Eating state is reset after consumption
    expect(isCurrentlyEating()).toBe(false);
  });

  it('clears slot to null when last item is consumed', () => {
    const inv = inventories.get(player);
    if (inv) inv.slots[HOTBAR_OFFSET] = { type: BlockType.BREAD, count: 1 };

    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    system.update(EAT_DURATION + 0.01);

    const after = inventories.get(player);
    expect(after?.slots[HOTBAR_OFFSET]).toBeNull();
  });

  it('food value never exceeds MAX_FOOD (capped at 20)', () => {
    hungers.set(player, { food: 19, saturation: 0, exhaustion: 0, tickTimer: 0 });
    // BREAD restores 5 food → would be 24 without cap
    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    system.update(EAT_DURATION + 0.01);

    const hunger = hungers.get(player);
    expect(hunger?.food).toBe(20);
  });

  it('cancelEating interrupts the timer mid-eat (no consumption)', () => {
    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    system.update(EAT_DURATION / 2);
    expect(isCurrentlyEating()).toBe(true);

    cancelEating();

    expect(isCurrentlyEating()).toBe(false);
    expect(getEatProgress()).toBe(0);

    // Subsequent updates do nothing
    system.update(EAT_DURATION);
    const inv = inventories.get(player);
    expect(inv?.slots[HOTBAR_OFFSET]?.count).toBe(3);
    const hunger = hungers.get(player);
    expect(hunger?.food).toBe(10);
  });

  it('aborts mid-eat when food bar fills (validation cancels the action)', () => {
    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    // Mid-eat: simulate hunger filling up via another source
    hungers.set(player, { food: 20, saturation: 0, exhaustion: 0, tickTimer: 0 });

    system.update(0.1);

    // Validation should have cancelled eating before timer reached duration
    expect(isCurrentlyEating()).toBe(false);
    const inv = inventories.get(player);
    expect(inv?.slots[HOTBAR_OFFSET]?.count).toBe(3);
  });

  it('emits FoodEaten event with player position when consumption completes', () => {
    let received: { x: number; y: number; z: number } | null = null;
    bus.on<{ x: number; y: number; z: number }>('FoodEaten', (data) => {
      received = data;
    });

    startEating(BlockType.BREAD, HOTBAR_OFFSET);
    system.update(EAT_DURATION + 0.01);

    expect(received).not.toBeNull();
    expect(received).toEqual({ x: 1, y: 2, z: 3 });
  });

  it('canEat returns true for valid food in hotbar slot when hungry', () => {
    expect(canEat(player, 0)).toBe(true);
  });

  it('canEat returns false when food bar is already full', () => {
    hungers.set(player, { food: 20, saturation: 0, exhaustion: 0, tickTimer: 0 });
    expect(canEat(player, 0)).toBe(false);
  });

  it('canEat returns false for non-food and empty slots', () => {
    const inv = inventories.get(player);
    if (inv) {
      inv.slots[HOTBAR_OFFSET] = { type: BlockType.STONE, count: 1 };
      inv.slots[HOTBAR_OFFSET + 1] = null;
    }
    expect(canEat(player, 0)).toBe(false);
    expect(canEat(player, 1)).toBe(false);
  });
});
