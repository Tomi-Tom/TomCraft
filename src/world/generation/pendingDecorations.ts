/**
 * @file pendingDecorations.ts
 * @description Cross-chunk voxel writes queued per chunk and flushed once the target chunk is generated
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';

export interface PendingBlock {
  lx: number;
  ly: number;
  lz: number;
  type: BlockType;
  onlyAir: boolean;
}

/** Module-level storage — persists across chunk requests in the single worker. */
const pendingMap = new Map<string, PendingBlock[]>();
const generatedChunks = new Set<string>();

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** Wrap a local coordinate into target chunk + wrapped local coord. */
function wrapCoord(local: number, chunkC: number, chunkSize: number): [number, number] {
  if (local >= 0 && local < chunkSize) return [chunkC, local];
  return [chunkC + Math.floor(local / chunkSize), ((local % chunkSize) + chunkSize) % chunkSize];
}

/** Queue a block for a foreign chunk. */
function queuePending(
  tcx: number,
  tcz: number,
  wx: number,
  ly: number,
  wz: number,
  type: BlockType,
  onlyAir: boolean,
): void {
  const key = chunkKey(tcx, tcz);
  let list = pendingMap.get(key);
  if (!list) {
    list = [];
    pendingMap.set(key, list);
  }
  list.push({ lx: wx, ly, lz: wz, type, onlyAir });
}

/**
 * Global voxel write that handles cross-chunk overflow.
 * lx/lz are local coords that may be negative or >= CHUNK_WIDTH/DEPTH.
 */
export function setVGlobal(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  ly: number,
  lz: number,
  type: BlockType,
  onlyAir = false,
): void {
  if (ly >>> 0 >= CHUNK_HEIGHT) return;
  const [tcx, wx] = wrapCoord(lx, cx, CHUNK_WIDTH);
  const [tcz, wz] = wrapCoord(lz, cz, CHUNK_DEPTH);
  if (tcx === cx && tcz === cz) {
    const i = wx + wz * CHUNK_WIDTH + ly * CHUNK_WIDTH * CHUNK_DEPTH;
    if (onlyAir && voxels[i] !== BlockType.AIR) return;
    voxels[i] = type;
  } else {
    queuePending(tcx, tcz, wx, ly, wz, type, onlyAir);
  }
}

export function applyPendingDecorations(cx: number, cz: number, voxels: Uint8Array): void {
  const key = chunkKey(cx, cz);
  const pending = pendingMap.get(key);
  if (!pending) return;

  for (const block of pending) {
    const i = block.lx + block.lz * CHUNK_WIDTH + block.ly * CHUNK_WIDTH * CHUNK_DEPTH;
    if (!block.onlyAir || voxels[i] === BlockType.AIR) {
      voxels[i] = block.type;
    }
  }
  pendingMap.delete(key);
}

export function collectPatches(): Array<{ cx: number; cz: number; blocks: PendingBlock[] }> {
  const patches: Array<{ cx: number; cz: number; blocks: PendingBlock[] }> = [];
  for (const [key, blocks] of pendingMap.entries()) {
    if (generatedChunks.has(key)) {
      const [cx, cz] = key.split(',').map(Number);
      patches.push({ cx, cz, blocks });
      pendingMap.delete(key);
    }
  }
  return patches;
}

export function markGenerated(cx: number, cz: number): void {
  generatedChunks.add(chunkKey(cx, cz));
}

export function resetPendingState(): void {
  pendingMap.clear();
  generatedChunks.clear();
}
