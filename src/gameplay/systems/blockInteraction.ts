import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { isSolid, getBlockDef, isFluid, isBed } from '../../world/block/blockRegistry';
import { isDoor, isClosedDoor, breakDoorPartner, toggleDoor, tryPlaceDoor } from './doorHelpers';
import { tryPlaceBed, breakBedPartner, interactBed } from './bedHelpers';
import {
  overlapsAABB,
  blockHardness,
  miningSpeedFor,
  consumeDurability,
  isCreative,
} from './blockInteractionHelpers';
import { BlockType } from '../../world/block/blockType';
import { transforms } from '../components/transform';
import { colliders } from '../components/collider';
import { playerTags } from '../components/playerTag';
import { inventories } from '../components/inventory';
import { isToolItem } from './toolDefs';
import { ddaRaycast, readBlock, writeBlock, writeMeta, type RayHit } from './blockRaycast';
import { inputState } from '../components/inputState';
import { isStair } from '../../world/meshing/customBlockMesher';
import { yawToRotation } from './doorHelpers';

export type { RayHit } from './blockRaycast';
const HOTBAR_OFFSET = 27,
  BASE_BREAK_MULT = 1.2;
let breakTarget: RayHit | null = null,
  breakProgress = 0,
  currentLookTarget: RayHit | null = null;
const placeQueue: boolean[] = [];
let attackHeld = false,
  activeHotbarSlot = 0;

export function requestPlace(): void {
  placeQueue.push(true);
}
export function getBreakProgress(): number {
  return breakProgress;
}
export function getBreakTarget(): RayHit | null {
  return breakTarget;
}
export function getLookTarget(): RayHit | null {
  return currentLookTarget;
}
export function setAttackHeld(v: boolean): void {
  attackHeld = v;
}
export function setActiveHotbarSlot(v: number): void {
  activeHotbarSlot = v;
}

export function createBlockInteractionSystem(chunks: ChunkManager, bus: EventBus): System {
  return {
    name: 'blockInteraction',
    update(dt: number): void {
      const player = getPlayer();
      if (!player) return;
      tick(dt, player, chunks, bus);
    },
  };
}

function tick(
  dt: number,
  player: { entity: number; tf: PlayerTf },
  chunks: ChunkManager,
  bus: EventBus,
): void {
  const eyeH = inputState.crouch ? 1.3 : 1.6;
  const eye = { x: player.tf.x, y: player.tf.y + eyeH, z: player.tf.z };
  const hit = ddaRaycast(eye, player.tf.rx, player.tf.ry, chunks);
  currentLookTarget = hit;
  if (attackHeld) {
    tickBreaking(dt, hit, chunks, bus);
  } else {
    breakTarget = null;
    breakProgress = 0;
  }
  processPlaceQueue(hit, player, chunks, bus);
}

function processPlaceQueue(
  hit: RayHit | null,
  player: { entity: number; tf: PlayerTf },
  chunks: ChunkManager,
  bus: EventBus,
): void {
  while (placeQueue.length > 0) {
    placeQueue.pop();
    if (!hit) continue;
    const clicked = readBlock(hit.x, hit.y, hit.z, chunks);
    if (clicked === BlockType.CRAFTING_TABLE) {
      bus.emit('OpenCraftingTable', {});
    } else if (clicked === BlockType.CHEST) {
      bus.emit('OpenChest', { x: hit.x, y: hit.y, z: hit.z });
    } else if (clicked === BlockType.FURNACE || clicked === BlockType.FURNACE_LIT) {
      bus.emit('OpenFurnace', { x: hit.x, y: hit.y, z: hit.z });
    } else if (isBed(clicked)) {
      interactBed(hit.x, hit.y, hit.z, bus);
    } else if (isDoor(clicked)) {
      toggleDoor(hit.x, hit.y, hit.z, clicked, chunks, bus);
    } else {
      tryPlace(hit, player, chunks, bus);
    }
  }
}

