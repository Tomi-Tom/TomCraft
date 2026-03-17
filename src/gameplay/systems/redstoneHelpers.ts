import { BlockType } from '../../world/block/blockType';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { getRedstoneSignal, setRedstoneSignal } from '../../world/block/blockMeta';

export interface Pos {
  x: number;
  y: number;
  z: number;
}

const WIRE_SET = new Set<BlockType>([BlockType.REDSTONE_DUST]);

const COMPONENT_SET = new Set<BlockType>([
  BlockType.REDSTONE_DUST,
  BlockType.REDSTONE_TORCH,
  BlockType.REDSTONE_TORCH_OFF,
  BlockType.LEVER,
  BlockType.BUTTON_STONE,
  BlockType.BUTTON_WOOD,
  BlockType.PRESSURE_PLATE_STONE,
  BlockType.PRESSURE_PLATE_WOOD,
  BlockType.REPEATER,
  BlockType.REPEATER_ON,
  BlockType.COMPARATOR,
  BlockType.COMPARATOR_ON,
  BlockType.REDSTONE_LAMP,
  BlockType.REDSTONE_LAMP_ON,
  BlockType.PISTON,
  BlockType.STICKY_PISTON,
  BlockType.DISPENSER,
  BlockType.DROPPER,
  BlockType.POWERED_RAIL,
  BlockType.POWERED_RAIL_ON,
  // Doors/trapdoors/gates react to redstone
  BlockType.DOOR_OAK,
  BlockType.DOOR_OAK_OPEN,
  BlockType.DOOR_BIRCH,
  BlockType.DOOR_BIRCH_OPEN,
  BlockType.DOOR_SPRUCE,
  BlockType.DOOR_SPRUCE_OPEN,
  BlockType.IRON_DOOR,
  BlockType.IRON_DOOR_OPEN,
  BlockType.TRAPDOOR_OAK,
  BlockType.TRAPDOOR_OAK_OPEN,
  BlockType.FENCE_GATE_OAK,
  BlockType.FENCE_GATE_OAK_OPEN,
  BlockType.TNT,
]);

export function isRedstoneComponent(block: BlockType): boolean {
  return COMPONENT_SET.has(block);
}

export function isRedstoneWire(block: BlockType): boolean {
  return WIRE_SET.has(block);
}

export function isSignalSource(block: BlockType): boolean {
  return (
    block === BlockType.LEVER ||
    block === BlockType.BUTTON_STONE ||
    block === BlockType.BUTTON_WOOD ||
    block === BlockType.PRESSURE_PLATE_STONE ||
    block === BlockType.PRESSURE_PLATE_WOOD ||
    block === BlockType.REDSTONE_TORCH ||
    block === BlockType.REPEATER_ON ||
    block === BlockType.COMPARATOR_ON
  );
}

const DIRS: Pos[] = [
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
];

export function getAdjacentPositions(x: number, y: number, z: number): Pos[] {
  return DIRS.map((d) => ({ x: x + d.x, y: y + d.y, z: z + d.z }));
}

export function getRedstoneNeighbors(x: number, y: number, z: number, chunks: ChunkManager): Pos[] {
  return getAdjacentPositions(x, y, z).filter((p) => {
    if (p.y < 0 || p.y >= CHUNK_HEIGHT) return false;
    const bt = readWorldBlock(p.x, p.y, p.z, chunks);
    return isRedstoneComponent(bt) || bt === BlockType.AIR;
  });
}

export function readWorldBlock(wx: number, wy: number, wz: number, cm: ChunkManager): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  return chunk ? chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz)) : BlockType.AIR;
}

export function writeWorldBlock(
  wx: number,
  wy: number,
  wz: number,
  b: BlockType,
  cm: ChunkManager,
): void {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (chunk) chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), b);
}

export function getWorldSignal(wx: number, wy: number, wz: number, cm: ChunkManager): number {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return 0;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return 0;
  return getRedstoneSignal(chunk, worldToLocal(wx), wy, worldToLocal(wz));
}

export function setWorldSignal(
  wx: number,
  wy: number,
  wz: number,
  signal: number,
  cm: ChunkManager,
): void {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  setRedstoneSignal(chunk, worldToLocal(wx), wy, worldToLocal(wz), signal);
}
