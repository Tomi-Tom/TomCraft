/**
 * @file lightMap.ts
 * @description Sunlight and block-light BFS flood fill over a packed ring buffer, bleeding across neighbors
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, CHUNK_VOLUME } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import type { Chunk } from '../chunk/chunk';
import { getLightEmission, isLightBlocker } from './lightUtils';

/**
 * Phase 3.2.3 — BFS queue is a shared Uint32Array ring buffer instead of
 * an Array<LightNode>. Each entry packs (x: 5b | z: 5b | y: 7b | level: 4b)
 * which fits CHUNK_WIDTH/DEPTH=16, CHUNK_HEIGHT=64, level 0..15. This
 * removes per-node object allocation and the GC pressure that came with
 * it (one alloc per visited cell × every chunk relight).
 *
 * Worst case a single chunk visits every block: CHUNK_VOLUME entries.
 * propagateLight is called from a single thread, so the buffer can be
 * module-shared and reset by overwriting head/tail.
 */
const BFS_BUFFER = new Uint32Array(CHUNK_VOLUME);

function packNode(x: number, y: number, z: number, level: number): number {
  return (x << 16) | (z << 11) | (y << 4) | level;
}
function unpackX(n: number): number {
  return (n >>> 16) & 0x1f;
}
function unpackZ(n: number): number {
  return (n >>> 11) & 0x1f;
}
function unpackY(n: number): number {
  return (n >>> 4) & 0x7f;
}
function unpackLevel(n: number): number {
  return n & 0xf;
}

/**
 * Neighbor chunk light sampling.  We only need the block and blockLight arrays
 * of adjacent chunks for cross-boundary propagation.
 */
export interface LightNeighborChunks {
  px?: Chunk; // +x
  nx?: Chunk; // -x
  pz?: Chunk; // +z
  nz?: Chunk; // -z
}

const DX = [1, -1, 0, 0, 0, 0];
const DY = [0, 0, 1, -1, 0, 0];
const DZ = [0, 0, 0, 0, 1, -1];

/** Cursor used by sunlight/blockLight/bleed passes to push into BFS_BUFFER. */
let bfsTail = 0;

function pushNode(x: number, y: number, z: number, level: number): void {
  if (bfsTail < BFS_BUFFER.length) {
    BFS_BUFFER[bfsTail++] = packNode(x, y, z, level);
  }
}

function sunlightPass(chunk: Chunk): void {
  for (let x = 0; x < CHUNK_WIDTH; x++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      let sunLevel = 15;
      for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
        const block = chunk.getBlock(x, y, z);
        if (isLightBlocker(block)) break;
        if (block !== BlockType.AIR) sunLevel = Math.max(sunLevel - 1, 0);
        if (sunLevel > chunk.getBlockLight(x, y, z)) {
          chunk.setBlockLight(x, y, z, sunLevel);
          if (sunLevel > 1) pushNode(x, y, z, sunLevel);
        }
      }
    }
  }
}

function blockLightPass(chunk: Chunk): void {
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const emission = getLightEmission(chunk.getBlock(x, y, z));
        if (emission > 0 && emission > chunk.getBlockLight(x, y, z)) {
          chunk.setBlockLight(x, y, z, emission);
          pushNode(x, y, z, emission);
        }
      }
}

function bfsPropagate(chunk: Chunk): void {
  let head = 0;
  while (head < bfsTail) {
    const node = BFS_BUFFER[head++];
    const level = unpackLevel(node);
    const nextLevel = level - 1;
    if (nextLevel <= 0) continue;
    const x = unpackX(node);
    const y = unpackY(node);
    const z = unpackZ(node);
    for (let d = 0; d < 6; d++) {
      const nx = x + DX[d],
        ny = y + DY[d],
        nz = z + DZ[d];
      if (ny < 0 || ny >= CHUNK_HEIGHT) continue;
      if (nx < 0 || nx >= CHUNK_WIDTH || nz < 0 || nz >= CHUNK_DEPTH) continue;
      if (isLightBlocker(chunk.getBlock(nx, ny, nz))) continue;
      if (nextLevel > chunk.getBlockLight(nx, ny, nz)) {
        chunk.setBlockLight(nx, ny, nz, nextLevel);
        pushNode(nx, ny, nz, nextLevel);
      }
    }
  }
}

export function propagateLight(chunk: Chunk, neighbors?: LightNeighborChunks): void {
  chunk.blockLight.fill(0);
  bfsTail = 0;
  sunlightPass(chunk);
  blockLightPass(chunk);
  if (neighbors) bleedFromNeighbors(chunk, neighbors);
  bfsPropagate(chunk);
}

function bleedEdge(
  chunk: Chunk,
  neighbor: Chunk,
  outerDim: number,
  innerDim: number,
  readCoord: (a: number, b: number) => [number, number, number],
  writeCoord: (a: number, b: number) => [number, number, number],
): void {
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let i = 0; i < outerDim; i++) {
      void innerDim;
      const [rx, ry, rz] = readCoord(y, i);
      const nLight = neighbor.getBlockLight(rx, ry, rz);
      if (nLight <= 1) continue;
      const level = nLight - 1;
      const [wx, wy, wz] = writeCoord(y, i);
      if (level > chunk.getBlockLight(wx, wy, wz) && !isLightBlocker(chunk.getBlock(wx, wy, wz))) {
        chunk.setBlockLight(wx, wy, wz, level);
        pushNode(wx, wy, wz, level);
      }
    }
}

function bleedFromNeighbors(chunk: Chunk, nb: LightNeighborChunks): void {
  const W = CHUNK_WIDTH - 1,
    D = CHUNK_DEPTH - 1;
  if (nb.px)
    bleedEdge(
      chunk,
      nb.px,
      CHUNK_DEPTH,
      0,
      (y, z) => [0, y, z],
      (y, z) => [W, y, z],
    );
  if (nb.nx)
    bleedEdge(
      chunk,
      nb.nx,
      CHUNK_DEPTH,
      0,
      (y, z) => [W, y, z],
      (y, z) => [0, y, z],
    );
  if (nb.pz)
    bleedEdge(
      chunk,
      nb.pz,
      CHUNK_WIDTH,
      0,
      (y, x) => [x, y, 0],
      (y, x) => [x, y, D],
    );
  if (nb.nz)
    bleedEdge(
      chunk,
      nb.nz,
      CHUNK_WIDTH,
      0,
      (y, x) => [x, y, D],
      (y, x) => [x, y, 0],
    );
}
