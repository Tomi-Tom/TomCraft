import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { isDoor, isClosedDoor, toggleDoorType } from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';
import { readBlock, writeBlock, writeMeta } from './blockRaycast';
import { colliders } from '../components/collider';

type PlayerRef = { entity: number; tf: { x: number; y: number; z: number; ry?: number } };

/** True for 2-block-tall doors (not trapdoors/fence gates). */
export function isFullDoor(id: BlockType): boolean {
  return (
    id === BlockType.DOOR_OAK ||
    id === BlockType.DOOR_OAK_OPEN ||
    id === BlockType.DOOR_BIRCH ||
    id === BlockType.DOOR_BIRCH_OPEN ||
    id === BlockType.DOOR_SPRUCE ||
    id === BlockType.DOOR_SPRUCE_OPEN ||
    id === BlockType.IRON_DOOR ||
    id === BlockType.IRON_DOOR_OPEN
  );
}

/** Remove the other half of a 2-block door when one half is broken. */
export function breakDoorPartner(x: number, y: number, z: number, chunks: ChunkManager): void {
  const above = readBlock(x, y + 1, z, chunks);
  const below = readBlock(x, y - 1, z, chunks);
  if (isFullDoor(above)) {
    writeBlock(x, y + 1, z, BlockType.AIR, chunks);
  } else if (isFullDoor(below)) {
    writeBlock(x, y - 1, z, BlockType.AIR, chunks);
  }
}

/**
 * Toggle a door open/closed. Updates both halves and emits events
 * so the chunk is remeshed and collision updated.
 */
export function toggleDoor(
  x: number,
  y: number,
  z: number,
  block: BlockType,
  chunks: ChunkManager,
  bus: EventBus,
): void {
  const toggled = toggleDoorType(block);
  // Update the clicked block
  writeBlock(x, y, z, toggled, chunks);
  bus.emit('BlockPlaced', { x, y, z, blockType: toggled });

  // Update the partner half
  if (isFullDoor(block)) {
    for (const dy of [1, -1]) {
      const partner = readBlock(x, y + dy, z, chunks);
      if (!isFullDoor(partner)) continue;
      const partnerToggled = toggleDoorType(partner);
      writeBlock(x, y + dy, z, partnerToggled, chunks);
      bus.emit('BlockPlaced', { x, y: y + dy, z, blockType: partnerToggled });
    }
  }

  bus.emit('DoorToggled', { open: !isClosedDoor(toggled) });
}

/** Convert player yaw (radians) to door rotation (0-3). */
export function yawToRotation(yaw: number): number {
  const deg = ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
  if (deg >= 315 || deg < 45) return 0;
  if (deg >= 45 && deg < 135) return 1;
  if (deg >= 135 && deg < 225) return 2;
  return 3;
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
  // Need AIR above for the top half
  const above = readBlock(px, py + 1, pz, chunks);
  if (above !== BlockType.AIR) return false;

  // Don't place if player overlaps the top half
  const col = colliders.get(player.entity);
  if (col && overlapsAABB(px, py + 1, pz, player.tf, col)) return false;

  // Calculate rotation from player facing direction
  const rot = yawToRotation(player.tf.ry ?? 0);

  // Place both halves with same type and rotation
  writeBlock(px, py, pz, block, chunks);
  writeBlock(px, py + 1, pz, block, chunks);
  writeMeta(px, py, pz, rot, chunks);
  writeMeta(px, py + 1, pz, rot, chunks);
  return true;
}

export { isDoor, isClosedDoor };
