import { CHUNK_VOLUME } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { localToIndex, isInBounds } from './chunkCoord';

export class Chunk {
  readonly cx: number;
  readonly cz: number;
  readonly blocks: Uint8Array;
  readonly light: Uint8Array;
  private dirty = true;

  constructor(cx: number, cz: number) {
    this.cx = cx;
    this.cz = cz;
    this.blocks = new Uint8Array(CHUNK_VOLUME);
    this.light = new Uint8Array(CHUNK_VOLUME);
  }

  getBlock(x: number, y: number, z: number): BlockType {
    if (!isInBounds(x, y, z)) return BlockType.AIR;
    return this.blocks[localToIndex(x, y, z)] as BlockType;
  }

  setBlock(x: number, y: number, z: number, type: BlockType): void {
    if (!isInBounds(x, y, z)) return;
    this.blocks[localToIndex(x, y, z)] = type;
    this.dirty = true;
  }

  get isDirty(): boolean {
    return this.dirty;
  }

  markDirty(): void {
    this.dirty = true;
  }

  clearDirty(): void {
    this.dirty = false;
  }

  serialize(): ArrayBuffer {
    return this.blocks.buffer.slice(0) as ArrayBuffer;
  }

  static deserialize(cx: number, cz: number, buffer: ArrayBuffer): Chunk {
    const chunk = new Chunk(cx, cz);
    chunk.blocks.set(new Uint8Array(buffer));
    return chunk;
  }
}
