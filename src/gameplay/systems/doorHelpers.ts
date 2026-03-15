import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { isDoor, isClosedDoor, toggleDoorType } from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';
import { readBlock, writeBlock } from './blockRaycast';
import { colliders } from '../components/collider';

type PlayerRef = { entity: number; tf: { x: number; y: number; z: number } };

/** Remove the other half of a door when one half is broken. */
export function breakDoorPartner(x: number, y: number, z: number, chunks: ChunkManager): void {
  if (isDoor(readBlock(x, y + 1, z, chunks))) {
    writeBlock(x, y + 1, z, BlockType.AIR, chunks);
  } else if (isDoor(readBlock(x, y - 1, z, chunks))) {
    writeBlock(x, y - 1, z, BlockType.AIR, chunks);
  }
}

/** Toggle a door between open and closed, updating both halves. */
export function toggleDoor(
  x: number,
  y: number,
  z: number,
  block: BlockType,
  chunks: ChunkManager,
  bus: EventBus,
): void {
  const toggled = toggleDoorType(block);
  writeBlock(x, y, z, toggled, chunks);
  if (isDoor(readBlock(x, y + 1, z, chunks))) {
    writeBlock(x, y + 1, z, toggled, chunks);
  }
  if (isDoor(readBlock(x, y - 1, z, chunks))) {
    writeBlock(x, y - 1, z, toggled, chunks);
  }
  bus.emit('BlockPlaced', { x, y, z, blockType: toggled });
}

/** Place a 2-block-tall door; returns false if placement is blocked. */
export function tryPlaceDoor(
  px: number,
  py: number,
  pz: number,
  block: BlockType,
  player: PlayerRef,
  chunks: ChunkManager,
  overlapsAABB: (
    bx: number,
    by: number,
    bz: number,
    tf: PlayerRef['tf'],
    col: { width: number; height: number },
  ) => boolean,
): boolean {
  const above = readBlock(px, py + 1, pz, chunks);
  if (above !== BlockType.AIR) return false;
  const col = colliders.get(player.entity);
  if (col && overlapsAABB(px, py + 1, pz, player.tf, col)) return false;
  writeBlock(px, py, pz, block, chunks);
  writeBlock(px, py + 1, pz, block, chunks);
  return true;
}

export { isDoor, isClosedDoor };
