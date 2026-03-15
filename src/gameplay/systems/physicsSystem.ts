import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { GRAVITY } from '../../core/utils/constants';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { playerTags } from '../components/playerTag';
import { fallingBlocks } from '../components/fallingBlock';

/**
 * Physics system: applies gravity only.
 * Position integration is handled by the collision system
 * which sweeps the AABB per-axis to prevent clipping.
 * Falling blocks have their own physics in fallingBlockSystem.
 */
export function createPhysicsSystem(): System {
  return {
    name: 'physics',
    update(dt: number): void {
      const withCollider = queryEntities([transforms, velocities, colliders]);
      for (const entity of withCollider) {
        // Skip falling blocks - they handle their own physics
        if (fallingBlocks.has(entity)) continue;
        applyGravity(entity, dt);
      }
      // Entities without colliders still need gravity + integration
      const all = queryEntities([transforms, velocities]);
      for (const entity of all) {
        if (colliders.has(entity)) continue;
        // Skip falling blocks
        if (fallingBlocks.has(entity)) continue;
        applyGravity(entity, dt);
        integrateNoCollision(entity, dt);
      }
    },
  };
}

function applyGravity(entity: number, dt: number): void {
  const vel = velocities.get(entity);
  if (!vel) return;
  if (playerTags.get(entity)?.creative) return;
  vel.dy -= GRAVITY * dt;
  // Terminal velocity clamp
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
