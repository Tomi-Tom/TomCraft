/**
 * @file collisionSystem.ts
 * @description Per-axis AABB sweep against voxels with grounded tracking, sneak clamp, fly/swim cases
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { PLAYER_HEIGHT, PLAYER_CROUCH_HEIGHT } from '../../core/utils/constants';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { itemDrops } from '../components/itemDrop';
import { playerTags } from '../components/playerTag';
import { fallingBlocks } from '../components/fallingBlock';
import { inputState } from '../components/inputState';
import { mobTags } from '../components/mobTag';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { isSolid, isFluid } from '../../world/block/blockRegistry';
import type { BlockType } from '../../world/block/blockType';

/** Per-entity grounded state, readable by other systems. */
export const groundedMap = new Map<number, boolean>();

export function createCollisionSystem(chunks: ChunkManager): System {
  return {
    name: 'collision',
    update(dt: number): void {
      const entities = queryEntities([transforms, velocities, colliders]);
      for (const entity of entities) {
        if (fallingBlocks.has(entity)) continue;
        updateCrouchCollider(entity);
        resolveCollision(entity, dt, chunks);
      }
    },
  };
}

function updateCrouchCollider(entity: number): void {
  if (!playerTags.has(entity)) return;
  const col = colliders.get(entity);
  if (!col) return;
  const creative = playerTags.get(entity)?.creative;
  if (creative) return;
  col.height = inputState.crouch ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT;
}

function resolveCollision(entity: number, dt: number, chunks: ChunkManager): void {
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  const col = colliders.get(entity);
  if (!tf || !vel || !col) return;
  const hw = col.width / 2;

  const mob = mobTags.get(entity);

  // Flying mobs: skip gravity, apply hover
  if (mob && mob.isFlying) {
    groundedMap.set(entity, false);
    sweepAxis(entity, tf, vel, col, hw, 0, vel.dx * dt, chunks);
    sweepAxis(entity, tf, vel, col, hw, 2, vel.dz * dt, chunks);
    tf.y += vel.dy * dt;
    vel.dy *= 0.9;
    return;
  }

  // Fish: negate gravity when in water
  if (mob && mob.mobType === 'fish') {
    const bx = Math.floor(tf.x),
      by = Math.floor(tf.y),
      bz = Math.floor(tf.z);
    const chunk = chunks.get(worldToChunk(bx), worldToChunk(bz));
    if (chunk) {
      const block = chunk.getBlock(worldToLocal(bx), by, worldToLocal(bz));
      if (isFluid(block)) {
        vel.dy *= 0.5;
        groundedMap.set(entity, false);
        sweepAxis(entity, tf, vel, col, hw, 0, vel.dx * dt, chunks);
        tf.y += vel.dy * dt;
        sweepAxis(entity, tf, vel, col, hw, 2, vel.dz * dt, chunks);
        return;
      }
    }
  }

  groundedMap.set(entity, false);

  sweepAxis(entity, tf, vel, col, hw, 0, vel.dx * dt, chunks);
  sweepAxis(entity, tf, vel, col, hw, 1, vel.dy * dt, chunks);
  sweepAxis(entity, tf, vel, col, hw, 2, vel.dz * dt, chunks);

  // Sneak edge prevention
  const grounded = groundedMap.get(entity) ?? false;
  if (grounded && inputState.crouch && playerTags.has(entity)) {
    sneakClamp(tf, hw, chunks);
  }

  // Item drop ground friction
  if (itemDrops.has(entity) && groundedMap.get(entity)) {
    vel.dx *= 0.8;
    vel.dz *= 0.8;
    if (Math.abs(vel.dy) < 0.1) vel.dy = 0;
  }
}

function sneakClamp(
  tf: { x: number; y: number; z: number },
  hw: number,
  chunks: ChunkManager,
): void {
  const by = Math.floor(tf.y) - 1;
  if (by < 0) return;
  const margin = 0.01;
  if (!hasSolidBelow(tf.x - hw, by, tf.z, chunks)) tf.x = Math.floor(tf.x - hw) + 1 + hw + margin;
  if (!hasSolidBelow(tf.x + hw, by, tf.z, chunks)) tf.x = Math.floor(tf.x + hw) - hw - margin;
  if (!hasSolidBelow(tf.x, by, tf.z - hw, chunks)) tf.z = Math.floor(tf.z - hw) + 1 + hw + margin;
  if (!hasSolidBelow(tf.x, by, tf.z + hw, chunks)) tf.z = Math.floor(tf.z + hw) - hw - margin;
}

function hasSolidBelow(wx: number, by: number, wz: number, chunks: ChunkManager): boolean {
  return isBlockSolid(Math.floor(wx), by, Math.floor(wz), chunks);
}

function sweepAxis(
  entity: number,
  tf: { x: number; y: number; z: number },
  vel: { dx: number; dy: number; dz: number },
  col: { width: number; height: number; depth: number },
  hw: number,
  axis: number,
  delta: number,
  chunks: ChunkManager,
): void {
  const prev = axisGet(tf, axis);
  axisSet(tf, axis, prev + delta);
  if (overlapsWorld(tf, col.height, hw, chunks)) {
    if (axis === 1 && delta < 0) {
      groundedMap.set(entity, true);
      axisSet(tf, 1, Math.floor(prev) + 0.001);
    } else {
      axisSet(tf, axis, prev);
    }
    velSet(vel, axis, 0);
  }
}

function axisGet(tf: { x: number; y: number; z: number }, axis: number): number {
  if (axis === 0) return tf.x;
  if (axis === 1) return tf.y;
  return tf.z;
}

function axisSet(tf: { x: number; y: number; z: number }, axis: number, v: number): void {
  if (axis === 0) tf.x = v;
  else if (axis === 1) tf.y = v;
  else tf.z = v;
}

function velSet(vel: { dx: number; dy: number; dz: number }, axis: number, v: number): void {
  if (axis === 0) vel.dx = v;
  else if (axis === 1) vel.dy = v;
  else vel.dz = v;
}

function overlapsWorld(
  tf: { x: number; y: number; z: number },
  height: number,
  hw: number,
  chunks: ChunkManager,
): boolean {
  const x0 = Math.floor(tf.x - hw),
    x1 = Math.floor(tf.x + hw - 0.001);
  const y0 = Math.floor(tf.y),
    y1 = Math.floor(tf.y + height - 0.001);
  const z0 = Math.floor(tf.z - hw),
    z1 = Math.floor(tf.z + hw - 0.001);
  for (let bx = x0; bx <= x1; bx++)
    for (let by = y0; by <= y1; by++)
      for (let bz = z0; bz <= z1; bz++) if (isBlockSolid(bx, by, bz, chunks)) return true;
  return false;
}

function isBlockSolid(wx: number, wy: number, wz: number, chunks: ChunkManager): boolean {
  if (wy < 0 || wy >= 64) return wy < 0;
  const chunk = chunks.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return false;
  return isSolid(chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz)) as BlockType);
}
