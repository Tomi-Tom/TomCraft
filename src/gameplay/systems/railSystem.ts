/**
 * @file railSystem.ts
 * @description Rail auto-orientation from neighbors: straight, curve and slope shapes stored in metadata
 * @author Tomi-Tom
 */

// ─── Rail system: auto-orientation based on neighbors ────────────────────────

import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { setRedstoneSignal } from '../../world/block/blockMeta';

// ─── Rail shape constants (stored in metadata bits 2-5) ─────────────────────

export const RailShape = {
  NS: 0,
  EW: 1,
  CURVE_NE: 2,
  CURVE_NW: 3,
  CURVE_SE: 4,
  CURVE_SW: 5,
  SLOPE_N: 6,
  SLOPE_S: 7,
  SLOPE_E: 8,
  SLOPE_W: 9,
} as const;

export function isRailBlock(block: BlockType): boolean {
  return (
    block === BlockType.RAIL ||
    block === BlockType.POWERED_RAIL ||
    block === BlockType.POWERED_RAIL_ON
  );
}

// ─── World helpers ──────────────────────────────────────────────────────────

function readBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  return chunk ? chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz)) : BlockType.AIR;
}

function setRailShape(cm: ChunkManager, wx: number, wy: number, wz: number, shape: number): void {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  setRedstoneSignal(chunk, worldToLocal(wx), wy, worldToLocal(wz), shape);
}

function isSolid(block: BlockType): boolean {
  return block !== BlockType.AIR && !isRailBlock(block);
}

// ─── Neighbor detection ─────────────────────────────────────────────────────

interface RailNeighbors {
  north: boolean; // -z
  south: boolean; // +z
  east: boolean; // +x
  west: boolean; // -x
  slopeN: boolean;
  slopeS: boolean;
  slopeE: boolean;
  slopeW: boolean;
}

function detectNeighbors(x: number, y: number, z: number, cm: ChunkManager): RailNeighbors {
  const n: RailNeighbors = {
    north: false,
    south: false,
    east: false,
    west: false,
    slopeN: false,
    slopeS: false,
    slopeE: false,
    slopeW: false,
  };
  // Same-level neighbors
  n.north = isRailBlock(readBlock(cm, x, y, z - 1));
  n.south = isRailBlock(readBlock(cm, x, y, z + 1));
  n.east = isRailBlock(readBlock(cm, x + 1, y, z));
  n.west = isRailBlock(readBlock(cm, x - 1, y, z));
  // Slope: rail one level up with solid block at same level
  if (
    !n.north &&
    isSolid(readBlock(cm, x, y, z - 1)) &&
    isRailBlock(readBlock(cm, x, y + 1, z - 1))
  )
    n.slopeN = true;
  if (
    !n.south &&
    isSolid(readBlock(cm, x, y, z + 1)) &&
    isRailBlock(readBlock(cm, x, y + 1, z + 1))
  )
    n.slopeS = true;
  if (!n.east && isSolid(readBlock(cm, x + 1, y, z)) && isRailBlock(readBlock(cm, x + 1, y + 1, z)))
    n.slopeE = true;
  if (!n.west && isSolid(readBlock(cm, x - 1, y, z)) && isRailBlock(readBlock(cm, x - 1, y + 1, z)))
    n.slopeW = true;
  // Downhill: rail one level down
  if (!n.north && isRailBlock(readBlock(cm, x, y - 1, z - 1))) n.north = true;
  if (!n.south && isRailBlock(readBlock(cm, x, y - 1, z + 1))) n.south = true;
  if (!n.east && isRailBlock(readBlock(cm, x + 1, y - 1, z))) n.east = true;
  if (!n.west && isRailBlock(readBlock(cm, x - 1, y - 1, z))) n.west = true;
  return n;
}

// ─── Orientation computation ────────────────────────────────────────────────

function computeShape(n: RailNeighbors, canCurve: boolean): number {
  if (n.slopeN) return RailShape.SLOPE_N;
  if (n.slopeS) return RailShape.SLOPE_S;
  if (n.slopeE) return RailShape.SLOPE_E;
  if (n.slopeW) return RailShape.SLOPE_W;

  const hasN = n.north || n.slopeN;
  const hasS = n.south || n.slopeS;
  const hasE = n.east || n.slopeE;
  const hasW = n.west || n.slopeW;

  if (canCurve) {
    if (hasN && hasE && !hasS && !hasW) return RailShape.CURVE_NE;
    if (hasN && hasW && !hasS && !hasE) return RailShape.CURVE_NW;
    if (hasS && hasE && !hasN && !hasW) return RailShape.CURVE_SE;
    if (hasS && hasW && !hasN && !hasE) return RailShape.CURVE_SW;
  }

  if ((hasE || hasW) && !hasN && !hasS) return RailShape.EW;
  return RailShape.NS;
}

/** Orient a rail block based on its neighbors. Also re-orients adjacent rails. */
export function orientRail(x: number, y: number, z: number, cm: ChunkManager): void {
  const block = readBlock(cm, x, y, z);
  if (!isRailBlock(block)) return;

  const canCurve = block === BlockType.RAIL;
  const neighbors = detectNeighbors(x, y, z, cm);
  const shape = computeShape(neighbors, canCurve);
  setRailShape(cm, x, y, z, shape);

  // Re-orient direct neighbors (non-recursive — only 1 level)
  const dirs = [
    [0, -1],
    [0, 1],
    [1, 0],
    [-1, 0],
  ] as const;
  for (const [dx, dz] of dirs) {
    const nx = x + dx,
      nz = z + dz;
    const nb = readBlock(cm, nx, y, nz);
    if (!isRailBlock(nb)) continue;
    const nCanCurve = nb === BlockType.RAIL;
    const nn = detectNeighbors(nx, y, nz, cm);
    const ns = computeShape(nn, nCanCurve);
    setRailShape(cm, nx, y, nz, ns);
  }
}
