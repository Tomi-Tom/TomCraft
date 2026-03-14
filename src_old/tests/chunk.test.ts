import { describe, it, expect, beforeEach } from 'vitest';
import {
  Chunk, BlockType,
  CHUNK_WIDTH, CHUNK_HEIGHT, CHUNK_DEPTH, CHUNK_VOLUME,
  BLOCK_SOLID, BLOCK_TRANSPARENT,
} from '../engine/chunk';

describe('Chunk – construction', () => {
  it('allocates voxels of correct length', () => {
    const c = new Chunk(0, 0);
    expect(c.voxels.length).toBe(CHUNK_VOLUME);
    expect(CHUNK_VOLUME).toBe(16 * 16 * 64); // sanity
  });

  it('initialises to all AIR', () => {
    const c = new Chunk(0, 0);
    expect(c.voxels.every(v => v === 0)).toBe(true);
  });

  it('sets cx / cz correctly', () => {
    const c = new Chunk(-3, 7);
    expect(c.cx).toBe(-3);
    expect(c.cz).toBe(7);
  });

  it('computes boundingBox for chunk (0,0)', () => {
    const { boundingBox: bb } = new Chunk(0, 0);
    expect(bb.min.x).toBe(0);
    expect(bb.min.y).toBe(0);
    expect(bb.min.z).toBe(0);
    expect(bb.max.x).toBe(CHUNK_WIDTH);
    expect(bb.max.y).toBe(CHUNK_HEIGHT);
    expect(bb.max.z).toBe(CHUNK_DEPTH);
  });

  it('computes boundingBox for chunk (2, -3)', () => {
    const { boundingBox: bb } = new Chunk(2, -3);
    expect(bb.min.x).toBe(32);
    expect(bb.min.z).toBe(-48);
    expect(bb.max.x).toBe(48);
    expect(bb.max.z).toBe(-32);
  });
});

describe('Chunk – indexing', () => {
  it('index(0,0,0) === 0', () => expect(Chunk.index(0, 0, 0)).toBe(0));
  it('index(1,0,0) === 1  (x-major)',  () => expect(Chunk.index(1, 0, 0)).toBe(1));
  it('index(0,0,1) === CHUNK_WIDTH',   () => expect(Chunk.index(0, 0, 1)).toBe(CHUNK_WIDTH));
  it('index(0,1,0) === W*D',           () => expect(Chunk.index(0, 1, 0)).toBe(CHUNK_WIDTH * CHUNK_DEPTH));

  it('inBounds rejects negatives',     () => expect(Chunk.inBounds(-1, 0, 0)).toBe(false));
  it('inBounds rejects over-max',      () => expect(Chunk.inBounds(CHUNK_WIDTH, 0, 0)).toBe(false));
  it('inBounds accepts edge',          () => expect(Chunk.inBounds(CHUNK_WIDTH-1, CHUNK_HEIGHT-1, CHUNK_DEPTH-1)).toBe(true));
});

describe('Chunk – block read/write', () => {
  let chunk: Chunk;
  beforeEach(() => { chunk = new Chunk(0, 0); });

  it('getBlock returns AIR on fresh chunk', () => {
    expect(chunk.getBlock(0, 0, 0)).toBe(BlockType.AIR);
  });

  it('setBlock / getBlock round-trips all coords', () => {
    chunk.setBlock(3, 10, 5, BlockType.STONE);
    expect(chunk.getBlock(3, 10, 5)).toBe(BlockType.STONE);
    expect(chunk.getBlock(3, 10, 6)).toBe(BlockType.AIR); // adjacent unchanged
  });

  it('setBlock marks isDirty', () => {
    chunk.isDirty = false;
    chunk.setBlock(1, 1, 1, BlockType.GRASS);
    expect(chunk.isDirty).toBe(true);
  });

  it('getBlock returns AIR for out-of-bounds', () => {
    for (const [x, y, z] of [[-1,0,0],[CHUNK_WIDTH,0,0],[0,-1,0],[0,CHUNK_HEIGHT,0],[0,0,-1],[0,0,CHUNK_DEPTH]] as [number,number,number][]) {
      expect(chunk.getBlock(x, y, z)).toBe(BlockType.AIR);
    }
  });

  it('setBlock is a no-op for out-of-bounds', () => {
    chunk.setBlock(-1, 0, 0, BlockType.STONE);
    expect(chunk.voxels.every(v => v === 0)).toBe(true);
  });

  it('fillLayer fills exactly Y=5, leaves Y=4 and Y=6 untouched', () => {
    chunk.fillLayer(5, BlockType.DIRT);
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let z = 0; z < CHUNK_DEPTH; z++) {
        expect(chunk.getBlock(x, 5, z)).toBe(BlockType.DIRT);
        expect(chunk.getBlock(x, 4, z)).toBe(BlockType.AIR);
        expect(chunk.getBlock(x, 6, z)).toBe(BlockType.AIR);
      }
  });

  it('fill() fills entire voxel array', () => {
    chunk.fill(BlockType.STONE);
    expect(chunk.voxels.every(v => v === BlockType.STONE)).toBe(true);
  });
});

