import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { isDoor, isClosedDoor, toggleDoorType } from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';
import { readBlock, writeBlock, writeMeta } from './blockRaycast';
import { colliders } from '../components/collider';

type PlayerRef = { entity: number; tf: { x: number; y: number; z: number; ry?: number } };

/** True for 2-block-tall doors (not trapdoors/fence gates). */
function isFullDoor(id: BlockType): boolean {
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
  if (isFullDoor(above)) writeBlock(x, y + 1, z, BlockType.AIR, chunks);
  else if (isFullDoor(below)) writeBlock(x, y - 1, z, BlockType.AIR, chunks);
}

/** Toggle a door/trapdoor/fence gate, updating both halves for full doors. */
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
  bus.emit('BlockPlaced', { x, y, z, blockType: toggled });

  if (isFullDoor(block)) {
    const above = readBlock(x, y + 1, z, chunks);
    const below = readBlock(x, y - 1, z, chunks);
    if (isFullDoor(above)) {
      writeBlock(x, y + 1, z, toggleDoorType(above), chunks);
      bus.emit('BlockPlaced', { x, y: y + 1, z, blockType: toggleDoorType(above) });
    }
    if (isFullDoor(below)) {
      writeBlock(x, y - 1, z, toggleDoorType(below), chunks);
      bus.emit('BlockPlaced', { x, y: y - 1, z, blockType: toggleDoorType(below) });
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
