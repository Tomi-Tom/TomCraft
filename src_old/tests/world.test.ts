import { describe, it, expect, beforeEach } from 'vitest';
import { World }                from '../engine/world';
import { Chunk, BlockType, CHUNK_WIDTH, CHUNK_HEIGHT } from '../engine/chunk';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Make a chunk fully filled with STONE and register it into the world. */
function registerSolid(world: World, cx: number, cz: number): Chunk {
  const chunk = new Chunk(cx, cz);
  chunk.fill(BlockType.STONE);
  world.registerChunk(chunk);
  return chunk;
}

/** Make a chunk filled with a single block at (lx, ly, lz). */
function registerWith(world: World, cx: number, cz: number, lx: number, ly: number, lz: number, type: BlockType): Chunk {
  const chunk = new Chunk(cx, cz);
  chunk.setBlock(lx, ly, lz, type);
  world.registerChunk(chunk);
  return chunk;
}

// ─── Coordinate helpers ───────────────────────────────────────────────────────
describe('World – static coordinate helpers', () => {
  it('worldToChunk positive coords', () => {
    expect(World.worldToChunk(0,  0)).toEqual([0, 0]);
    expect(World.worldToChunk(16, 16)).toEqual([1, 1]);
    expect(World.worldToChunk(15, 31)).toEqual([0, 1]);
  });

  it('worldToChunk negative coords (floor div)', () => {
    expect(World.worldToChunk(-1,  0)).toEqual([-1,  0]);
    expect(World.worldToChunk(-17, -1)).toEqual([-2, -1]);
  });

  it('worldToLocal wraps correctly', () => {
    expect(World.worldToLocal(-1, -17)).toEqual([15, 15]);
    expect(World.worldToLocal(16, 16)).toEqual([0, 0]);
  });

  it('key generates unique strings', () => {
    expect(World.key(0, 0)).toBe('0,0');
    expect(World.key(-3, 7)).toBe('-3,7');
    expect(World.key(0, 0) !== World.key(0, 1)).toBe(true);
  });
});

// ─── Chunk lifecycle ──────────────────────────────────────────────────────────
describe('World – chunk lifecycle', () => {
  let world: World;
  let requested: Chunk[];

  beforeEach(() => {
    world = new World(42);
    requested = [];
    world.onChunkRequested = (c) => requested.push(c);
  });

  it('update requests chunks inside LOAD_RADIUS', () => {
    world.update(0, 0);
    // Radius 4 → (2*4+1)² = 81 unique positions
    expect(requested.length).toBe(81);
  });

  it('requests are sorted nearest-first', () => {
    world.update(0, 0);
    const dists = requested.map(c => c.cx * c.cx + c.cz * c.cz);
    for (let i = 1; i < dists.length; i++) {
      expect(dists[i]).toBeGreaterThanOrEqual(dists[i - 1]);
    }
  });

  it('does not duplicate requests (same chunk)', () => {
    world.update(0, 0);
    const before = requested.length;
    world.update(0, 0); // no chunk movement — no re-requests
    expect(requested.length).toBe(before);
  });

  it('registerChunk makes chunk visible to getChunk', () => {
    const c = new Chunk(0, 0);
    world.registerChunk(c);
    expect(world.getChunk(0, 0)).toBe(c);
    expect(world.chunkCount).toBe(1);
  });

  it('registerChunk marks adjacent neighbours dirty', () => {
    const left = new Chunk(-1, 0);
    left.isDirty = false;
    world.registerChunk(left);

    const center = new Chunk(0, 0);
    world.registerChunk(center);

    expect(left.isDirty).toBe(true); // neighbour of center
  });

  it('onChunkUnloaded fired when chunk falls outside range', () => {
    world.update(0, 0);
    requested.forEach(c => world.registerChunk(new Chunk(c.cx, c.cz)));
    const unloaded: Chunk[] = [];
    world.onChunkUnloaded = c => unloaded.push(c);

    // Move player 20 chunks away — chunks at (0,0) should unload.
    world.update(20 * CHUNK_WIDTH, 0);
    expect(unloaded.length).toBeGreaterThan(0);
  });
});

// ─── Block read/write ─────────────────────────────────────────────────────────
describe('World – block access', () => {
  let world: World;

  beforeEach(() => { world = new World(1); });

  it('getBlock returns AIR for unloaded chunks', () => {
    expect(world.getBlock(0, 10, 0)).toBe(BlockType.AIR);
  });

  it('getBlock returns AIR for y out-of-bounds', () => {
    registerSolid(world, 0, 0);
    expect(world.getBlock(0, CHUNK_HEIGHT, 0)).toBe(BlockType.AIR);
    expect(world.getBlock(0, -1, 0)).toBe(BlockType.AIR);
  });

  it('getBlock / setBlock round-trip in world coords', () => {
    const chunk = new Chunk(1, 2);
    world.registerChunk(chunk);
    world.setBlock(16, 5, 32, BlockType.GRASS);
    expect(world.getBlock(16, 5, 32)).toBe(BlockType.GRASS);
  });

  it('setBlock marks chunk dirty', () => {
    const chunk = new Chunk(0, 0);
    world.registerChunk(chunk);
    chunk.isDirty = false;
    world.setBlock(5, 5, 5, BlockType.STONE);
    expect(chunk.isDirty).toBe(true);
  });

  it('setBlock on X=0 border dirties the -X neighbour', () => {
    const a = new Chunk(0, 0);
    const b = new Chunk(-1, 0);
    world.registerChunk(a);
    world.registerChunk(b);
    b.isDirty = false;
    world.setBlock(0, 5, 5, BlockType.STONE); // local x=0 → border
    expect(b.isDirty).toBe(true);
  });

  it('isSolid returns false for unloaded chunk position', () => {
    expect(world.isSolid(100, 10, 100)).toBe(false);
  });

  it('isSolid returns true for solid block', () => {
    registerWith(world, 0, 0, 3, 10, 3, BlockType.STONE);
    expect(world.isSolid(3, 10, 3)).toBe(true);
    expect(world.isSolid(4, 10, 3)).toBe(false);
  });

  it('isSolid returns false for WATER', () => {
    registerWith(world, 0, 0, 0, 15, 0, BlockType.WATER);
    expect(world.isSolid(0, 15, 0)).toBe(false);
  });

  it('isTargetable returns false for AIR', () => {
    registerSolid(world, 0, 0); // fills chunk with STONE, but (100,10,100) is unloaded
    expect(world.isTargetable(100, 10, 100)).toBe(false);
  });

  it('isTargetable returns true for STONE', () => {
    registerWith(world, 0, 0, 3, 10, 3, BlockType.STONE);
    expect(world.isTargetable(3, 10, 3)).toBe(true);
  });

  it('isTargetable returns true for WATER (unlike isSolid)', () => {
    registerWith(world, 0, 0, 0, 15, 0, BlockType.WATER);
    expect(world.isTargetable(0, 15, 0)).toBe(true);
    expect(world.isSolid(0, 15, 0)).toBe(false); // confirm the difference
  });
});

// ─── Integration: cross-chunk block access ────────────────────────────────────
describe('World – cross-chunk boundary access', () => {
  it('getBlock at x=-1 reads from -X chunk', () => {
    const neg = new Chunk(-1, 0);
    const w   = new World(0);
    neg.setBlock(CHUNK_WIDTH - 1, 5, 0, BlockType.SAND);
    w.registerChunk(neg);
    expect(w.getBlock(-1, 5, 0)).toBe(BlockType.SAND);
  });
});
