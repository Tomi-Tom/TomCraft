import type { System } from '../../core/ecs/system';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { playerTags } from '../components/playerTag';
import { groundedMap } from './collisionSystem';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { BlockType } from '../../world/block/blockType';
import { playFootstep, playJump, playLand } from '../../audio/gameSounds';
import { inputState } from '../components/inputState';

let stepTimer = 0;
let wasGrounded = true;
let wasJumping = false;

function blockBelow(cm: ChunkManager, x: number, y: number, z: number): BlockType {
  const bx = Math.floor(x),
    by = Math.floor(y) - 1,
    bz = Math.floor(z);
  if (by < 0) return BlockType.STONE;
  const chunk = cm.get(worldToChunk(bx), worldToChunk(bz));
  if (!chunk) return BlockType.STONE;
  return chunk.getBlock(worldToLocal(bx), by, worldToLocal(bz));
}

function isMoving(): boolean {
  return inputState.forward || inputState.backward || inputState.left || inputState.right;
}

function tickFootsteps(
  dt: number,
  cm: ChunkManager,
  tf: { x: number; y: number; z: number },
  grounded: boolean,
): void {
  if (grounded && isMoving()) {
    const interval = inputState.sprint ? 0.3 : inputState.crouch ? 0.55 : 0.4;
    stepTimer += dt;
    if (stepTimer >= interval) {
      stepTimer -= interval;
      playFootstep(blockBelow(cm, tf.x, tf.y, tf.z));
    }
  } else {
    stepTimer = 0;
  }
}

export function createPlayerSoundSystem(cm: ChunkManager): System {
  return {
    name: 'playerSound',
    update(dt: number): void {
      const entities = queryEntities([transforms, velocities, playerTags]);
      if (entities.length === 0) return;
      const entity = entities[0];
      if (playerTags.get(entity)?.creative) return;
      const tf = transforms.get(entity);
      if (!tf) return;
      const grounded = groundedMap.get(entity) ?? false;
      if (grounded && !wasGrounded) playLand();
      if (inputState.jump && grounded && !wasJumping) playJump();
      tickFootsteps(dt, cm, tf, grounded);
      wasGrounded = grounded;
      wasJumping = inputState.jump;
    },
  };
}
