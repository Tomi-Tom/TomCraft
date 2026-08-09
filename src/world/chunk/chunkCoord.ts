/**
 * @file chunkCoord.ts
 * @description World/local/chunk coordinate conversions, flat indexing and dimension-aware keys
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { DimensionId } from '../dimension/dimensionId';

export function worldToChunk(coord: number): number {
  return Math.floor(coord / CHUNK_WIDTH);
}

export function worldToLocal(coord: number): number {
  return ((coord % CHUNK_WIDTH) + CHUNK_WIDTH) % CHUNK_WIDTH;
}

export function localToIndex(x: number, y: number, z: number): number {
  return x + z * CHUNK_WIDTH + y * CHUNK_WIDTH * CHUNK_DEPTH;
}

/** Clé de chunk sans dimension (Overworld implicite). Rétro-compatible :
 *  préserve le format historique `${cx},${cz}` utilisé dans les sauvegardes
 *  IndexedDB existantes. NE PAS préfixer par la dimension ici. */
export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/**
 * Clé de chunk préfixée par la dimension. Utilisée par le `ChunkManager` en
 * mémoire pour héberger plusieurs dimensions sans collision. Pour l'Overworld,
 * `chunkKeyDim(OVERWORLD, cx, cz)` doit rester égal à `chunkKey(cx, cz)` afin
 * de garder la cohérence avec les sauvegardes existantes.
 */
export function chunkKeyDim(dimension: DimensionId, cx: number, cz: number): string {
  if (dimension === DimensionId.OVERWORLD) return chunkKey(cx, cz);
  return `${dimension},${cx},${cz}`;
}

export function isInBounds(x: number, y: number, z: number): boolean {
  return x >= 0 && x < CHUNK_WIDTH && y >= 0 && y < CHUNK_HEIGHT && z >= 0 && z < CHUNK_DEPTH;
}