function tickBreaking(dt: number, hit: RayHit | null, chunks: ChunkManager, bus: EventBus): void {
  if (!hit) {
    breakTarget = null;
    breakProgress = 0;
    return;
  }
  if (!sameBlock(breakTarget, hit)) {
    breakTarget = hit;
    breakProgress = 0;
  }
  const block = readBlock(hit.x, hit.y, hit.z, chunks);
  const hardness = blockHardness(block);
  if (hardness < 0) return;
  if (hardness === 0 || isCreative()) {
    doBreak(hit, block, chunks, bus);
    return;
  }
  const speed = miningSpeedFor(block, HOTBAR_OFFSET + activeHotbarSlot);
  breakProgress = Math.min(1, breakProgress + dt / ((hardness * BASE_BREAK_MULT) / speed));
  if (breakProgress >= 1) {
    consumeDurability(HOTBAR_OFFSET + activeHotbarSlot);
    doBreak(hit, block, chunks, bus);
  }
}

function doBreak(hit: RayHit, block: BlockType, chunks: ChunkManager, bus: EventBus): void {
  writeBlock(hit.x, hit.y, hit.z, BlockType.AIR, chunks);
  if (isDoor(block)) breakDoorPartner(hit.x, hit.y, hit.z, chunks);
  if (isBed(block)) breakBedPartner(hit.x, hit.y, hit.z, block, chunks);
  bus.emit('BlockBroken', { x: hit.x, y: hit.y, z: hit.z, blockType: block });
  breakTarget = null;
  breakProgress = 0;
}

function tryPlace(
  hit: RayHit,
  player: { entity: number; tf: PlayerTf },
  chunks: ChunkManager,
  bus: EventBus,
): void {
  const px = hit.x + hit.nx,
    py = hit.y + hit.ny,
    pz = hit.z + hit.nz;
  const col = colliders.get(player.entity);
  if (col && overlapsAABB(px, py, pz, player.tf, col)) return;
  const inv = inventories.get(player.entity);
  if (!inv) return;
  const slotIdx = HOTBAR_OFFSET + activeHotbarSlot;
  const slot = inv.slots[slotIdx];
  if (!slot || slot.count <= 0 || !isPlaceableBlock(slot.type)) return;
  if (!placeBlock(px, py, pz, slot.type as BlockType, player, chunks)) return;
  if (!playerTags.get(player.entity)?.creative) {
    slot.count -= 1;
    if (slot.count <= 0) inv.slots[slotIdx] = null;
  }
  bus.emit('BlockPlaced', { x: px, y: py, z: pz, blockType: slot.type });
}

function placeBlock(
  px: number,
  py: number,
  pz: number,
  type: BlockType,
  player: { entity: number; tf: PlayerTf },
  chunks: ChunkManager,
): boolean {
  if (type === BlockType.LADDER && !hasAdjacentSolid(px, py, pz, chunks)) return false;
  if (type === BlockType.BED_HEAD) return tryPlaceBed(px, py, pz, player, chunks, overlapsAABB);
  if (isClosedDoor(type)) return tryPlaceDoor(px, py, pz, type, player, chunks, overlapsAABB);
  writeBlock(px, py, pz, type, chunks);
  if (isStair(type)) writeMeta(px, py, pz, yawToRotation(player.tf.ry), chunks);
  return true;
}

const NON_PLACEABLE = new Set([
  BlockType.STICK,
  BlockType.COAL,
  BlockType.IRON_INGOT,
  BlockType.GOLD_INGOT,
  BlockType.DIAMOND,
]);
function isPlaceableBlock(type: number): boolean {
  if (type === BlockType.AIR || isToolItem(type) || NON_PLACEABLE.has(type as BlockType))
    return false;
  return (
    isSolid(type as BlockType) ||
    isFluid(type as BlockType) ||
    getBlockDef(type as BlockType) !== undefined
  );
}
type PlayerTf = { x: number; y: number; z: number; rx: number; ry: number; rz: number };
function getPlayer(): { entity: number; tf: PlayerTf } | null {
  const ps = queryEntities([transforms, playerTags]);
  if (ps.length === 0) return null;
  const tf = transforms.get(ps[0]);
  return tf ? { entity: ps[0], tf } : null;
}
function sameBlock(a: RayHit | null, b: RayHit): boolean {
  return a !== null && a.x === b.x && a.y === b.y && a.z === b.z;
}
function hasAdjacentSolid(px: number, py: number, pz: number, chunks: ChunkManager): boolean {
  return (
    isSolid(readBlock(px - 1, py, pz, chunks)) ||
    isSolid(readBlock(px + 1, py, pz, chunks)) ||
    isSolid(readBlock(px, py, pz - 1, chunks)) ||
    isSolid(readBlock(px, py, pz + 1, chunks))
  );
}
