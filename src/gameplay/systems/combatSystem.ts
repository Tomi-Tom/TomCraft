/**
 * @file combatSystem.ts
 * @description Melee combat: player/mob/golem attacks, armor and enchant scaling, knockback, death cleanup
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import type { EcsWorld } from '../../core/ecs/world';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { healths, IFRAME_DURATION } from '../components/health';
import { mobTags } from '../components/mobTag';
import { playerTags } from '../components/playerTag';
import { aiStates } from '../components/aiState';
import { inputState } from '../components/inputState';
import { accessoryTags } from '../components/accessoryTag';
import { armorSlots, getArmorPoints, damageArmorPieces } from '../components/armor';
import { alertPack } from './aiSystem';
import { getNearbyEntities } from './entitySpatialIndex';
import { groundedMap } from './collisionSystem';
import { inventories } from '../components/inventory';
import { getToolDef } from './toolDefs';
import { getEnchantLevel } from '../data/enchantments';
import {
  ATTACK_RANGE,
  KNOCKBACK_STRENGTH,
  PLAYER_ATTACK_DAMAGE,
  PLAYER_ATTACK_COOLDOWN,
} from '../data/gameplayConstants';

let playerAttackTimer = 0;

export function createCombatSystem(world: EcsWorld, bus: EventBus): System {
  return {
    name: 'combat',
    update(dt: number): void {
      playerAttackTimer = Math.max(0, playerAttackTimer - dt);
      tickIframes(dt);
      processPlayerAttacks(world, bus);
      processMobAttacks(bus);
      processGolemAttacks(world, bus);
    },
  };
}

function tickIframes(dt: number): void {
  for (const [, hp] of healths.entries()) {
    if (hp.iframeCooldown && hp.iframeCooldown > 0) {
      hp.iframeCooldown = Math.max(0, hp.iframeCooldown - dt);
    }
  }
}

function getHeldWeaponStats(playerEntity: number): { damage: number; kbMult: number } {
  const inv = inventories.get(playerEntity);
  if (!inv) return { damage: PLAYER_ATTACK_DAMAGE, kbMult: 1 };
  for (let i = 27; i < 36; i++) {
    const s = inv.slots[i];
    if (!s) continue;
    const def = getToolDef(s.type);
    if (!def) continue;
    const sharp = getEnchantLevel(s.enchantments, 'sharpness');
    const kb = getEnchantLevel(s.enchantments, 'knockback');
    return { damage: def.damage + sharp * 1.25, kbMult: 1 + kb * 0.5 };
  }
  return { damage: PLAYER_ATTACK_DAMAGE, kbMult: 1 };
}

function processPlayerAttacks(world: EcsWorld, bus: EventBus): void {
  if (!inputState.attack || playerAttackTimer > 0) return;
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return;

  const ptf = transforms.get(players[0]);
  if (!ptf) return;

  bus.emit('PlayerSwing', {});
  playerAttackTimer = PLAYER_ATTACK_COOLDOWN;

  const nearby = getNearbyEntities(ptf.x, ptf.z, ATTACK_RANGE);
  const target = findClosestMob(ptf, nearby);
  if (!target) return;

  const stats = getHeldWeaponStats(players[0]);
  const isCrit = !(groundedMap.get(players[0]) ?? true);
  const dmg = isCrit ? stats.damage * 1.5 : stats.damage;
  applyDamage(target.entity, dmg, ptf, world, bus, stats.kbMult);

  if (isCrit) {
    const ttf = transforms.get(target.entity);
    if (ttf) bus.emit('CriticalHit', { x: ttf.x, y: ttf.y, z: ttf.z });
  }
}

function findClosestMob(
  ptf: { x: number; y: number; z: number },
  mobs: number[],
): { entity: number; dist: number } | null {
  let best: { entity: number; dist: number } | null = null;
  for (const entity of mobs) {
    const tf = transforms.get(entity);
    if (!tf) continue;
    const dist = distance3D(ptf, tf);
    if (dist > ATTACK_RANGE) continue;
    if (!best || dist < best.dist) best = { entity, dist };
  }
  return best;
}

function applyDamage(
  entity: number,
  damage: number,
  attackerPos: { x: number; y: number; z: number },
  world: EcsWorld,
  bus: EventBus,
  kbMult = 1,
): void {
  const hp = healths.get(entity);
  if (!hp) return;
  if (hp.iframeCooldown && hp.iframeCooldown > 0) return;
  hp.current = Math.max(0, hp.current - damage);
  hp.iframeCooldown = IFRAME_DURATION;

  applyKnockback(entity, attackerPos, kbMult);

  // Neutral mobs retaliate and alert pack
  alertPack(entity);

  // Enderman teleports when hit + emit mob hurt sound
  const mob = mobTags.get(entity);
  if (mob) bus.emit('MobHurt', { entity, mobType: mob.mobType });
  if (mob && mob.mobType === 'enderman' && hp.current > 0) {
    const ai = aiStates.get(entity);
    if (ai) {
      ai.state = 'teleport';
      ai.timer = 0.1;
    }
  }

  if (hp.current <= 0) {
    // Check if a predator killed this mob — feed the predator
    for (const [hunterId, hunterAi] of aiStates.entries()) {
      if (hunterAi.state === 'hunt' && hunterAi.nearestPrey === entity) {
        const hunterMob = mobTags.get(hunterId);
        if (hunterMob) {
          hunterMob.hunger = Math.max(0, hunterMob.hunger - 40);
          hunterAi.state = 'eat';
          hunterAi.timer = 3;
          hunterAi.nearestPrey = null;
        }
      }
    }
    bus.emit('EntityDied', { entity });
    world.despawn(entity);
    cleanupComponents(entity);
  }
}

// Phase 1.2.5: clamp knockback velocity so a high enchant level + crit
// stacking cannot launch entities at hundreds of m/s through the world.
// 20 m/s is comfortably above any natural movement, well below break-physics
// territory.
const MAX_KNOCKBACK_VELOCITY = 20;

function clampKnockback(v: number): number {
  return Math.max(-MAX_KNOCKBACK_VELOCITY, Math.min(MAX_KNOCKBACK_VELOCITY, v));
}

function applyKnockback(
  entity: number,
  attackerPos: { x: number; y: number; z: number },
  mult = 1,
): void {
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!tf || !vel) return;

  const dx = tf.x - attackerPos.x;
  const dz = tf.z - attackerPos.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (dist < 0.001) return;

  vel.dx = clampKnockback(vel.dx + (dx / dist) * KNOCKBACK_STRENGTH * mult);
  vel.dy = clampKnockback(vel.dy + 4);
  vel.dz = clampKnockback(vel.dz + (dz / dist) * KNOCKBACK_STRENGTH * mult);
}

function cleanupComponents(entity: number): void {
  transforms.remove(entity);
  velocities.remove(entity);
  healths.remove(entity);
  mobTags.remove(entity);
  aiStates.remove(entity);
  colliders.remove(entity);
  accessoryTags.remove(entity);
}

function processMobAttacks(bus: EventBus): void {
  const players = queryEntities([transforms, healths, playerTags]);
  if (players.length === 0) return;

  const ptf = transforms.get(players[0]);
  const php = healths.get(players[0]);
  if (!ptf || !php) return;
  const mobs = queryEntities([transforms, aiStates, mobTags]);

  for (const mob of mobs) {
    processSingleMobAttack(mob, ptf, php, players[0], bus);
  }
}

function processSingleMobAttack(
  mob: number,
  _ptf: { x: number; y: number; z: number },
  php: { current: number; max: number; iframeCooldown?: number },
  playerEntity: number,
  bus: EventBus,
): void {
  if (playerTags.get(playerEntity)?.creative) return;
  const ai = aiStates.get(mob);
  const mt = mobTags.get(mob);
  if (!ai || !mt || ai.state !== 'attack') return;

  mt.attackCooldown = Math.max(0, mt.attackCooldown - 0.016);
  if (mt.attackCooldown > 0) return;
  if (php.iframeCooldown && php.iframeCooldown > 0) return;

  let damage = mt.attackDamage;
  const armor = armorSlots.get(playerEntity);
  if (armor) {
    const pts = getArmorPoints(armor);
    const protLevel = getProtectionLevel(armor);
    const reduction = Math.min(pts * 0.04 + protLevel * 0.04, 0.8);
    damage = damage * (1 - reduction);
    damageArmorPieces(armor);
  }
  php.current = Math.max(0, php.current - damage);
  php.iframeCooldown = IFRAME_DURATION;
  mt.attackCooldown = 1.0;
  bus.emit('PlayerHurt', { entity: playerEntity, damage });

  // Bee self-destructs after stinging
  if (mt.mobType === 'bee') {
    const beeHp = healths.get(mob);
    if (beeHp) beeHp.current = 0;
  }

  if (php.current <= 0) {
    bus.emit('EntityDied', { entity: playerEntity });
  }
}

function processGolemAttacks(world: EcsWorld, bus: EventBus): void {
  const mobs = queryEntities([transforms, aiStates, mobTags, healths]);
  for (const entity of mobs) {
    const mt = mobTags.get(entity);
    const ai = aiStates.get(entity);
    if (!mt || !ai || mt.mobType !== 'golem' || ai.state !== 'defend') continue;
    if (ai.targetEntity === null) continue;

    mt.attackCooldown = Math.max(0, mt.attackCooldown - 0.016);
    if (mt.attackCooldown > 0) continue;

    const golemTf = transforms.get(entity);
    const targetTf = transforms.get(ai.targetEntity);
    const targetHp = healths.get(ai.targetEntity);
    if (!golemTf || !targetTf || !targetHp) {
      ai.targetEntity = null;
      continue;
    }

    const dist = distance3D(golemTf, targetTf);
    if (dist > 2.5) continue;

    targetHp.current = Math.max(0, targetHp.current - mt.attackDamage);
    mt.attackCooldown = 1.5;
    applyKnockback(ai.targetEntity, golemTf);

    if (targetHp.current <= 0) {
      bus.emit('EntityDied', { entity: ai.targetEntity });
      world.despawn(ai.targetEntity);
      cleanupComponents(ai.targetEntity);
      ai.targetEntity = null;
    }
  }
}

function getProtectionLevel(armor: import('../components/armor').ArmorSlots): number {
  let total = 0;
  for (const piece of [armor.helmet, armor.chestplate, armor.leggings, armor.boots]) {
    if (piece) total += getEnchantLevel(piece.enchantments, 'protection');
  }
  return total;
}

function distance3D(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
