import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { isDoor, isClosedDoor, toggleDoorType } from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';
import { readBlock, writeBlock, writeMeta } from './blockRaycast';
import { colliders } from '../components/collider';

type PlayerRef = { entity: number; tf: { x: number; y: number; z: number; ry?: number } };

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
  const opening = !isClosedDoor(toggled);
  bus.emit('DoorToggled', { open: opening });
  bus.emit('BlockPlaced', { x, y, z, blockType: toggled });
}

/** Convert player yaw (radians) to door rotation (0-3). */
export function yawToRotation(yaw: number): number {
  const deg = ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
  if (deg >= 315 || deg < 45) return 0; // facing +Z
  if (deg >= 45 && deg < 135) return 1; // facing +X
  if (deg >= 135 && deg < 225) return 2; // facing -Z
  return 3; // facing -X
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
  const rot = yawToRotation(player.tf.ry ?? 0);
  writeBlock(px, py, pz, block, chunks);
  writeBlock(px, py + 1, pz, block, chunks);
  writeMeta(px, py, pz, rot, chunks);
  writeMeta(px, py + 1, pz, rot, chunks);
  return true;
}

export { isDoor, isClosedDoor };
