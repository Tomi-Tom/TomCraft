import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { isBed } from '../../world/block/blockRegistry';
import { isDoor, isClosedDoor, breakDoorPartner, toggleDoor, tryPlaceDoor } from './doorHelpers';
import { tryPlaceBed, breakBedPartner, interactBed } from './bedHelpers';
import {
  overlapsAABB,
  blockHardness,
  miningSpeedFor,
  consumeDurability,
  isCreative,
  isPlaceableBlock,
  hasAdjacentSolid,
} from './blockInteractionHelpers';
import { BlockType } from '../../world/block/blockType';
import { transforms } from '../components/transform';
import { colliders } from '../components/collider';
import { playerTags } from '../components/playerTag';
import { inventories } from '../components/inventory';
import { ddaRaycast, readBlock, writeBlock, writeMeta, type RayHit } from './blockRaycast';
import { inputState } from '../components/inputState';
import { isStair } from '../../world/meshing/customBlockMesher';
import { yawToRotation } from './doorHelpers';
import {
  tryPlantSeed as plantSeed,
  tryUseBow as useBow,
  tryEat as eatItem,
} from './blockInteractionHelpers2';
import { handleClickedBlock, handleHeldItem, showSignText } from './blockInteractionHandlers';
import { tryInteractVillager } from './villagerInteraction';

export type { RayHit } from './blockRaycast';
const HOTBAR_OFFSET = 27,
  BASE_BREAK_MULT = 1.2;
let breakTarget: RayHit | null = null,
  breakProgress = 0,
  currentLookTarget: RayHit | null = null,
  _chunksRef: ChunkManager = null as unknown as ChunkManager;
const placeQueue: boolean[] = [];
let attackHeld = false,
  activeHotbarSlot = 0;

export function requestPlace(): void {
  placeQueue.push(true);
}
export function getBreakProgress(): number {
  return breakProgress;
}
export function isToolEffective(): boolean {
  if (!breakTarget) return false;
  return (
    miningSpeedFor(
      readBlock(breakTarget.x, breakTarget.y, breakTarget.z, _chunksRef),
      HOTBAR_OFFSET + activeHotbarSlot,
    ) > 1
  );
}
export function getBreakTarget(): RayHit | null {
  return breakTarget;
}
export function getLookTarget(): RayHit | null {
  return currentLookTarget;
}
export function getGhostTarget(): { x: number; y: number; z: number } | null {
  const hit = currentLookTarget;
  if (!hit) return null;
  const ps = queryEntities([transforms, playerTags]);
  if (ps.length === 0) return null;
  const inv = inventories.get(ps[0]);
  const slot = inv?.slots[HOTBAR_OFFSET + activeHotbarSlot];
  if (!slot || slot.count <= 0 || !isPlaceableBlock(slot.type)) return null;
  return { x: hit.x + hit.nx, y: hit.y + hit.ny, z: hit.z + hit.nz };
}
export function setAttackHeld(v: boolean): void {
  attackHeld = v;
}
export function setActiveHotbarSlot(v: number): void {
  activeHotbarSlot = v;
}

export function createBlockInteractionSystem(chunks: ChunkManager, bus: EventBus): System {
  _chunksRef = chunks;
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
    if (!hit) {
      eatItem(player.entity, activeHotbarSlot);
      continue;
    }
    handleInteract(hit, player, chunks, bus);
  }
}

function isClickableDoor(clicked: BlockType): boolean {
  return isDoor(clicked) && clicked !== BlockType.IRON_DOOR && clicked !== BlockType.IRON_DOOR_OPEN;
}

function handleInteract(
  hit: RayHit,
  player: { entity: number; tf: PlayerTf },
  chunks: ChunkManager,
  bus: EventBus,
): void {
  if (tryInteractVillager(player.tf, bus)) return;
  const clicked = readBlock(hit.x, hit.y, hit.z, chunks);
  if (handleClickedBlock(clicked, hit, chunks, bus)) return;
  if (isBed(clicked)) {
    interactBed(hit.x, hit.y, hit.z, bus);
    return;
  }
  if (isClickableDoor(clicked)) {
    toggleDoor(hit.x, hit.y, hit.z, clicked, chunks, bus);
    return;
  }
  if (clicked === BlockType.SIGN) {
    showSignText(hit.x, hit.y, hit.z);
    return;
  }
  if (handleHeldItem(hit, player, chunks, activeHotbarSlot)) return;
  const creative = !!playerTags.get(player.entity)?.creative;
  if (plantSeed(hit, player.entity, activeHotbarSlot, chunks, bus, creative)) return;
  if (useBow(player.entity, activeHotbarSlot)) return;
  if (!eatItem(player.entity, activeHotbarSlot)) tryPlace(hit, player, chunks, bus);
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
  if (!placeBlock(px, py, pz, slot.type as BlockType, player, chunks, hit)) return;
  if (!playerTags.get(player.entity)?.creative) {
    slot.count -= 1;
    if (slot.count <= 0) inv.slots[slotIdx] = null;
  }
  bus.emit('BlockPlaced', { x: px, y: py, z: pz, blockType: slot.type });
}

function ladderRotFromNormal(nx: number, nz: number): number {
  if (nz > 0) return 0; // placed on -Z face → ladder faces +Z
  if (nx < 0) return 1; // placed on +X face → ladder faces -X
  if (nz < 0) return 2; // placed on +Z face → ladder faces -Z
  return 3; // placed on -X face → ladder faces +X
}

function placeBlock(
  px: number,
  py: number,
  pz: number,
  type: BlockType,
  player: { entity: number; tf: PlayerTf },
  chunks: ChunkManager,
  hit?: RayHit,
): boolean {
  if (type === BlockType.LADDER) {
    if (!hasAdjacentSolid(px, py, pz, chunks)) return false;
    writeBlock(px, py, pz, type, chunks);
    const rot = hit ? ladderRotFromNormal(hit.nx, hit.nz) : 0;
    writeMeta(px, py, pz, rot, chunks);
    return true;
  }
  if (type === BlockType.BED_HEAD) return tryPlaceBed(px, py, pz, player, chunks, overlapsAABB);
  if (isClosedDoor(type)) return tryPlaceDoor(px, py, pz, type, player, chunks, overlapsAABB);
  writeBlock(px, py, pz, type, chunks);
  if (isStair(type)) writeMeta(px, py, pz, yawToRotation(player.tf.ry), chunks);
  return true;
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
