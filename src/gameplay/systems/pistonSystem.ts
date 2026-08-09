/**
 * @file pistonSystem.ts
 * @description Piston extend/retract: push chain scanning, sticky pull, and affected-chunk remesh events
 * @author Tomi-Tom
 */

import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { PISTON_MAX_PUSH } from '../data/redstoneConstants';
import { readWorldBlock, writeWorldBlock } from './redstoneHelpers';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { remeshChunk } from '../../world/chunk/chunkAccess';
import { getBlockRotation } from '../../world/block/blockMeta';

interface Dir {
  dx: number;
  dy: number;
  dz: number;
}

/** Rotation 0=south(+z), 1=west(-x), 2=north(-z), 3=east(+x) */
const ROT_DIRS: Dir[] = [
  { dx: 0, dy: 0, dz: 1 }, // 0 south
  { dx: -1, dy: 0, dz: 0 }, // 1 west
  { dx: 0, dy: 0, dz: -1 }, // 2 north
  { dx: 1, dy: 0, dz: 0 }, // 3 east
];

const IMMOVABLE = new Set<BlockType>([
  BlockType.BEDROCK,
  BlockType.OBSIDIAN,
  BlockType.PISTON_HEAD,
]);

function getPushDir(x: number, y: number, z: number, cm: ChunkManager): Dir {
  const chunk = cm.get(worldToChunk(x), worldToChunk(z));
  if (!chunk) return ROT_DIRS[0];
  const rot = getBlockRotation(chunk, worldToLocal(x), y, worldToLocal(z));
  return ROT_DIRS[rot & 3];
}

function isOutOfBounds(x: number, y: number, z: number, cm: ChunkManager): boolean {
  if (y < 0 || y >= CHUNK_HEIGHT) return true;
  const chunk = cm.get(worldToChunk(x), worldToChunk(z));
  return !chunk;
}

/**
 * Rebuild a chunk the piston just modified.
 *
 * This used to emit a 'ChunkDirty' event that nothing subscribed to, so pushed
 * blocks stayed invisible until some unrelated edit happened to remesh the
 * chunk.
 */
function emitRemesh(cx: number, cz: number, cm: ChunkManager, bus: EventBus): void {
  remeshChunk(cm, bus, cx, cz);
}

function scanPushChain(
  headX: number,
  headY: number,
  headZ: number,
  dir: Dir,
  cm: ChunkManager,
): Array<{ bx: number; by: number; bz: number; type: BlockType }> | null {
  const chain: Array<{ bx: number; by: number; bz: number; type: BlockType }> = [];
  let cx = headX,
    cy = headY,
    cz = headZ;
  for (let i = 0; i < PISTON_MAX_PUSH + 1; i++) {
    if (isOutOfBounds(cx, cy, cz, cm)) return null;
    const block = readWorldBlock(cx, cy, cz, cm);
    if (block === BlockType.AIR) break;
    if (IMMOVABLE.has(block)) return null;
    chain.push({ bx: cx, by: cy, bz: cz, type: block });
    cx += dir.dx;
    cy += dir.dy;
    cz += dir.dz;
  }
  if (chain.length > PISTON_MAX_PUSH) return null;
  if (chain.length > 0) {
    const last = chain[chain.length - 1];
    const dX = last.bx + dir.dx,
      dY = last.by + dir.dy,
      dZ = last.bz + dir.dz;
    if (isOutOfBounds(dX, dY, dZ, cm)) return null;
    if (readWorldBlock(dX, dY, dZ, cm) !== BlockType.AIR) return null;
  }
  return chain;
}

function remeshAffected(chunks: Set<string>, cm: ChunkManager, bus: EventBus): void {
  for (const key of chunks) {
    const [acx, acz] = key.split(',').map(Number);
    emitRemesh(acx, acz, cm, bus);
  }
}

export function tryExtendPiston(
  x: number,
  y: number,
  z: number,
  cm: ChunkManager,
  bus: EventBus,
): boolean {
  const bt = readWorldBlock(x, y, z, cm);
  if (bt !== BlockType.PISTON && bt !== BlockType.STICKY_PISTON) return false;
  const dir = getPushDir(x, y, z, cm);
  const headX = x + dir.dx,
    headY = y + dir.dy,
    headZ = z + dir.dz;
  if (readWorldBlock(headX, headY, headZ, cm) === BlockType.PISTON_HEAD) return false;
  const chain = scanPushChain(headX, headY, headZ, dir, cm);
  if (!chain) return false;
  const affected = new Set<string>();
  for (let i = chain.length - 1; i >= 0; i--) {
    const b = chain[i];
    const nx = b.bx + dir.dx,
      ny = b.by + dir.dy,
      nz = b.bz + dir.dz;
    writeWorldBlock(nx, ny, nz, b.type, cm);
    writeWorldBlock(b.bx, b.by, b.bz, BlockType.AIR, cm);
    affected.add(`${worldToChunk(nx)},${worldToChunk(nz)}`);
    affected.add(`${worldToChunk(b.bx)},${worldToChunk(b.bz)}`);
  }
  writeWorldBlock(headX, headY, headZ, BlockType.PISTON_HEAD, cm);
  affected.add(`${worldToChunk(headX)},${worldToChunk(headZ)}`);
  affected.add(`${worldToChunk(x)},${worldToChunk(z)}`);
  remeshAffected(affected, cm, bus);
  return true;
}

/** Retract a piston at world position (x,y,z). */
export function retractPiston(
  x: number,
  y: number,
  z: number,
  cm: ChunkManager,
  bus: EventBus,
): void {
  const bt = readWorldBlock(x, y, z, cm);
  if (bt !== BlockType.PISTON && bt !== BlockType.STICKY_PISTON) return;
  const isSticky = bt === BlockType.STICKY_PISTON;

  const dir = getPushDir(x, y, z, cm);
  const headX = x + dir.dx,
    headY = y + dir.dy,
    headZ = z + dir.dz;

  // Only retract if head is present
  if (readWorldBlock(headX, headY, headZ, cm) !== BlockType.PISTON_HEAD) return;

  // Remove piston head
  writeWorldBlock(headX, headY, headZ, BlockType.AIR, cm);

  const affectedChunks = new Set<string>();
  affectedChunks.add(`${worldToChunk(headX)},${worldToChunk(headZ)}`);

  // Sticky piston: pull the block beyond the head
  if (isSticky) {
    const pullX = headX + dir.dx,
      pullY = headY + dir.dy,
      pullZ = headZ + dir.dz;
    if (!isOutOfBounds(pullX, pullY, pullZ, cm)) {
      const pullBlock = readWorldBlock(pullX, pullY, pullZ, cm);
      if (pullBlock !== BlockType.AIR && !IMMOVABLE.has(pullBlock)) {
        writeWorldBlock(headX, headY, headZ, pullBlock, cm);
        writeWorldBlock(pullX, pullY, pullZ, BlockType.AIR, cm);
        affectedChunks.add(`${worldToChunk(pullX)},${worldToChunk(pullZ)}`);
      }
    }
  }

  remeshAffected(affectedChunks, cm, bus);
}

/** Called by redstone system when a piston gains or loses power. */
export function onPistonPowerChange(
  x: number,
  y: number,
  z: number,
  powered: boolean,
  cm: ChunkManager,
  bus: EventBus,
): void {
  if (powered) {
    tryExtendPiston(x, y, z, cm, bus);
  } else {
    retractPiston(x, y, z, cm, bus);
  }
}
