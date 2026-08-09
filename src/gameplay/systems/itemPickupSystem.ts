/**
 * @file itemPickupSystem.ts
 * @description Item drop lifecycle: bobbing, despawn, magnet attraction, and inventory insertion
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { playerTags } from '../components/playerTag';
import { inventories } from '../components/inventory';
import { itemDrops } from '../components/itemDrop';
import type { EventBus } from '../../core/events/eventBus';
import { ITEM_PICKUP_DELAY, ITEM_ATTRACT_DIST, ITEM_PICKUP_DIST } from '../data/gameplayConstants';

let pickupBus: EventBus | null = null;

const ATTRACT_SPEED = 8.0;
const DESPAWN_TIME = 300.0;
const BOB_SPEED = 2.0;

const HOTBAR_START = 27;
const HOTBAR_END = 36;

export function createItemPickupSystem(world: EcsWorld, bus?: EventBus): System {
  if (bus) pickupBus = bus;
  return {
    name: 'itemPickup',
    update(dt: number): void {
      const playerPos = getPlayerPos();
      const items = queryEntities([transforms, itemDrops]);
      for (const entity of items) {
        updateDrop(entity, dt, playerPos, world);
      }
    },
  };
}

function getPlayerPos(): { x: number; y: number; z: number; entity: number } | null {
  const players = queryEntities([transforms, playerTags, inventories]);
  if (players.length === 0) return null;
  const tf = transforms.get(players[0]);
  if (!tf) return null;
  return { x: tf.x, y: tf.y, z: tf.z, entity: players[0] };
}

function attractToward(
  entity: number,
  tf: { x: number; y: number; z: number },
  dx: number,
  dy: number,
  dz: number,
  dist: number,
  dt: number,
): void {
  const vel = velocities.get(entity);
  if (vel) {
    const s = ATTRACT_SPEED / (dist * dist);
    vel.dx = dx * s;
    vel.dy = dy * s;
    vel.dz = dz * s;
  } else {
    const s = (ATTRACT_SPEED * dt) / (dist * dist);
    tf.x += dx * s;
    tf.y += dy * s;
    tf.z += dz * s;
  }
}

function updateDrop(
  entity: number,
  dt: number,
  player: { x: number; y: number; z: number; entity: number } | null,
  world: EcsWorld,
): void {
  const drop = itemDrops.get(entity),
    tf = transforms.get(entity);
  if (!drop || !tf) return;
  drop.age += dt;
  drop.bobOffset += BOB_SPEED * dt;
  if (drop.age > DESPAWN_TIME) {
    despawn(entity, world);
    return;
  }
  if (!player || drop.age < ITEM_PICKUP_DELAY) return;
  const dx = player.x - tf.x,
    dy = player.y + 0.9 - tf.y,
    dz = player.z - tf.z;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq < ITEM_PICKUP_DIST * ITEM_PICKUP_DIST) {
    if (tryPickup(player.entity, drop)) {
      pickupBus?.emit('ItemPickedUp', { blockType: drop.blockType });
      despawn(entity, world);
    }
    return;
  }
  if (distSq < ITEM_ATTRACT_DIST * ITEM_ATTRACT_DIST)
    attractToward(entity, tf, dx, dy, dz, Math.sqrt(distSq), dt);
}

function tryPickup(playerEntity: number, drop: { blockType: number; count: number }): boolean {
  const inv = inventories.get(playerEntity);
  if (!inv) return false;
  return addToInventory(inv, drop.blockType, drop.count);
}

function addToInventory(
  inv: { slots: Array<{ type: number; count: number } | null>; size: number },
  type: number,
  count: number,
): boolean {
  if (stackInto(inv, type, count, HOTBAR_START, HOTBAR_END)) return true;
  if (stackInto(inv, type, count, 0, HOTBAR_START)) return true;
  if (placeEmpty(inv, type, count, HOTBAR_START, HOTBAR_END)) return true;
  if (placeEmpty(inv, type, count, 0, HOTBAR_START)) return true;
  return false;
}

function stackInto(
  inv: { slots: Array<{ type: number; count: number } | null> },
  type: number,
  count: number,
  from: number,
  to: number,
): boolean {
  for (let i = from; i < to; i++) {
    const s = inv.slots[i];
    if (s && s.type === type && s.count < 64) {
      s.count += count;
      return true;
    }
  }
  return false;
}

function placeEmpty(
  inv: { slots: Array<{ type: number; count: number } | null> },
  type: number,
  count: number,
  from: number,
  to: number,
): boolean {
  for (let i = from; i < to; i++) {
    if (inv.slots[i] === null) {
      inv.slots[i] = { type, count };
      return true;
    }
  }
  return false;
}

function despawn(entity: number, world: EcsWorld): void {
  transforms.remove(entity);
  velocities.remove(entity);
  colliders.remove(entity);
  itemDrops.remove(entity);
  world.despawn(entity);
}
