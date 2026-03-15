import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { REACH_DISTANCE } from '../../core/utils/constants';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { isSolid, getBlockDef } from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';
import { transforms } from '../components/transform';
import { colliders } from '../components/collider';
import { playerTags } from '../components/playerTag';
import { inventories } from '../components/inventory';
import { getToolDef, getEffectiveCategory, isToolItem } from './toolDefs';
import { queueDurabilityCost } from './durabilitySystem';

const HOTBAR_OFFSET = 27;
const BASE_BREAK_MULT = 2.5;

export interface RayHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

// ── Module state ────────────────────────────────────────────────────────────
let breakTarget: RayHit | null = null;
let breakProgress = 0;
let currentLookTarget: RayHit | null = null;

// ── Place event queue (filled by DOM events, drained by ECS tick) ────────
const placeQueue: boolean[] = [];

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

// ── Getters for input (avoid circular dep on inputState) ────────────────
let attackHeld = false;
let activeHotbarSlot = 0;

export function setAttackHeld(v: boolean): void {
  attackHeld = v;
}
export function setActiveHotbarSlot(v: number): void {
  activeHotbarSlot = v;
}

// ── System factory ──────────────────────────────────────────────────────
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

// ── Main tick ───────────────────────────────────────────────────────────
function tick(
  dt: number,
  player: { entity: number; tf: PlayerTf },
  chunks: ChunkManager,
  bus: EventBus,
): void {
  const eye = { x: player.tf.x, y: player.tf.y + 1.6, z: player.tf.z };
  const hit = ddaRaycast(eye, player.tf.rx, player.tf.ry, chunks);
  currentLookTarget = hit;

  // Breaking
  if (attackHeld) {
    tickBreaking(dt, hit, chunks, bus);
  } else {
    breakTarget = null;
    breakProgress = 0;
  }

  // Placing — drain all queued place events
  while (placeQueue.length > 0) {
    placeQueue.pop();
    if (!hit) continue;
    // Right-click on crafting table opens UI instead of placing
    if (readBlock(hit.x, hit.y, hit.z, chunks) === BlockType.CRAFTING_TABLE) {
      bus.emit('OpenCraftingTable', {});
    } else {
      tryPlace(hit, player, chunks, bus);
    }
  }
}

// ── Breaking ────────────────────────────────────────────────────────────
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
  if (hardness === 0) {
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

// ── Placing ─────────────────────────────────────────────────────────────
function tryPlace(
  hit: RayHit,
  player: { entity: number; tf: PlayerTf },
  chunks: ChunkManager,
  bus: EventBus,
): void {
  const px = hit.x + hit.nx;
  const py = hit.y + hit.ny;
  const pz = hit.z + hit.nz;

  // Don't place inside player
  const col = colliders.get(player.entity);
  if (col && overlapsAABB(px, py, pz, player.tf, col)) return;

  // Get the block from hotbar
  const inv = inventories.get(player.entity);
  if (!inv) return;
  const slotIdx = HOTBAR_OFFSET + activeHotbarSlot;
  const slot = inv.slots[slotIdx];
  if (!slot || slot.count <= 0) return;
  if (!isPlaceableBlock(slot.type)) return;

  // Place it
  writeBlock(px, py, pz, slot.type as BlockType, chunks);
  slot.count -= 1;
  if (slot.count <= 0) inv.slots[slotIdx] = null;
  bus.emit('BlockPlaced', { x: px, y: py, z: pz });
}

function isPlaceableBlock(type: number): boolean {
  if (type === BlockType.AIR) return false;
  if (isToolItem(type)) return false;
  if (type >= 70) return false;
  return isSolid(type as BlockType) || getBlockDef(type as BlockType) !== undefined;
}

// ── Helpers ─────────────────────────────────────────────────────────────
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
  if (ps.length > 0) queueDurabilityCost(ps[0], HOTBAR_OFFSET + activeHotbarSlot, 1);
}

function rayDir(pitch: number, yaw: number): [number, number, number] {
  return [Math.cos(pitch) * -Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * -Math.cos(yaw)];
}

function ddaRaycast(
  eye: { x: number; y: number; z: number },
  pitch: number,
  yaw: number,
  chunks: ChunkManager,
): RayHit | null {
  const [dx, dy, dz] = rayDir(pitch, yaw);
  let x = Math.floor(eye.x),
    y = Math.floor(eye.y),
    z = Math.floor(eye.z);
  const sx = dx > 0 ? 1 : -1,
    sy = dy > 0 ? 1 : -1,
    sz = dz > 0 ? 1 : -1;
  const tdx = Math.abs(1 / (dx || 1e-10)),
    tdy = Math.abs(1 / (dy || 1e-10)),
    tdz = Math.abs(1 / (dz || 1e-10));
  let tx = (sx > 0 ? x + 1 - eye.x : eye.x - x) * tdx;
  let ty = (sy > 0 ? y + 1 - eye.y : eye.y - y) * tdy;
  let tz = (sz > 0 ? z + 1 - eye.z : eye.z - z) * tdz;
  let nx = 0,
    ny = 0,
    nz = 0,
    dist = 0;
  while (dist < REACH_DISTANCE) {
    if (isSolid(readBlock(x, y, z, chunks))) return { x, y, z, nx, ny, nz };
    if (tx < ty && tx < tz) {
      x += sx;
      dist = tx;
      tx += tdx;
      nx = -sx;
      ny = 0;
      nz = 0;
    } else if (ty < tz) {
      y += sy;
      dist = ty;
      ty += tdy;
      nx = 0;
      ny = -sy;
      nz = 0;
    } else {
      z += sz;
      dist = tz;
      tz += tdz;
      nx = 0;
      ny = 0;
      nz = -sz;
    }
  }
  return null;
}

function readBlock(wx: number, wy: number, wz: number, cm: ChunkManager): BlockType {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

function writeBlock(wx: number, wy: number, wz: number, b: BlockType, cm: ChunkManager): void {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), b);
}
