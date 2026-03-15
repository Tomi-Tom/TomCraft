import { transforms } from '../components/transform';
import { mobTags, type MobTag } from '../components/mobTag';
import { type AiStateName } from '../components/aiState';
import { queryEntities } from '../../core/ecs/query';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { isSolid, isFluid } from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';

type Pos = { x: number; y: number; z: number };
type Pos2 = { x: number; z: number };
type AiTimer = { state: AiStateName; timer: number; wanderChangeTimer: number; target: number };
const NEUTRAL_MOBS = new Set(['wolf', 'bear']);
const PACK_ALERT_RANGE = 16;
let chunkMgr: ChunkManager | null = null;

export function setAiChunkManager(cm: ChunkManager): void {
  chunkMgr = cm;
}

export function hDist(a: Pos2, b: Pos2): number {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

export function enterIdle(ai: { state: AiStateName; timer: number }): void {
  ai.state = 'idle';
  ai.timer = 1.5 + Math.random() * 3;
}

function getBlock(wx: number, wy: number, wz: number): BlockType {
  if (!chunkMgr || wy < 0 || wy >= 64) return BlockType.AIR;
  const chunk = chunkMgr.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

function hasCliffAhead(tf: Pos, angle: number): boolean {
  const ax = Math.floor(tf.x + Math.cos(angle) * 1.5);
  const az = Math.floor(tf.z + Math.sin(angle) * 1.5);
  const by = Math.floor(tf.y);
  // Check if there's a 3+ block drop ahead
  const below1 = isSolid(getBlock(ax, by - 1, az));
  const below2 = isSolid(getBlock(ax, by - 2, az));
  return !below1 && !below2;
}

function hasBlockAhead(tf: Pos, angle: number): boolean {
  const ax = Math.floor(tf.x + Math.cos(angle) * 0.8);
  const az = Math.floor(tf.z + Math.sin(angle) * 0.8);
  const by = Math.floor(tf.y);
  return isSolid(getBlock(ax, by, az)) || isFluid(getBlock(ax, by, az));
}

function findSafeAngle(tf: Pos, preferred: number): number {
  if (!hasCliffAhead(tf, preferred) && !hasBlockAhead(tf, preferred)) return preferred;
  // Try 8 directions to find a safe one
  for (let i = 1; i <= 4; i++) {
    const a1 = preferred + (i * Math.PI) / 4;
    if (!hasCliffAhead(tf, a1) && !hasBlockAhead(tf, a1)) return a1;
    const a2 = preferred - (i * Math.PI) / 4;
    if (!hasCliffAhead(tf, a2) && !hasBlockAhead(tf, a2)) return a2;
  }
  return preferred + Math.PI; // reverse
}

export function doIdle(ai: AiTimer, vel: { dx: number; dz: number }, mob: MobTag): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    ai.state = 'wander';
    ai.target = Math.random() * Math.PI * 2;
    ai.timer = (2 + Math.random() * 4) * (mob.personality === 'lazy' ? 2.0 : 1.0);
    ai.wanderChangeTimer = 1.5 + Math.random() * 3;
  }
}

export function doWander(
  ai: AiTimer,
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
  allMobs: number[],
  dt: number,
): void {
  // Random direction changes during wander
  ai.wanderChangeTimer -= dt;
  if (ai.wanderChangeTimer <= 0) {
    ai.target += (Math.random() - 0.5) * Math.PI * 0.8;
    ai.wanderChangeTimer = 1.5 + Math.random() * 3;
  }
  let angle = ai.target;
  if (mob.personality === 'social') angle = biasToAlly(angle, entity, mob, allMobs);
  // Terrain-aware: avoid cliffs and obstacles
  angle = findSafeAngle(tf, angle);
  ai.target = angle; // remember corrected angle
  const sm = mob.personality === 'lazy' ? 0.5 : 1.0;
  vel.dx = Math.cos(angle) * mob.moveSpeed * 0.45 * sm;
  vel.dz = Math.sin(angle) * mob.moveSpeed * 0.45 * sm;
  tf.ry = Math.atan2(-vel.dx, -vel.dz);
  if (ai.timer <= 0) enterIdle(ai);
}

function biasToAlly(angle: number, entity: number, mob: MobTag, allMobs: number[]): number {
  let closest = Infinity,
    allyAng = angle;
  const tf = transforms.get(entity);
  if (!tf) return angle;
  for (const o of allMobs) {
    if (o === entity) continue;
    const om = mobTags.get(o);
    if (!om || om.mobType !== mob.mobType) continue;
    const ot = transforms.get(o);
    if (!ot) continue;
    const d = hDist(tf, ot);
    if (d < closest && d > 1) {
      closest = d;
      allyAng = Math.atan2(ot.z - tf.z, ot.x - tf.x);
    }
  }
  return closest < 20 ? angle * 0.5 + allyAng * 0.5 : angle;
}

function steerToward(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  target: Pos2,
  speed: number,
): void {
  const dx = target.x - tf.x,
    dz = target.z - tf.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.001) return;
  let angle = Math.atan2(dz, dx);
  // Terrain-aware steering
  angle = findSafeAngle(tf, angle);
  vel.dx = Math.cos(angle) * speed;
  vel.dz = Math.sin(angle) * speed;
  tf.ry = Math.atan2(-vel.dx, -vel.dz);
}

export function doChase(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  const sm = mob.personality === 'aggressive' ? 1.25 : 1.0;
  steerToward(tf, vel, pp, mob.moveSpeed * sm);
}

export function doAttack(
  ai: { state: AiStateName },
  tf: Pos2 & { ry: number },
  vel: { dx: number; dz: number },
  pp: Pos2 | null,
  dist: number,
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (pp && dist > 0.001) tf.ry = Math.atan2(-(pp.x - tf.x), -(pp.z - tf.z));
  if (dist > 3.0) ai.state = 'chase';
}

export function doFlee(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  const dx = pp.x - tf.x,
    dz = pp.z - tf.z;
  const fm = mob.personality === 'timid' ? 1.3 : 1.0;
  // Flee away from player but avoid cliffs
  let angle = Math.atan2(-dz, -dx);
  angle = findSafeAngle(tf, angle);
  vel.dx = Math.cos(angle) * mob.moveSpeed * 1.3 * fm;
  vel.dz = Math.sin(angle) * mob.moveSpeed * 1.3 * fm;
  tf.ry = Math.atan2(-vel.dx, -vel.dz);
}

export function doCurious(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  steerToward(tf, vel, pp, mob.moveSpeed * 0.3);
}

export function alertPack(hitEntity: number): void {
  const mob = mobTags.get(hitEntity);
  if (!mob || !NEUTRAL_MOBS.has(mob.mobType)) return;
  mob.retaliating = true;
  const tf = transforms.get(hitEntity);
  if (!tf) return;
  for (const o of queryEntities([transforms, mobTags])) {
    if (o === hitEntity) continue;
    const om = mobTags.get(o),
      ot = transforms.get(o);
    if (om && ot && om.mobType === mob.mobType && hDist(tf, ot) <= PACK_ALERT_RANGE)
      om.retaliating = true;
  }
}
