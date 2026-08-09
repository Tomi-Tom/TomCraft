/**
 * @file tntSystem.ts
 * @description TNT fuses and explosions: block destruction, falloff damage, particles and camera shake
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { playerTags } from '../components/playerTag';
import { healths, IFRAME_DURATION } from '../components/health';
import { mobTags } from '../components/mobTag';
import { aiStates } from '../components/aiState';
import { accessoryTags } from '../components/accessoryTag';
import type { ParticleSystemState } from '../../render/effects/particles';
import { spawnBlockBreak } from '../../render/effects/particles';

interface ActiveTNT {
  x: number;
  y: number;
  z: number;
  timer: number;
}

const activeTNTs: ActiveTNT[] = [];
let particlesRef: ParticleSystemState | null = null;

export function setTNTParticles(ps: ParticleSystemState): void {
  particlesRef = ps;
}

export function activateTNT(x: number, y: number, z: number, delay = 4.0): void {
  activeTNTs.push({ x, y, z, timer: delay });
}

function getBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

function setBlock(cm: ChunkManager, wx: number, wy: number, wz: number, bt: BlockType): void {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (chunk) chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), bt);
}

/** Detonate an explosion at a world position: destroy blocks, apply area
 *  damage, spawn particles, and emit an `Explosion` event for the camera
 *  shake. Exported so `projectileSystem` fireballs can reuse it (P3-6).
 *  `shooter` (default -1 = none) is excluded from the area damage so a mob
 *  never blows itself up with its own fireball. */
export function explodeAt(
  cm: ChunkManager,
  bus: EventBus,
  ecs: EcsWorld,
  wx: number,
  wy: number,
  wz: number,
  radius = 4,
  shooter = -1,
): void {
  // Snap to the containing block cell so block destruction (which indexes the
  // chunk array by integer coords) always hits real blocks, even when the
  // caller passes a floating-point impact position (e.g. a fireball's mid-air
  // collision point).
  const bx = Math.floor(wx);
  const by = Math.floor(wy);
  const bz = Math.floor(wz);
  destroyBlocks(cm, bus, bx, by, bz, radius);
  damageEntities(ecs, bus, wx, wy, wz, radius, shooter);
  spawnExplosionParticles(wx, wy, wz);
  const shakeIntensity = computeShakeIntensity(wx, wy, wz, radius);
  bus.emit('Explosion', { x: wx, y: wy, z: wz, shakeIntensity });
}

function destroyBlockAt(cm: ChunkManager, bus: EventBus, bx: number, by: number, bz: number): void {
  const block = getBlock(cm, bx, by, bz);
  if (block === BlockType.AIR || block === BlockType.BEDROCK) return;
  setBlock(cm, bx, by, bz, BlockType.AIR);
  if (block === BlockType.TNT) activateTNT(bx, by, bz, 0.5);
  else bus.emit('BlockBroken', { x: bx, y: by, z: bz, blockType: block });
}

function destroyBlocks(
  cm: ChunkManager,
  bus: EventBus,
  wx: number,
  wy: number,
  wz: number,
  radius: number,
): void {
  const r = Math.ceil(radius);
  for (let dx = -r; dx <= r; dx++)
    for (let dy = -r; dy <= r; dy++)
      for (let dz = -r; dz <= r; dz++) {
        if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
        destroyBlockAt(cm, bus, wx + dx, wy + dy, wz + dz);
      }
}

/** Apply falloff area damage to every entity in range (except the shooter).
 *  Emits `MobHurt` + `EntityDied`, despawns and cleans up a mob whose HP hit 0
 *  — explosions are the dragon fireball's primary kill path, so without this a
 *  mob reduced to 0 HP would linger as a zero-HP "zombie" entity (still
 *  rendered, still queried by AI/collisions) with no death event. Mirrors the
 *  death handling in `combatSystem.applyDamage`. */
function damageEntities(
  ecs: EcsWorld,
  bus: EventBus,
  wx: number,
  wy: number,
  wz: number,
  radius: number,
  shooter: number,
): void {
  const targets = queryEntities([transforms, healths]);
  for (const e of targets) {
    if (e === shooter) continue; // anti self-damage (P3-6 fireball shooter)
    const tf = transforms.get(e);
    if (!tf) continue;
    const dist = Math.sqrt((tf.x - wx) ** 2 + (tf.y - wy) ** 2 + (tf.z - wz) ** 2);
    if (dist > radius) continue;
    const hp = healths.get(e);
    if (!hp) continue;
    if ((hp.iframeCooldown ?? 0) > 0) continue; // respect i-frames, like melee/arrow
    const dmg = Math.round((1 - dist / radius) * 20);
    if (dmg <= 0) continue;
    hp.current = Math.max(0, hp.current - dmg);
    hp.iframeCooldown = IFRAME_DURATION;
    const mob = mobTags.get(e);
    if (mob) bus.emit('MobHurt', { entity: e, mobType: mob.mobType });
    if (hp.current <= 0) {
      bus.emit('EntityDied', { entity: e });
      ecs.despawn(e);
      cleanupExplosionVictim(e);
    }
  }
}

function cleanupExplosionVictim(entity: number): void {
  transforms.remove(entity);
  velocities.remove(entity);
  healths.remove(entity);
  mobTags.remove(entity);
  aiStates.remove(entity);
  colliders.remove(entity);
  accessoryTags.remove(entity);
}

function spawnExplosionParticles(wx: number, wy: number, wz: number): void {
  if (!particlesRef) return;
  for (let i = 0; i < 6; i++) {
    spawnBlockBreak(particlesRef, wx, wy, wz, 1.0, 0.5, 0.0);
    spawnBlockBreak(particlesRef, wx, wy, wz, 0.3, 0.3, 0.3);
  }
}

const MAX_SHAKE_DIST = 24;

function computeShakeIntensity(wx: number, wy: number, wz: number, radius: number): number {
  const players = queryEntities([transforms, playerTags]);
  for (const e of players) {
    const tf = transforms.get(e);
    if (!tf) continue;
    const dist = Math.sqrt((tf.x - wx) ** 2 + (tf.y - wy) ** 2 + (tf.z - wz) ** 2);
    if (dist > MAX_SHAKE_DIST) return 0;
    return (1 - dist / MAX_SHAKE_DIST) * radius * 0.1;
  }
  return 0;
}

export function createTNTSystem(ecs: EcsWorld, cm: ChunkManager, bus: EventBus): System {
  return {
    name: 'tnt',
    update(dt: number): void {
      for (let i = activeTNTs.length - 1; i >= 0; i--) {
        activeTNTs[i].timer -= dt;
        if (activeTNTs[i].timer <= 0) {
          const t = activeTNTs.splice(i, 1)[0];
          explodeAt(cm, bus, ecs, t.x, t.y, t.z);
        }
      }
    },
  };
}
