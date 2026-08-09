/**
 * @file physicsSystem.ts
 * @description Gravity application, ladder state tracking, and integration for collider-less entities
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { GRAVITY } from '../../core/utils/constants';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { playerTags } from '../components/playerTag';
import { fallingBlocks } from '../components/fallingBlock';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';

/** Per-entity ladder state, readable by other systems. */
export const onLadderMap = new Map<number, boolean>();

/** Drop a player from the ladder map. Called from EntityDied bus listener so
 *  recycled entity IDs do not silently inherit a stale ladder state. */
export function clearLadderState(entity: number): void {
  onLadderMap.delete(entity);
}

/** Check if a position overlaps a ladder block (feet or body). */
export function isOnLadder(x: number, y: number, z: number, chunks: ChunkManager): boolean {
  const bx = Math.floor(x),
    bz = Math.floor(z);
  const byFeet = Math.floor(y),
    byBody = Math.floor(y + 0.9);
  return blockIsLadder(bx, byFeet, bz, chunks) || blockIsLadder(bx, byBody, bz, chunks);
}

function blockIsLadder(wx: number, wy: number, wz: number, chunks: ChunkManager): boolean {
  if (wy < 0 || wy >= 64) return false;
  const chunk = chunks.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return false;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz)) === BlockType.LADDER;
}

/**
 * Physics system: applies gravity only.
 * Position integration is handled by the collision system
 * which sweeps the AABB per-axis to prevent clipping.
 * Falling blocks have their own physics in fallingBlockSystem.
 */
export function createPhysicsSystem(chunks: ChunkManager): System {
  return {
    name: 'physics',
    update(dt: number): void {
      const withCollider = queryEntities([transforms, velocities, colliders]);
      for (const entity of withCollider) {
        if (fallingBlocks.has(entity)) continue;
        updateLadderState(entity, chunks);
        applyGravity(entity, dt);
      }
      const all = queryEntities([transforms, velocities]);
      for (const entity of all) {
        if (colliders.has(entity)) continue;
        if (fallingBlocks.has(entity)) continue;
        applyGravity(entity, dt);
        integrateNoCollision(entity, dt);
      }
    },
    cleanup(): void {
      onLadderMap.clear();
    },
  };
}

function updateLadderState(entity: number, chunks: ChunkManager): void {
  if (!playerTags.has(entity)) return;
  const tf = transforms.get(entity);
  if (!tf) return;
  onLadderMap.set(entity, isOnLadder(tf.x, tf.y, tf.z, chunks));
}

function applyGravity(entity: number, dt: number): void {
  const vel = velocities.get(entity);
  if (!vel) return;
  if (playerTags.get(entity)?.creative) return;
  if (onLadderMap.get(entity)) {
    vel.dy = 0;
    return;
  }
  vel.dy -= GRAVITY * dt;
  if (vel.dy < -50) vel.dy = -50;
}

function integrateNoCollision(entity: number, dt: number): void {
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!tf || !vel) return;
  tf.x += vel.dx * dt;
  tf.y += vel.dy * dt;
  tf.z += vel.dz * dt;
}
