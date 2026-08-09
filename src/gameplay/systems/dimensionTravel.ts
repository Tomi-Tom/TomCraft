/**
 * @file dimensionTravel.ts
 * @description Dimension switching: chunk flush/unload, 1:8 Nether XZ remap, and safe arrival altitude
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { ChunkLoaderState } from '../../world/chunkLoader';
import { saveAndUnloadChunk } from '../../world/chunkLoader';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { playerTags } from '../components/playerTag';
import { DimensionId } from '../../world/dimension/dimensionId';
import { CHUNK_HEIGHT } from '../../core/utils/constants';

/**
 * Dimension coordinate remapping.
 *
 * Nether↔Overworld (vanilla): 1 block in the Nether = 8 blocks in the
 * Overworld. Traveling Overworld→Nether divides the player's X/Z by 8, the
 * reverse multiplies by 8.
 *
 * End: vanilla does not scale. The End is a single fixed arena; we always
 * arrive at the central island (world 0,0) and return to the Overworld
 * spawn (also 0,0 here — there is no separate Overworld spawn coord store
 * yet, so MVP returns to origin). Y is remapped to a safe altitude per
 * target dimension (cavern mid-height in the Nether, surface-ish in the
 * Overworld, central-island altitude in the End).
 */
const NETHER_SCALE = 8;
const NETHER_SPAWN_Y = 32;
const OVERWORLD_SPAWN_Y = 64;
const END_SPAWN_Y = 50;
/** Central-island spawn (world coords) for Overworld→End travel. */
const END_SPAWN_XZ = 0;

export interface DimensionTravelContext {
  chunkManager: ChunkManager;
  loader: ChunkLoaderState;
  playerEntity: number;
}

function targetY(dimension: DimensionId): number {
  if (dimension === DimensionId.NETHER) return NETHER_SPAWN_Y;
  if (dimension === DimensionId.END) return END_SPAWN_Y;
  return OVERWORLD_SPAWN_Y;
}

/** Remap XZ coordinates between dimensions. Nether uses 1:8 scaling; End uses
 *  a fixed central-island spawn (no scaling). Same-dimension is identity. */
export function remapXZ(
  from: DimensionId,
  to: DimensionId,
  x: number,
  z: number,
): { x: number; z: number } {
  if (from === DimensionId.OVERWORLD && to === DimensionId.NETHER) {
    return { x: Math.floor(x / NETHER_SCALE), z: Math.floor(z / NETHER_SCALE) };
  }
  if (from === DimensionId.NETHER && to === DimensionId.OVERWORLD) {
    return { x: x * NETHER_SCALE, z: z * NETHER_SCALE };
  }
  // End travel is unscaled: always arrive at the central island (0,0), and
  // return to Overworld origin (MVP — no separate Overworld spawn store yet).
  if (to === DimensionId.END) return { x: END_SPAWN_XZ, z: END_SPAWN_XZ };
  if (from === DimensionId.END) return { x: END_SPAWN_XZ, z: END_SPAWN_XZ };
  return { x, z };
}

/**
 * Save and unload every chunk currently in the ChunkManager. Called before
 * switching dimensions so the old dimension's chunks are persisted and don't
 * leak into the new dimension's view. Mesh teardown is the caller's
 * responsibility (it owns the THREE.Scene — see the render layer).
 */
function unloadAllChunks(ctx: DimensionTravelContext): void {
  const { chunkManager, loader } = ctx;
  for (const chunk of chunkManager.allChunks()) {
    saveAndUnloadChunk(loader, chunkManager, chunk.cx, chunk.cz);
    chunkManager.remove(chunk.cx, chunk.cz);
  }
}

/**
 * Switch the player to a different dimension. Saves and unloads every chunk of
 * the current dimension, flips the loader + playerTag dimension, remaps the
 * player's position (1:8 Nether scaling, safe Y), and zeroes velocity.
 *
 * The caller is responsible for disposing render meshes for the old
 * dimension (the THREE.Scene lives in the render layer, not gameplay).
 * The next `updateWorldChunks` tick generates/loads the target dimension.
 *
 * No-op (returns false) if the player is already in the target dimension or
 * the player has no transform/playerTag.
 */
export function travelToDimension(ctx: DimensionTravelContext, target: DimensionId): boolean {
  const { loader, playerEntity } = ctx;
  const tf = transforms.get(playerEntity);
  const pt = playerTags.get(playerEntity);
  if (!tf || !pt) return false;
  const current = pt.dimension ?? DimensionId.OVERWORLD;
  if (current === target) return false;

  // 1. Flush + unload every chunk of the current dimension.
  unloadAllChunks(ctx);
  // 2. Clear in-flight chunk requests: their completion would insert chunks of
  //    the wrong dimension under the new dimension's loader.
  loader.pending.clear();
  // 3. Flip dimension on loader + player tag.
  loader.currentDimension = target;
  pt.dimension = target;
  // 4. Remap player position (1:8 Nether scaling) and snap to a safe Y.
  const { x, z } = remapXZ(current, target, Math.floor(tf.x), Math.floor(tf.z));
  tf.x = x + 0.5;
  tf.z = z + 0.5;
  tf.y = targetY(target);
  const v = velocities.get(playerEntity);
  if (v) {
    v.dx = 0;
    v.dy = 0;
    v.dz = 0;
  }
  // Clamp Y inside world bounds (Nether cavern, Overworld surface).
  if (tf.y < 1) tf.y = 1;
  if (tf.y > CHUNK_HEIGHT - 2) tf.y = CHUNK_HEIGHT - 2;
  return true;
}
