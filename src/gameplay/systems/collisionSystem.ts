import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { isSolid } from '../../world/block/blockRegistry';
import type { BlockType } from '../../world/block/blockType';
import { healths } from '../components/health';

/** Per-entity highest Y since leaving the ground. */
const fallOriginY = new Map<number, number>();

const FALL_DAMAGE_THRESHOLD = 3;

/** Per-entity grounded state, readable by other systems. */
export const groundedMap = new Map<number, boolean>();

export function createCollisionSystem(
  chunks: ChunkManager,
): System {
  return {
    name: 'collision',
    update(dt: number): void {
      const entities = queryEntities([transforms, velocities, colliders]);
      for (const entity of entities) {
        resolveCollision(entity, dt, chunks);
        checkFallDamage(entity);
      }
    },
  };
}

function resolveCollision(
  entity: number,
  dt: number,
  chunks: ChunkManager,
): void {
  const tf = transforms.get(entity)!;
  const vel = velocities.get(entity)!;
  const col = colliders.get(entity)!;
  const hw = col.width / 2;

  groundedMap.set(entity, false);

  // Sweep each axis independently — move, check, revert if collision
  // This integrates velocity into position with collision
  sweepAxis(entity, tf, vel, col, hw, 0, vel.dx * dt, chunks);
  sweepAxis(entity, tf, vel, col, hw, 1, vel.dy * dt, chunks);
  sweepAxis(entity, tf, vel, col, hw, 2, vel.dz * dt, chunks);
}

function checkFallDamage(entity: number): void {
  const tf = transforms.get(entity)!;
  const grounded = groundedMap.get(entity) ?? false;

  if (!grounded) {
    trackFallOrigin(entity, tf.y);
    return;
  }
  applyFallDamage(entity, tf.y);
}

function trackFallOrigin(entity: number, y: number): void {
  const origin = fallOriginY.get(entity);
  if (origin === undefined || y > origin) {
    fallOriginY.set(entity, y);
  }
}

function applyFallDamage(entity: number, y: number): void {
  const origin = fallOriginY.get(entity);
  fallOriginY.delete(entity);
  if (origin === undefined) return;
  const distance = origin - y;
  const damage = Math.floor(distance - FALL_DAMAGE_THRESHOLD);
  if (damage <= 0) return;
  const hp = healths.get(entity);
  if (!hp) return;
  hp.current = Math.max(0, hp.current - damage);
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
    // Collision: revert position, zero velocity on this axis
    if (axis === 1 && delta < 0) {
      groundedMap.set(entity, true);
      // Snap to block top to prevent floating
      axisSet(tf, 1, Math.floor(prev) + 0.001);
    } else {
      axisSet(tf, axis, prev);
    }
    velSet(vel, axis, 0);
  }
  // No collision: position stays at prev + delta (movement accepted)
}

function axisGet(
  tf: { x: number; y: number; z: number },
  axis: number,
): number {
  if (axis === 0) return tf.x;
  if (axis === 1) return tf.y;
  return tf.z;
}

function axisSet(
  tf: { x: number; y: number; z: number },
  axis: number,
  v: number,
): void {
  if (axis === 0) tf.x = v;
  else if (axis === 1) tf.y = v;
  else tf.z = v;
}

function velSet(
  vel: { dx: number; dy: number; dz: number },
  axis: number,
  v: number,
): void {
  if (axis === 0) vel.dx = v;
  else if (axis === 1) vel.dy = v;
  else vel.dz = v;
}

/** True when the entity AABB at tf overlaps any solid block. */
function overlapsWorld(
  tf: { x: number; y: number; z: number },
  height: number,
  hw: number,
  chunks: ChunkManager,
): boolean {
  const x0 = Math.floor(tf.x - hw);
  const x1 = Math.floor(tf.x + hw - 0.001);
  const y0 = Math.floor(tf.y);
  const y1 = Math.floor(tf.y + height - 0.001);
  const z0 = Math.floor(tf.z - hw);
  const z1 = Math.floor(tf.z + hw - 0.001);

  for (let bx = x0; bx <= x1; bx++) {
    for (let by = y0; by <= y1; by++) {
      for (let bz = z0; bz <= z1; bz++) {
        if (isBlockSolid(bx, by, bz, chunks)) return true;
      }
    }
  }
  return false;
}

function isBlockSolid(
  wx: number,
  wy: number,
  wz: number,
  chunks: ChunkManager,
): boolean {
  if (wy < 0 || wy >= 64) return wy < 0;
  const cx = worldToChunk(wx);
  const cz = worldToChunk(wz);
  const chunk = chunks.get(cx, cz);
  if (!chunk) return false;
  const lx = worldToLocal(wx);
  const lz = worldToLocal(wz);
  return isSolid(chunk.getBlock(lx, wy, lz) as BlockType);
}
