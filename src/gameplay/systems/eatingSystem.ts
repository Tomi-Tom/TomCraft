/**
 * @file eatingSystem.ts
 * @description Timed eating action restoring food and saturation from the held edible item
 * @author Tomi-Tom
 */

// ─── Eating mechanic ─────────────────────────────────────────────────────────
import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { playerTags } from '../components/playerTag';
import { hungers } from '../components/hunger';
import { inventories } from '../components/inventory';
import { getFoodValue, isFood } from '../data/foodValues';
import { BlockType } from '../../world/block/blockType';

const EAT_DURATION = 1.5; // seconds to eat
const MAX_FOOD = 20;
const HOTBAR_OFFSET = 27;

let eating = false;
let eatTimer = 0;
let eatItemType: BlockType = BlockType.AIR;
let eatSlotIndex = -1;

export function startEating(type: BlockType, slotIndex: number): void {
  if (!isFood(type)) return;
  eating = true;
  eatTimer = 0;
  eatItemType = type;
  eatSlotIndex = slotIndex;
}

export function cancelEating(): void {
  eating = false;
  eatTimer = 0;
  eatItemType = BlockType.AIR;
  eatSlotIndex = -1;
}

export function isCurrentlyEating(): boolean {
  return eating;
}

export function getEatProgress(): number {
  return eating ? eatTimer / EAT_DURATION : 0;
}

export function createEatingSystem(bus: EventBus): System {
  return {
    name: 'eating',
    update(dt: number): void {
      if (!eating) return;
      const player = getPlayer();
      if (!player) {
        cancelEating();
        return;
      }
      if (!validateEating(player.entity)) {
        cancelEating();
        return;
      }
      eatTimer += dt;
      if (eatTimer >= EAT_DURATION) {
        consumeFood(player.entity, bus);
        cancelEating();
      }
    },
  };
}

function validateEating(entity: number): boolean {
  const inv = inventories.get(entity);
  if (!inv) return false;
  const slot = inv.slots[eatSlotIndex];
  if (!slot || slot.type !== eatItemType || slot.count <= 0) return false;
  const hunger = hungers.get(entity);
  if (!hunger || hunger.food >= MAX_FOOD) return false;
  return true;
}

function consumeFood(entity: number, bus: EventBus): void {
  const inv = inventories.get(entity);
  const hunger = hungers.get(entity);
  if (!inv || !hunger) return;
  const slot = inv.slots[eatSlotIndex];
  if (!slot || slot.count <= 0) return;

  const foodVal = getFoodValue(eatItemType);
  if (!foodVal) return;

  // Consume one item
  slot.count -= 1;
  if (slot.count <= 0) inv.slots[eatSlotIndex] = null;

  // Restore food and saturation
  hunger.food = Math.min(MAX_FOOD, hunger.food + foodVal.food);
  hunger.saturation = Math.min(hunger.food, hunger.saturation + foodVal.saturation);

  const tf = transforms.get(entity);
  if (tf) bus.emit('FoodEaten', { x: tf.x, y: tf.y, z: tf.z });
}

function getPlayer(): { entity: number } | null {
  const ps = queryEntities([transforms, playerTags]);
  return ps.length > 0 ? { entity: ps[0] } : null;
}

/** Check if the player can eat an item in a given hotbar slot. */
export function canEat(entity: number, hotbarSlot: number): boolean {
  const inv = inventories.get(entity);
  if (!inv) return false;
  const slotIdx = HOTBAR_OFFSET + hotbarSlot;
  const slot = inv.slots[slotIdx];
  if (!slot || slot.count <= 0) return false;
  if (!isFood(slot.type as BlockType)) return false;
  const hunger = hungers.get(entity);
  if (!hunger || hunger.food >= MAX_FOOD) return false;
  return true;
}
