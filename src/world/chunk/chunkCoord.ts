import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';

export function worldToChunk(coord: number): number {
  return Math.floor(coord / CHUNK_WIDTH);
}

export function worldToLocal(coord: number): number {
  return ((coord % CHUNK_WIDTH) + CHUNK_WIDTH) % CHUNK_WIDTH;
}

export function localToIndex(x: number, y: number, z: number): number {
  return x + z * CHUNK_WIDTH + y * CHUNK_WIDTH * CHUNK_DEPTH;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function isInBounds(x: number, y: number, z: number): boolean {
  return x >= 0 && x < CHUNK_WIDTH && y >= 0 && y < CHUNK_HEIGHT && z >= 0 && z < CHUNK_DEPTH;
}
