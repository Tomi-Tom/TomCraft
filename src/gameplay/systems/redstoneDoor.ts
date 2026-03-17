import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { BlockType } from '../../world/block/blockType';
import { readWorldBlock, writeWorldBlock } from './redstoneHelpers';

const DOOR_OPEN_MAP: Partial<Record<BlockType, BlockType>> = {
  [BlockType.DOOR_OAK]: BlockType.DOOR_OAK_OPEN,
  [BlockType.DOOR_BIRCH]: BlockType.DOOR_BIRCH_OPEN,
  [BlockType.DOOR_SPRUCE]: BlockType.DOOR_SPRUCE_OPEN,
  [BlockType.IRON_DOOR]: BlockType.IRON_DOOR_OPEN,
  [BlockType.TRAPDOOR_OAK]: BlockType.TRAPDOOR_OAK_OPEN,
  [BlockType.FENCE_GATE_OAK]: BlockType.FENCE_GATE_OAK_OPEN,
};

const DOOR_CLOSE_MAP: Partial<Record<BlockType, BlockType>> = {
  [BlockType.DOOR_OAK_OPEN]: BlockType.DOOR_OAK,
  [BlockType.DOOR_BIRCH_OPEN]: BlockType.DOOR_BIRCH,
  [BlockType.DOOR_SPRUCE_OPEN]: BlockType.DOOR_SPRUCE,
  [BlockType.IRON_DOOR_OPEN]: BlockType.IRON_DOOR,
  [BlockType.TRAPDOOR_OAK_OPEN]: BlockType.TRAPDOOR_OAK,
  [BlockType.FENCE_GATE_OAK_OPEN]: BlockType.FENCE_GATE_OAK,
};

function isDoorHalf(bt: BlockType): boolean {
  return bt in DOOR_OPEN_MAP || bt in DOOR_CLOSE_MAP;
}

function applyDoorState(
  x: number,
  y: number,
  z: number,
  to: BlockType,
  chunks: ChunkManager,
  bus: EventBus,
): void {
  writeWorldBlock(x, y, z, to, chunks);
  if (isDoorHalf(readWorldBlock(x, y + 1, z, chunks))) writeWorldBlock(x, y + 1, z, to, chunks);
  if (isDoorHalf(readWorldBlock(x, y - 1, z, chunks))) writeWorldBlock(x, y - 1, z, to, chunks);
  bus.emit('DoorToggled', { open: to in DOOR_CLOSE_MAP });
  bus.emit('BlockPlaced', { x, y, z, blockType: to });
}

/** Open door/trapdoor/fence-gate on power; close when power drops. */
export function updateRedstoneDoor(
  x: number,
  y: number,
  z: number,
  powered: boolean,
  chunks: ChunkManager,
  bus: EventBus,
): void {
  const bt = readWorldBlock(x, y, z, chunks);
  const openVariant = DOOR_OPEN_MAP[bt];
  const closeVariant = DOOR_CLOSE_MAP[bt];
  if (powered && openVariant !== undefined) {
    applyDoorState(x, y, z, openVariant, chunks, bus);
  } else if (!powered && closeVariant !== undefined) {
    applyDoorState(x, y, z, closeVariant, chunks, bus);
  }
}
