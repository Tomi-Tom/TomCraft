import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { projectiles, type Projectile } from '../components/projectile';
import { healths, IFRAME_DURATION } from '../components/health';
import { mobTags } from '../components/mobTag';
import { isSolid } from '../../world/block/blockRegistry';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { alertPack } from './aiSystem';
import { spawnSingleParticle, type ParticleSystemState } from '../../render/effects/particles';

let particlesRef: ParticleSystemState | null = null;
let trailFrame = 0;
const TRAIL_INTERVAL = 3;

export function setProjectileParticles(ps: ParticleSystemState): void {
  particlesRef = ps;
}

const GRAVITY = 20;
const MAX_LIFETIME = 5;
const KNOCKBACK = 4;

export function shootArrow(
  ecs: EcsWorld,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  power: number,
  shooter: number,
): void {
  const speed = 20 * power + 5;
  const cosRx = Math.cos(rx);
  const dx = -Math.sin(ry) * cosRx * speed;
  const dy = -Math.sin(rx) * speed;
  const dz = -Math.cos(ry) * cosRx * speed;

  const e = ecs.spawn();
  transforms.set(e, { x, y, z, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx, dy, dz });
  colliders.set(e, { width: 0.1, height: 0.1, depth: 0.1 });
  const damage = Math.max(1, Math.min(9, Math.round(power * 6)));
  projectiles.set(e, { damage, lifetime: 0, shooter });
}

export function createProjectileSystem(ecs: EcsWorld, cm: ChunkManager, bus: EventBus): System {
  return {
    name: 'projectile',
    update(dt: number): void {
      tickProjectiles(dt, ecs, cm, bus);
    },
  };
}

function tickProjectiles(dt: number, ecs: EcsWorld, cm: ChunkManager, bus: EventBus): void {
  trailFrame++;
  const ps = trailFrame % TRAIL_INTERVAL === 0 ? particlesRef : null;
  const mobs = queryEntities([transforms, healths, mobTags]);
  for (const [entity, proj] of projectiles.entries()) {
    if (ps) emitTrailParticle(entity, ps);
    if (!tickOneProjectile(entity, proj, dt, ecs, cm, bus, mobs)) {
      despawnArrow(entity, ecs);
    }
  }
}

function tickOneProjectile(
  entity: number,
  proj: Projectile,
  dt: number,
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  mobs: number[],
): boolean {
  proj.lifetime += dt;
  if (proj.lifetime > MAX_LIFETIME) return false;

  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!tf || !vel) return false;

  vel.dy -= GRAVITY * dt;
  tf.x += vel.dx * dt;
  tf.y += vel.dy * dt;
  tf.z += vel.dz * dt;

  if (tf.y < 0 || tf.y >= CHUNK_HEIGHT) return false;
  if (checkBlockCollision(tf.x, tf.y, tf.z, cm)) return false;

  const hitMob = findMobHit(tf, mobs, proj.shooter);
  if (hitMob !== null) {
    applyArrowDamage(hitMob, proj.damage, tf, ecs, bus);
    return false;
  }
  return true;
}

function checkBlockCollision(x: number, y: number, z: number, cm: ChunkManager): boolean {
  const bx = Math.floor(x),
    by = Math.floor(y),
    bz = Math.floor(z);
  if (by < 0 || by >= CHUNK_HEIGHT) return true;
  const chunk = cm.get(worldToChunk(bx), worldToChunk(bz));
  if (!chunk) return true;
  const block = chunk.getBlock(worldToLocal(bx), by, worldToLocal(bz));
  return isSolid(block);
}

function findMobHit(
  pos: { x: number; y: number; z: number },
  mobs: number[],
  shooter: number,
): number | null {
  for (const mob of mobs) {
    if (mob === shooter) continue;
    const tf = transforms.get(mob);
    const col = colliders.get(mob);
    if (!tf || !col) continue;
    const hw = (col.width ?? 0.5) / 2;
    const h = col.height ?? 1.8;
    if (
      pos.x > tf.x - hw &&
      pos.x < tf.x + hw &&
      pos.z > tf.z - hw &&
      pos.z < tf.z + hw &&
      pos.y > tf.y &&
      pos.y < tf.y + h
    ) {
      return mob;
    }
  }
  return null;
}

function applyArrowDamage(
  entity: number,
  damage: number,
  arrowPos: { x: number; y: number; z: number },
  ecs: EcsWorld,
  bus: EventBus,
): void {
  const hp = healths.get(entity);
  if (!hp) return;
  if (hp.iframeCooldown && hp.iframeCooldown > 0) return;
  hp.current = Math.max(0, hp.current - damage);
  hp.iframeCooldown = IFRAME_DURATION;
  applyKnockback(entity, arrowPos);
  alertPack(entity);
  const mob = mobTags.get(entity);
  if (mob) bus.emit('MobHurt', { entity, mobType: mob.mobType });
  if (hp.current <= 0) {
    bus.emit('EntityDied', { entity });
    ecs.despawn(entity);
    cleanupEntity(entity);
  }
}

function applyKnockback(entity: number, from: { x: number; y: number; z: number }): void {
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!tf || !vel) return;
  const dx = tf.x - from.x,
    dz = tf.z - from.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (dist < 0.001) return;
  vel.dx += (dx / dist) * KNOCKBACK;
  vel.dy += 2;
  vel.dz += (dz / dist) * KNOCKBACK;
}

function cleanupEntity(entity: number): void {
  transforms.remove(entity);
  velocities.remove(entity);
  healths.remove(entity);
  mobTags.remove(entity);
  colliders.remove(entity);
  projectiles.remove(entity);
}

function emitTrailParticle(e: number, ps: ParticleSystemState): void {
  const tf = transforms.get(e);
  if (!tf) return;
  const g = 0.75 + Math.random() * 0.2;
  spawnSingleParticle(ps, tf.x, tf.y, tf.z, g, g, g, 0.3);
}

function despawnArrow(e: number, ecs: EcsWorld): void {
  ecs.despawn(e);
  for (const s of [transforms, velocities, colliders, projectiles]) s.remove(e);
}
