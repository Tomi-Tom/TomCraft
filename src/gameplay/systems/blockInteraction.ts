import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { isSolid, getBlockDef, isFluid } from '../../world/block/blockRegistry';
import { isFlowingBlock } from '../../world/fluid/fluidType';
import { BlockType } from '../../world/block/blockType';
import { transforms } from '../components/transform';
import { colliders } from '../components/collider';
import { playerTags } from '../components/playerTag';
import { inventories } from '../components/inventory';
import { getToolDef, getEffectiveCategory, isToolItem } from './toolDefs';
import { queueDurabilityCost } from './durabilitySystem';
import { ddaRaycast, readBlock, writeBlock, type RayHit } from './blockRaycast';
import { inputState } from '../components/inputState';

export type { RayHit } from './blockRaycast';

const HOTBAR_OFFSET = 27;
const BASE_BREAK_MULT = 1.2;

let breakTarget: RayHit | null = null;
let breakProgress = 0;
let currentLookTarget: RayHit | null = null;
const placeQueue: boolean[] = [];
let attackHeld = false;
let activeHotbarSlot = 0;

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
  while (placeQueue.length > 0) {
    placeQueue.pop();
    if (!hit) continue;
    if (readBlock(hit.x, hit.y, hit.z, chunks) === BlockType.CRAFTING_TABLE) {
      bus.emit('OpenCraftingTable', {});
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

  const creative = isCreative();
  if (hardness === 0 || creative) {
    doBreak(hit, block, chunks, bus);
    return;
  }

  const speed = miningSpeedFor(block);
  breakProgress += dt / ((hardness * BASE_BREAK_MULT) / speed);
  breakProgress = Math.min(1, breakProgress);
  if (breakProgress >= 1) {
    consumeDurability();
    doBreak(hit, block, chunks, bus);
  }
}

function doBreak(hit: RayHit, block: BlockType, chunks: ChunkManager, bus: EventBus): void {
  writeBlock(hit.x, hit.y, hit.z, BlockType.AIR, chunks);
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
  if (!slot || slot.count <= 0) return;
  if (!isPlaceableBlock(slot.type)) return;
  writeBlock(px, py, pz, slot.type as BlockType, chunks);
  if (!playerTags.get(player.entity)?.creative) {
    slot.count -= 1;
    if (slot.count <= 0) inv.slots[slotIdx] = null;
  }
  bus.emit('BlockPlaced', { x: px, y: py, z: pz, blockType: slot.type });
}

function isPlaceableBlock(type: number): boolean {
  if (type === BlockType.AIR) return false;
  if (isToolItem(type)) return false;
  if (isToolItem(type)) return false;
  if (
    type === BlockType.STICK ||
    type === BlockType.COAL ||
    type === BlockType.IRON_INGOT ||
    type === BlockType.GOLD_INGOT ||
    type === BlockType.DIAMOND
  )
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
  if (!tf) return null;
  return { entity: ps[0], tf };
}

function sameBlock(a: RayHit | null, b: RayHit): boolean {
  return a !== null && a.x === b.x && a.y === b.y && a.z === b.z;
}

function overlapsAABB(
  bx: number,
  by: number,
  bz: number,
  tf: { x: number; y: number; z: number },
  col: { width: number; height: number },
): boolean {
  const hw = col.width / 2;
  return (
    tf.x - hw < bx + 1 &&
    tf.x + hw > bx &&
    tf.y < by + 1 &&
    tf.y + col.height > by &&
    tf.z - hw < bz + 1 &&
    tf.z + hw > bz
  );
}

function blockHardness(block: BlockType): number {
  if (block === BlockType.AIR) return -1;
  // Flowing fluids can't be broken (they regenerate) but sources can't either
  if (isFlowingBlock(block)) return -1;
  const def = getBlockDef(block);
  if (!def) return -1;
  if (def.hardness < 0) return -1;
  return def.hardness || 0.1;
}

function miningSpeedFor(block: BlockType): number {
  const ps = queryEntities([transforms, playerTags]);
  if (ps.length === 0) return 1;
  const slot = inventories.get(ps[0])?.slots[HOTBAR_OFFSET + activeHotbarSlot];
  const tool = slot ? getToolDef(slot.type) : null;
  return tool && tool.category === getEffectiveCategory(block) ? tool.miningSpeed : 1;
}

function consumeDurability(): void {
  const ps = queryEntities([transforms, playerTags]);
  if (ps.length === 0) return;
  if (playerTags.get(ps[0])?.creative) return;
  queueDurabilityCost(ps[0], HOTBAR_OFFSET + activeHotbarSlot, 1);
}

function isCreative(): boolean {
  const ps = queryEntities([transforms, playerTags]);
  return ps.length > 0 && playerTags.get(ps[0])?.creative === true;
}
