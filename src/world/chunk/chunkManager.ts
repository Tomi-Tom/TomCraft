/**
 * @file chunkManager.ts
 * @description In-memory chunk map per dimension with dirty tracking and spiral load ordering
 * @author Tomi-Tom
 */

import { EventBus } from '../../core/events/eventBus';
import { Chunk } from './chunk';
import { chunkKeyDim } from './chunkCoord';
import { DimensionId } from '../dimension/dimensionId';

export class ChunkManager {
  private chunks = new Map<string, Chunk>();
  private bus: EventBus;

  constructor(bus: EventBus) {
    this.bus = bus;
  }

  get(cx: number, cz: number, dimension: DimensionId = DimensionId.OVERWORLD): Chunk | undefined {
    return this.chunks.get(chunkKeyDim(dimension, cx, cz));
  }

  set(cx: number, cz: number, chunk: Chunk, dimension: DimensionId = DimensionId.OVERWORLD): void {
    this.chunks.set(chunkKeyDim(dimension, cx, cz), chunk);
    this.bus.emit('ChunkLoaded', { cx, cz, chunk, dimension });
  }

  remove(cx: number, cz: number, dimension: DimensionId = DimensionId.OVERWORLD): boolean {
    return this.chunks.delete(chunkKeyDim(dimension, cx, cz));
  }

  has(cx: number, cz: number, dimension: DimensionId = DimensionId.OVERWORLD): boolean {
    return this.chunks.has(chunkKeyDim(dimension, cx, cz));
  }

  allChunks(): IterableIterator<Chunk> {
    return this.chunks.values();
  }

  get size(): number {
    return this.chunks.size;
  }

  dirtyChunks(): Chunk[] {
    const result: Chunk[] = [];
    for (const chunk of this.chunks.values()) {
      if (chunk.isDirty) result.push(chunk);
    }
    return result;
  }

  spiralOrder(cx: number, cz: number, radius: number): Array<[number, number]> {
    const coords: Array<[number, number]> = [];
    for (let r = 0; r <= radius; r++) {
      if (r === 0) {
        coords.push([cx, cz]);
        continue;
      }
      for (let i = -r; i < r; i++) coords.push([cx + i, cz - r]);
      for (let i = -r; i < r; i++) coords.push([cx + r, cz + i]);
      for (let i = r; i > -r; i--) coords.push([cx + i, cz + r]);
      for (let i = r; i > -r; i--) coords.push([cx - r, cz + i]);
    }
    return coords;
  }

  clear(): void {
    this.chunks.clear();
  }
}
