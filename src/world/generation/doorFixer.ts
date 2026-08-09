/**
 * Post-generation pass: detect ladder blocks placed by structures
 * and assign correct rotation metadata based on adjacent solid walls.
 *
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isSolid } from '../block/blockRegistry';
import { Chunk } from '../chunk/chunk';
import { setBlockRotation } from '../block/blockMeta';

function getBlockSafe(chunk: Chunk, x: number, y: number, z: number): BlockType {
  if (x < 0 || x >= CHUNK_WIDTH || z < 0 || z >= CHUNK_DEPTH || y < 0 || y >= CHUNK_HEIGHT)
    return BlockType.AIR;
  return chunk.getBlock(x, y, z);
}

/**
 * Detect ladder rotation: the ladder faces away from the wall it's attached to.
 * rot 0 = ladder on -Z wall → faces +Z
 * rot 1 = ladder on +X wall → faces -X (after rotation)
 * rot 2 = ladder on +Z wall → faces -Z
 * rot 3 = ladder on -X wall → faces +X
 */
function detectLadderRotation(chunk: Chunk, x: number, y: number, z: number): number {
  // Check which adjacent block is solid — ladder is attached to that wall
  if (isSolid(getBlockSafe(chunk, x, y, z - 1))) return 0; // wall at -Z → faces +Z
  if (isSolid(getBlockSafe(chunk, x + 1, y, z))) return 1; // wall at +X → faces -X
  if (isSolid(getBlockSafe(chunk, x, y, z + 1))) return 2; // wall at +Z → faces -Z
  if (isSolid(getBlockSafe(chunk, x - 1, y, z))) return 3; // wall at -X → faces +X
  return 0;
}

/**
 * Scan the chunk for ladders placed by structures and assign
 * rotation metadata based on surrounding walls.
 */
export function fixDoorRotations(chunk: Chunk): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      for (let y = 1; y < CHUNK_HEIGHT - 1; y++) {
        const block = chunk.getBlock(x, y, z);
        if (block === BlockType.LADDER) {
          setBlockRotation(chunk, x, y, z, detectLadderRotation(chunk, x, y, z));
        }
      }
    }
  }
}