describe('Chunk – solid / transparent helpers', () => {
  let chunk: Chunk;
  beforeEach(() => { chunk = new Chunk(0, 0); });

  it('isSolid returns false for AIR', () => {
    expect(chunk.isSolid(0, 0, 0)).toBe(false);
  });

  it.each([BlockType.GRASS, BlockType.DIRT, BlockType.STONE, BlockType.SAND, BlockType.WOOD, BlockType.BEDROCK])(
    'isSolid returns true for %i',
    (type) => {
      chunk.setBlock(0, 0, 0, type);
      expect(chunk.isSolid(0, 0, 0)).toBe(true);
    },
  );

  it('isTransparent returns true for AIR', () => {
    expect(chunk.isTransparent(0, 0, 0)).toBe(true);
  });

  it('BLOCK_SOLID and BLOCK_TRANSPARENT are exclusive for non-leaves/water', () => {
    expect(BLOCK_SOLID[BlockType.STONE] + BLOCK_TRANSPARENT[BlockType.STONE]).toBe(1);
    expect(BLOCK_SOLID[BlockType.AIR]   + BLOCK_TRANSPARENT[BlockType.AIR]).toBe(1);
  });
});

describe('Chunk – coordinate helpers', () => {
  it('worldToChunkCoords positive', () => {
    expect(Chunk.worldToChunkCoords(0,  0)).toEqual([0,  0]);
    expect(Chunk.worldToChunkCoords(16, 16)).toEqual([1,  1]);
    expect(Chunk.worldToChunkCoords(15, 31)).toEqual([0,  1]);
  });

  it('worldToChunkCoords negative (floor div)', () => {
    expect(Chunk.worldToChunkCoords(-1,  0)).toEqual([-1, 0]);
    expect(Chunk.worldToChunkCoords(-16, -17)).toEqual([-1, -2]);
  });

  it('worldToLocal wraps negative values correctly', () => {
    const [lx, ly, lz] = Chunk.worldToLocal(-1, 5, -16);
    expect(lx).toBe(15); // -1 mod 16 = 15
    expect(ly).toBe(5);
    expect(lz).toBe(0);  // -16 mod 16 = 0
  });
});

describe('Chunk – serialisation', () => {
  it('serialize / deserialize round-trip', () => {
    const c = new Chunk(3, -2);
    c.setBlock(7, 15, 3, BlockType.GRASS);
    c.setBlock(0, 63, 15, BlockType.BEDROCK);
    const buf  = c.serialize();
    const copy = Chunk.deserialize(c.cx, c.cz, buf);
    expect(copy.cx).toBe(3);
    expect(copy.cz).toBe(-2);
    expect(copy.getBlock(7, 15, 3)).toBe(BlockType.GRASS);
    expect(copy.getBlock(0, 63, 15)).toBe(BlockType.BEDROCK);
    expect(copy.getBlock(1, 1, 1)).toBe(BlockType.AIR);
  });

  it('serialize returns a copy (modifying original does not affect copy)', () => {
    const c   = new Chunk(0, 0);
    c.setBlock(0, 0, 0, BlockType.STONE);
    const buf = c.serialize();
    c.setBlock(0, 0, 0, BlockType.DIRT); // mutate after serialize
    const copy = Chunk.deserialize(0, 0, buf);
    expect(copy.getBlock(0, 0, 0)).toBe(BlockType.STONE); // not DIRT
  });

  it('fromTransfer reconstructs correctly', () => {
    const c = new Chunk(0, 0);
    c.setBlock(2, 8, 14, BlockType.SAND);
    const restored = Chunk.fromTransfer({ cx: 0, cz: 0, buffer: (c.voxels.buffer as ArrayBuffer).slice(0) });
    expect(restored.getBlock(2, 8, 14)).toBe(BlockType.SAND);
  });
});
