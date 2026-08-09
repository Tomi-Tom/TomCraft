/**
 * @file bowSystem.ts
 * @description Bow charge state machine: draw timing, arrow consumption, and power-scaled release
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { playerTags } from '../components/playerTag';
import { inventories } from '../components/inventory';
import { BlockType } from '../../world/block/blockType';
import { shootArrow } from './projectileSystem';

const HOTBAR_OFFSET = 27;
const MAX_CHARGE = 1.5;

let charging = false;
let chargeTime = 0;

export function startBowCharge(): void {
  charging = true;
  chargeTime = 0;
}

export function releaseBow(ecs: EcsWorld): void {
  if (!charging) return;
  const power = Math.min(1, chargeTime / MAX_CHARGE);
  if (power < 0.1) {
    cancelBow();
    return;
  }
  const player = getPlayer();
  if (!player) {
    cancelBow();
    return;
  }
  if (!consumeArrow(player.entity)) {
    cancelBow();
    return;
  }

  const tf = player.tf;
  const eyeH = 1.6;
  shootArrow(ecs, tf.x, tf.y + eyeH, tf.z, tf.rx, tf.ry, power, player.entity);
  charging = false;
  chargeTime = 0;
}

export function cancelBow(): void {
  charging = false;
  chargeTime = 0;
}

export function updateBow(dt: number): void {
  if (!charging) return;
  chargeTime = Math.min(MAX_CHARGE, chargeTime + dt);
}

export function isBowCharging(): boolean {
  return charging;
}

export function getBowCharge(): number {
  return charging ? chargeTime / MAX_CHARGE : 0;
}

export function createBowSystem(_ecs: EcsWorld): System {
  return {
    name: 'bow',
    update(dt: number): void {
      updateBow(dt);
    },
  };
}

function consumeArrow(entity: number): boolean {
  const inv = inventories.get(entity);
  if (!inv) return false;
  if (playerTags.get(entity)?.creative) return true;
  for (let i = 0; i < inv.slots.length; i++) {
    const slot = inv.slots[i];
    if (slot && slot.type === BlockType.ARROW && slot.count > 0) {
      slot.count -= 1;
      if (slot.count <= 0) inv.slots[i] = null;
      return true;
    }
  }
  return false;
}

function hasArrow(entity: number): boolean {
  const inv = inventories.get(entity);
  if (!inv) return false;
  if (playerTags.get(entity)?.creative) return true;
  for (const slot of inv.slots) {
    if (slot && slot.type === BlockType.ARROW && slot.count > 0) return true;
  }
  return false;
}

export function canUseBow(entity: number, hotbarSlot: number): boolean {
  const inv = inventories.get(entity);
  if (!inv) return false;
  const slot = inv.slots[HOTBAR_OFFSET + hotbarSlot];
  if (!slot || slot.type !== BlockType.BOW) return false;
  return hasArrow(entity);
}

type PlayerTf = { x: number; y: number; z: number; rx: number; ry: number };
function getPlayer(): { entity: number; tf: PlayerTf } | null {
  const ps = queryEntities([transforms, playerTags]);
  if (ps.length === 0) return null;
  const tf = transforms.get(ps[0]);
  return tf ? { entity: ps[0], tf } : null;
}
