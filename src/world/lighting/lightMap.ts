import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import type { Chunk } from '../chunk/chunk';
import { getLightEmission, isLightBlocker } from './lightUtils';

interface LightNode {
  x: number;
  y: number;
  z: number;
  level: number;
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

function sunlightPass(chunk: Chunk, queue: LightNode[]): void {
  for (let x = 0; x < CHUNK_WIDTH; x++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      let sunLevel = 15;
      for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
        const block = chunk.getBlock(x, y, z);
        if (isLightBlocker(block)) break;
        if (block !== BlockType.AIR) sunLevel = Math.max(sunLevel - 1, 0);
        if (sunLevel > chunk.getBlockLight(x, y, z)) {
          chunk.setBlockLight(x, y, z, sunLevel);
          if (sunLevel > 1) queue.push({ x, y, z, level: sunLevel });
        }
      }
    }
  }
}

function blockLightPass(chunk: Chunk, queue: LightNode[]): void {
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const emission = getLightEmission(chunk.getBlock(x, y, z));
        if (emission > 0 && emission > chunk.getBlockLight(x, y, z)) {
          chunk.setBlockLight(x, y, z, emission);
          queue.push({ x, y, z, level: emission });
        }
      }
}

function bfsPropagate(chunk: Chunk, queue: LightNode[]): void {
  let head = 0;
  while (head < queue.length) {
    const node = queue[head++];
    const nextLevel = node.level - 1;
    if (nextLevel <= 0) continue;
    for (let d = 0; d < 6; d++) {
      const nx = node.x + DX[d],
        ny = node.y + DY[d],
        nz = node.z + DZ[d];
      if (ny < 0 || ny >= CHUNK_HEIGHT) continue;
      if (nx < 0 || nx >= CHUNK_WIDTH || nz < 0 || nz >= CHUNK_DEPTH) continue;
      if (isLightBlocker(chunk.getBlock(nx, ny, nz))) continue;
      if (nextLevel > chunk.getBlockLight(nx, ny, nz)) {
        chunk.setBlockLight(nx, ny, nz, nextLevel);
        queue.push({ x: nx, y: ny, z: nz, level: nextLevel });
      }
    }
  }
}

export function propagateLight(chunk: Chunk, neighbors?: LightNeighborChunks): void {
  chunk.blockLight.fill(0);
  const queue: LightNode[] = [];
  sunlightPass(chunk, queue);
  blockLightPass(chunk, queue);
  if (neighbors) bleedFromNeighbors(chunk, neighbors, queue);
  bfsPropagate(chunk, queue);
}

function bleedEdge(
  chunk: Chunk,
  neighbor: Chunk,
  queue: LightNode[],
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
        queue.push({ x: wx, y: wy, z: wz, level });
      }
    }
}

function bleedFromNeighbors(chunk: Chunk, nb: LightNeighborChunks, queue: LightNode[]): void {
  const W = CHUNK_WIDTH - 1,
    D = CHUNK_DEPTH - 1;
  if (nb.px)
    bleedEdge(
      chunk,
      nb.px,
      queue,
      CHUNK_DEPTH,
      0,
      (y, z) => [0, y, z],
      (y, z) => [W, y, z],
    );
  if (nb.nx)
    bleedEdge(
      chunk,
      nb.nx,
      queue,
      CHUNK_DEPTH,
      0,
      (y, z) => [W, y, z],
      (y, z) => [0, y, z],
    );
  if (nb.pz)
    bleedEdge(
      chunk,
      nb.pz,
      queue,
      CHUNK_WIDTH,
      0,
      (y, x) => [x, y, 0],
      (y, x) => [x, y, D],
    );
  if (nb.nz)
    bleedEdge(
      chunk,
      nb.nz,
      queue,
      CHUNK_WIDTH,
      0,
      (y, x) => [x, y, D],
      (y, x) => [x, y, 0],
    );
}
