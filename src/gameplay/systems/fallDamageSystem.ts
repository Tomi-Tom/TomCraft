/**
 * @file fallDamageSystem.ts
 * @description Fall distance tracking and damage with ladder reset and Feather Falling reduction
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { healths } from '../components/health';
import { playerTags } from '../components/playerTag';
import { groundedMap } from './collisionSystem';
import { onLadderMap } from './physicsSystem';
import { armorSlots } from '../components/armor';
import { getEnchantLevel } from '../data/enchantments';
import type { EventBus } from '../../core/events/eventBus';

let fallBus: EventBus | null = null;

const THRESHOLD = 3;
const MAX_DAMAGE = 40;

/** Per-entity: highest Y since player left the ground. */
const highestY = new Map<number, number>();
/** Per-entity: was the entity falling last tick? */
const wasFalling = new Map<number, boolean>();
/** Per-entity: how many consecutive ticks the entity has been falling. */
const fallTicks = new Map<number, number>();
const MIN_FALL_TICKS = 3; // must fall for at least 3 ticks to count

export function createFallDamageSystem(bus?: EventBus): System {
  if (bus) fallBus = bus;
  return {
    name: 'fallDamage',
    update(): void {
      const entities = queryEntities([transforms, velocities, colliders]);
      for (const e of entities) {
        processFall(e);
      }
    },
  };
}

function processFall(entity: number): void {
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!tf || !vel) return;
  const grounded = groundedMap.get(entity) ?? false;
  const falling = vel.dy < -0.5;

  const onLadder = onLadderMap.get(entity) ?? false;

  if (onLadder) {
    // Grabbing a ladder resets fall tracking — no fall damage
    highestY.set(entity, tf.y);
    fallTicks.set(entity, 0);
  } else if (falling) {
    const prev = highestY.get(entity);
    if (prev === undefined || tf.y > prev) highestY.set(entity, tf.y);
    fallTicks.set(entity, (fallTicks.get(entity) ?? 0) + 1);
  } else if (grounded) {
    highestY.set(entity, tf.y);
    fallTicks.set(entity, 0);
  }

  const was = wasFalling.get(entity) ?? false;
  const ticks = fallTicks.get(entity) ?? 0;
  if (was && grounded && ticks >= MIN_FALL_TICKS) {
    const origin = highestY.get(entity);
    const fallDist = origin !== undefined ? origin - tf.y : 0;
    if (playerTags.has(entity)) fallBus?.emit('PlayerLand', { fallDist });
    applyFallDamage(entity, tf.y);
  }

  wasFalling.set(entity, falling);
}

function applyFallDamage(entity: number, landY: number): void {
  const origin = highestY.get(entity);
  highestY.delete(entity);
  if (origin === undefined) return;

  if (playerTags.get(entity)?.creative) return;

  const dist = origin - landY;
  if (dist <= THRESHOLD) return;

  let damage = Math.min(Math.floor((dist - THRESHOLD) * 2), MAX_DAMAGE);
  const armor = armorSlots.get(entity);
  if (armor && armor.boots) {
    const ffLevel = getEnchantLevel(armor.boots.enchantments, 'feather_falling');
    if (ffLevel > 0) damage = Math.max(0, Math.floor(damage * (1 - ffLevel * 0.12)));
  }
  const hp = healths.get(entity);
  if (!hp) return;

  hp.current = Math.max(0, hp.current - damage);
  const tf = transforms.get(entity);
  if (tf && damage > 0) {
    fallBus?.emit('FallDamage', { x: tf.x, y: tf.y, z: tf.z, damage });
  }
}
