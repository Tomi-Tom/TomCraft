/**
 * Post-generation pass: detect door and ladder blocks placed by structures
 * and assign correct rotation metadata based on adjacent solid walls.
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isSolid } from '../block/blockRegistry';
import { Chunk } from '../chunk/chunk';
import { setBlockRotation } from '../block/blockMeta';

const FULL_DOORS = new Set<BlockType>([
  BlockType.DOOR_OAK,
  BlockType.DOOR_OAK_OPEN,
  BlockType.DOOR_BIRCH,
  BlockType.DOOR_BIRCH_OPEN,
  BlockType.DOOR_SPRUCE,
  BlockType.DOOR_SPRUCE_OPEN,
  BlockType.IRON_DOOR,
  BlockType.IRON_DOOR_OPEN,
]);

function isWall(block: BlockType): boolean {
  return (
    block === BlockType.COBBLESTONE ||
    block === BlockType.STONE ||
    block === BlockType.STONE_BRICKS ||
    block === BlockType.MOSSY_STONE_BRICKS ||
    block === BlockType.PLANKS_OAK ||
    block === BlockType.PLANKS_BIRCH ||
    block === BlockType.PLANKS_SPRUCE ||
    block === BlockType.WOOD_OAK ||
    block === BlockType.WOOD_BIRCH ||
    block === BlockType.WOOD_SPRUCE ||
    block === BlockType.SANDSTONE ||
    block === BlockType.RED_SANDSTONE ||
    block === BlockType.TERRACOTTA ||
    block === BlockType.WOOL
  );
}

function getBlockSafe(chunk: Chunk, x: number, y: number, z: number): BlockType {
  if (x < 0 || x >= CHUNK_WIDTH || z < 0 || z >= CHUNK_DEPTH || y < 0 || y >= CHUNK_HEIGHT)
    return BlockType.AIR;
  return chunk.getBlock(x, y, z);
}

/**
 * Detect door rotation from adjacent walls.
 * If walls are on +X/-X sides → door faces Z axis (rot 0 or 2).
 * If walls are on +Z/-Z sides → door faces X axis (rot 1 or 3).
 */
function detectRotation(chunk: Chunk, x: number, y: number, z: number): number {
  const px = isWall(getBlockSafe(chunk, x + 1, y, z));
  const nx = isWall(getBlockSafe(chunk, x - 1, y, z));
  const pz = isWall(getBlockSafe(chunk, x, y, z + 1));
  const nz = isWall(getBlockSafe(chunk, x, y, z - 1));

  // Walls on X sides → door spans along X, faces Z
  if (px || nx) {
    // Check which Z side is open (that's where the door faces)
    if (!nz) return 0; // opening toward -Z → facing +Z
    return 2; // opening toward +Z → facing -Z
  }
  // Walls on Z sides → door spans along Z, faces X
  if (pz || nz) {
    if (!nx) return 3; // opening toward -X → facing -X
    return 1; // opening toward +X → facing +X
  }
  return 0;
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
 * Scan the chunk for doors and ladders placed by structures and assign
 * rotation metadata based on surrounding walls.
 */
export function fixDoorRotations(chunk: Chunk): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      for (let y = 1; y < CHUNK_HEIGHT - 1; y++) {
        const block = chunk.getBlock(x, y, z);
        if (FULL_DOORS.has(block)) {
          setBlockRotation(chunk, x, y, z, detectRotation(chunk, x, y, z));
        } else if (block === BlockType.LADDER) {
          setBlockRotation(chunk, x, y, z, detectLadderRotation(chunk, x, y, z));
        }
      }
    }
  }
}
