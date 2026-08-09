/**
 * @file blockRaycast.ts
 * @description DDA voxel raycast plus world block and rotation-metadata read/write helpers
 * @author Tomi-Tom
 */

import { REACH_DISTANCE } from '../../core/utils/constants';
import { isSolid, isCrossSprite } from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';
import { setBlockRotation, getBlockRotation } from '../../world/block/blockMeta';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';

export interface RayHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

interface DdaState {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  tdx: number;
  tdy: number;
  tdz: number;
  tx: number;
  ty: number;
  tz: number;
}

function rayDir(pitch: number, yaw: number): [number, number, number] {
  return [Math.cos(pitch) * -Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * -Math.cos(yaw)];
}

function initDda(eye: { x: number; y: number; z: number }, pitch: number, yaw: number): DdaState {
  const [dx, dy, dz] = rayDir(pitch, yaw);
  const x = Math.floor(eye.x),
    y = Math.floor(eye.y),
    z = Math.floor(eye.z);
  const sx = dx > 0 ? 1 : -1,
    sy = dy > 0 ? 1 : -1,
    sz = dz > 0 ? 1 : -1;
  const tdx = Math.abs(1 / (dx || 1e-10));
  const tdy = Math.abs(1 / (dy || 1e-10));
  const tdz = Math.abs(1 / (dz || 1e-10));
  return {
    x,
    y,
    z,
    sx,
    sy,
    sz,
    tdx,
    tdy,
    tdz,
    tx: (sx > 0 ? x + 1 - eye.x : eye.x - x) * tdx,
    ty: (sy > 0 ? y + 1 - eye.y : eye.y - y) * tdy,
    tz: (sz > 0 ? z + 1 - eye.z : eye.z - z) * tdz,
  };
}

function stepDda(s: DdaState): { dist: number; nx: number; ny: number; nz: number } {
  if (s.tx < s.ty && s.tx < s.tz) {
    s.x += s.sx;
    const d = s.tx;
    s.tx += s.tdx;
    return { dist: d, nx: -s.sx, ny: 0, nz: 0 };
  } else if (s.ty < s.tz) {
    s.y += s.sy;
    const d = s.ty;
    s.ty += s.tdy;
    return { dist: d, nx: 0, ny: -s.sy, nz: 0 };
  }
  s.z += s.sz;
  const d = s.tz;
  s.tz += s.tdz;
  return { dist: d, nx: 0, ny: 0, nz: -s.sz };
}

export function ddaRaycast(
  eye: { x: number; y: number; z: number },
  pitch: number,
  yaw: number,
  chunks: ChunkManager,
): RayHit | null {
  const s = initDda(eye, pitch, yaw);
  let nx = 0,
    ny = 0,
    nz = 0,
    dist = 0;
  while (dist < REACH_DISTANCE) {
    const b = readBlock(s.x, s.y, s.z, chunks);
    if (isSolid(b) || isCrossSprite(b)) return { x: s.x, y: s.y, z: s.z, nx, ny, nz };
    const step = stepDda(s);
    dist = step.dist;
    nx = step.nx;
    ny = step.ny;
    nz = step.nz;
  }
  return null;
}

export function readBlock(wx: number, wy: number, wz: number, cm: ChunkManager): BlockType {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

export function writeBlock(
  wx: number,
  wy: number,
  wz: number,
  b: BlockType,
  cm: ChunkManager,
): void {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), b);
}

export function writeMeta(wx: number, wy: number, wz: number, rot: number, cm: ChunkManager): void {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  setBlockRotation(chunk, worldToLocal(wx), wy, worldToLocal(wz), rot);
}

export function readMeta(wx: number, wy: number, wz: number, cm: ChunkManager): number {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return 0;
  return getBlockRotation(chunk, worldToLocal(wx), wy, worldToLocal(wz));
}
