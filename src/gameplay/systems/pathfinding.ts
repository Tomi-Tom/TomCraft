/**
 * @file pathfinding.ts
 * @description A* voxel pathfinder with binary-heap open set and step-up/step-down neighbor expansion
 * @author Tomi-Tom
 */

import { ChunkManager } from '../../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { isSolid } from '../../world/block/blockRegistry';
import { CHUNK_HEIGHT } from '../../core/utils/constants';

export interface PathNode {
  x: number;
  y: number;
  z: number;
}

// Bumped from 64 → 192 in Phase 1.2.4. The previous value capped mob
// pathfinding to a 64-block radius, leaving distant mobs in infinite wander.
// 192 is comfortably > render distance (16 chunks × 16 = 256, but mobs only
// path inside loaded chunks). The astarLoop iteration cap (maxLength * 10) is
// still the real perf gate.
const DEFAULT_MAX_LENGTH = 192;
const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

interface AStarNode {
  x: number;
  y: number;
  z: number;
  g: number;
  f: number;
  parent: AStarNode | null;
}

function nodeKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function heuristic(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by) + Math.abs(az - bz);
}

function getBlock(chunks: ChunkManager, wx: number, wy: number, wz: number): number {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return 0;
  const chunk = chunks.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return 0;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

function isSolidAt(chunks: ChunkManager, x: number, y: number, z: number): boolean {
  return isSolid(getBlock(chunks, x, y, z));
}

function isWalkable(chunks: ChunkManager, x: number, y: number, z: number): boolean {
  if (y < 1 || y >= CHUNK_HEIGHT - 1) return false;
  return (
    !isSolidAt(chunks, x, y, z) && !isSolidAt(chunks, x, y + 1, z) && isSolidAt(chunks, x, y - 1, z)
  );
}

class MinHeap {
  private data: AStarNode[] = [];
  get length(): number {
    return this.data.length;
  }

  push(node: AStarNode): void {
    this.data.push(node);
    this._bubbleUp(this.data.length - 1);
  }

  pop(): AStarNode | undefined {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0 && last) {
      this.data[0] = last;
      this._sinkDown(0);
    }
    return top;
  }

  private _bubbleUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[parent].f <= this.data[i].f) break;
      [this.data[parent], this.data[i]] = [this.data[i], this.data[parent]];
      i = parent;
    }
  }

  private _sinkDown(i: number): void {
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const l = 2 * i + 1,
        r = 2 * i + 2;
      if (l < n && this.data[l].f < this.data[smallest].f) smallest = l;
      if (r < n && this.data[r].f < this.data[smallest].f) smallest = r;
      if (smallest === i) break;
      [this.data[smallest], this.data[i]] = [this.data[i], this.data[smallest]];
      i = smallest;
    }
  }
}

function reconstructPath(node: AStarNode): PathNode[] {
  const path: PathNode[] = [];
  let cur: AStarNode | null = node;
  while (cur) {
    path.push({ x: cur.x, y: cur.y, z: cur.z });
    cur = cur.parent;
  }
  path.reverse();
  path.shift();
  return path;
}

function expandNeighbors(
  current: AStarNode,
  chunks: ChunkManager,
  closed: Set<string>,
  best: Map<string, number>,
  open: MinHeap,
  gx: number,
  gy: number,
  gz: number,
): void {
  for (const [dx, dz] of DIRS) {
    const nx = current.x + dx;
    const nz = current.z + dz;
    if (isWalkable(chunks, nx, current.y, nz)) {
      expandLevel(nx, current.y, nz, current, closed, best, open, gx, gy, gz);
    }
    expandStepUp(nx, nz, current, chunks, closed, best, open, gx, gy, gz);
    expandStepDown(nx, nz, current, chunks, closed, best, open, gx, gy, gz);
  }
}

function expandLevel(
  nx: number,
  ny: number,
  nz: number,
  parent: AStarNode,
  closed: Set<string>,
  best: Map<string, number>,
  open: MinHeap,
  gx: number,
  gy: number,
  gz: number,
): void {
  const nk = nodeKey(nx, ny, nz);
  if (closed.has(nk)) return;
  const ng = parent.g + 1;
  const prev = best.get(nk);
  if (prev !== undefined && prev <= ng) return;
  best.set(nk, ng);
  open.push({
    x: nx,
    y: ny,
    z: nz,
    g: ng,
    f: ng + heuristic(nx, ny, nz, gx, gy, gz),
    parent,
  });
}

function expandStepUp(
  nx: number,
  nz: number,
  cur: AStarNode,
  chunks: ChunkManager,
  closed: Set<string>,
  best: Map<string, number>,
  open: MinHeap,
  gx: number,
  gy: number,
  gz: number,
): void {
  const ny = cur.y + 1;
  if (ny >= CHUNK_HEIGHT) return;
  if (!isSolidAt(chunks, nx, cur.y, nz)) return;
  if (!isWalkable(chunks, nx, ny, nz)) return;
  if (isSolidAt(chunks, cur.x, cur.y + 2, cur.z)) return;
  expandLevel(nx, ny, nz, cur, closed, best, open, gx, gy, gz);
}

function expandStepDown(
  nx: number,
  nz: number,
  cur: AStarNode,
  chunks: ChunkManager,
  closed: Set<string>,
  best: Map<string, number>,
  open: MinHeap,
  gx: number,
  gy: number,
  gz: number,
): void {
  const ny = cur.y - 1;
  if (ny < 1) return;
  if (isSolidAt(chunks, nx, cur.y, nz)) return;
  if (!isWalkable(chunks, nx, ny, nz)) return;
  expandLevel(nx, ny, nz, cur, closed, best, open, gx, gy, gz);
}

function astarLoop(
  open: MinHeap,
  closed: Set<string>,
  best: Map<string, number>,
  gx: number,
  gy: number,
  gz: number,
  chunks: ChunkManager,
  maxIter: number,
  maxLength: number,
): PathNode[] | null {
  for (let i = 0; i < maxIter && open.length > 0; i++) {
    const current = open.pop() as AStarNode;
    const ck = nodeKey(current.x, current.y, current.z);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (current.x === gx && current.y === gy && current.z === gz) {
      const path = reconstructPath(current);
      return path.length <= maxLength ? path : null;
    }
    expandNeighbors(current, chunks, closed, best, open, gx, gy, gz);
  }
  return null;
}

export function findPath(
  sx: number,
  sy: number,
  sz: number,
  gx: number,
  gy: number,
  gz: number,
  chunks: ChunkManager,
  maxLength: number = DEFAULT_MAX_LENGTH,
): PathNode[] | null {
  if (sx === gx && sy === gy && sz === gz) return [];
  const closed = new Set<string>();
  const best = new Map<string, number>();
  const open = new MinHeap();
  open.push({ x: sx, y: sy, z: sz, g: 0, f: heuristic(sx, sy, sz, gx, gy, gz), parent: null });
  best.set(nodeKey(sx, sy, sz), 0);
  return astarLoop(open, closed, best, gx, gy, gz, chunks, maxLength * 10, maxLength);
}
