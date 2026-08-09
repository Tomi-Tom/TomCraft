/**
 * Dedicated driver for the Ender Dragon boss (P3-5, P3-6).
 *
 * The generic `aiSystem` filters the dragon out of its terrestrial loop
 * (`mob.isBoss && mobType === 'ender_dragon'` guard in `updateMobAI`); this
 * system is the sole owner of the dragon's flight state machine
 * (circle ↔ charge ↔ fireball ↔ land → perch_dragon → circle).
 *
 * Behaviors live in `aiDragon.ts` (three-free). Ground detection for
 * perch/land goes through `heightAt`, and fireball launching through `shoot`,
 * both injected here so the behavior module imports neither Three.js, the
 * chunk layer, nor the projectile layer.
 *
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { aiStates, type AiState } from '../components/aiState';
import { mobTags, type MobTag } from '../components/mobTag';
import { getPlayerPos } from './aiSystem';
import { isSolid } from '../../world/block/blockRegistry';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { shootFireball } from './projectileSystem';
import {
  doCircle,
  doCharge,
  doPerchDragon,
  doLand,
  doFireball,
  DRAGON_CHARGE_DURATION,
  DRAGON_CHARGE_COOLDOWN,
  DRAGON_FIREBALL_RANGE,
  DRAGON_FIREBALL_MIN_RANGE,
  type DragonCtx,
  type DragonPos,
  type DragonTf,
  type DragonVel,
} from './aiDragon';

type Pos = DragonPos;

export function createDragonBossSystem(ecs: EcsWorld, cm?: ChunkManager): System {
  const heightAt = makeHeightAt(cm);
  return {
    name: 'dragon_boss',
    update(dt: number): void {
      const dragons = queryEntities([transforms, velocities, aiStates, mobTags]);
      if (dragons.length === 0) return;
      const pp = getPlayerPos();
      for (const e of dragons) stepDragon(e, ecs, dt, pp, heightAt);
    },
  };
}

/** Update one dragon entity: cooldowns, state transitions, then behavior. */
function stepDragon(
  entity: number,
  ecs: EcsWorld,
  dt: number,
  pp: Pos | null,
  heightAt: (x: number, z: number) => number | null,
): void {
  const mob = mobTags.get(entity);
  const ai = aiStates.get(entity);
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!mob || !ai || !tf || !vel) return;
  if (!(mob.isBoss && mob.mobType === 'ender_dragon')) return;
  tickCooldowns(ai, dt);
  transitionDragon(ai, mob, tf as DragonTf, pp);
  runBehavior({
    ai,
    mob,
    tf: tf as DragonTf,
    vel: vel as DragonVel,
    pp,
    dt,
    heightAt,
    shoot: (x, y, z, dx, dy, dz) => shootFireball(ecs, x, y, z, dx, dy, dz, entity),
  });
}

/** Decrement the dragon's timers each frame. */
function tickCooldowns(ai: AiState, dt: number): void {
  ai.timer = Math.max(0, ai.timer - dt);
  ai.chargeCooldown = Math.max(0, ai.chargeCooldown - dt);
  ai.perchTimer = Math.max(0, ai.perchTimer - dt);
  ai.fireballCooldown = Math.max(0, ai.fireballCooldown - dt);
}

/** State machine: circle → charge/fireball → circle/land → perch_dragon → circle. */
function transitionDragon(ai: AiState, mob: MobTag, tf: DragonTf, pp: Pos | null): void {
  if (ai.state === 'circle') {
    fromCircle(ai, mob, tf, pp);
  } else if (ai.state === 'charge') {
    fromCharge(ai);
  } else if (ai.state === 'perch_dragon') {
    fromPerch(ai);
  }
  // 'fireball' and 'land' self-terminate inside their behavior.
}

/** circle → fireball (ranged) or charge (melee) when the player is in range;
 *  occasionally → land to perch. Fireball is preferred at range, charge up close. */
function fromCircle(ai: AiState, mob: MobTag, tf: DragonTf, pp: Pos | null): void {
  const dist = pp ? Math.hypot(pp.x - tf.x, pp.y - tf.y, pp.z - tf.z) : Infinity;
  if (canFireball(ai, dist)) {
    ai.state = 'fireball';
    return;
  }
  if (dist < mob.detectionRange && ai.chargeCooldown <= 0) {
    ai.state = 'charge';
    ai.timer = DRAGON_CHARGE_DURATION;
  } else if (Math.random() < 0.01 && ai.perchTimer <= 0) {
    ai.state = 'land';
  }
}

/** Fireball is ready when the cooldown is down and the player is within the
 *  ranged band (far enough to not charge, close enough to hit). */
function canFireball(ai: AiState, dist: number): boolean {
  return (
    ai.fireballCooldown <= 0 && dist <= DRAGON_FIREBALL_RANGE && dist > DRAGON_FIREBALL_MIN_RANGE
  );
}

/** charge → circle when the charge timer expires; 25% chance to perch. */
function fromCharge(ai: AiState): void {
  if (ai.timer <= 0) {
    ai.state = Math.random() < 0.25 ? 'land' : 'circle';
    ai.chargeCooldown = DRAGON_CHARGE_COOLDOWN;
  }
}

/** perch_dragon → circle when the perch timer expires. */
function fromPerch(ai: AiState): void {
  if (ai.perchTimer <= 0) {
    ai.state = 'circle';
    ai.perchTimer = 0;
  }
}

/** Dispatch the active flight behavior. */
function runBehavior(ctx: DragonCtx): void {
  switch (ctx.ai.state) {
    case 'circle':
      doCircle(ctx);
      break;
    case 'charge':
      doCharge(ctx);
      break;
    case 'fireball':
      doFireball(ctx);
      break;
    case 'perch_dragon':
      doPerchDragon(ctx);
      break;
    case 'land':
      doLand(ctx);
      break;
    default:
      // Safety net: any stale terrestrial state restarts the orbit.
      ctx.ai.state = 'circle';
      break;
  }
}

/** Build a (x,z) → highest-solid-Y probe over the chunk column, or null if
 *  the chunk isn't loaded. Scans top-down and stops at the first solid block. */
function makeHeightAt(cm?: ChunkManager): (x: number, z: number) => number | null {
  return (x: number, z: number): number | null => {
    if (!cm) return null;
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    const chunk = cm.get(worldToChunk(bx), worldToChunk(bz));
    if (!chunk) return null;
    const lx = worldToLocal(bx);
    const lz = worldToLocal(bz);
    for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
      if (isSolid(chunk.getBlock(lx, y, lz))) return y + 1;
    }
    return null;
  };
}
