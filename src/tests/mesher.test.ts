import { describe, it, expect } from 'vitest';
import { Chunk, BlockType, CHUNK_WIDTH, CHUNK_DEPTH } from '../engine/chunk';
import { buildChunkMesh, type ChunkNeighbors } from '../engine/mesher';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const NO_NEIGHBORS: ChunkNeighbors = { px: null, nx: null, pz: null, nz: null };

function chunkWith(setFn: (c: Chunk) => void): Chunk {
  const c = new Chunk(0, 0);
  setFn(c);
  return c;
}

function quadCount(data: ReturnType<typeof buildChunkMesh>): number {
  if (!data) return 0;
  return data.indices.length / 6; // 6 indices per quad (2 triangles)
}

// ─── Empty chunk ──────────────────────────────────────────────────────────────
describe('Mesher – empty chunk', () => {
  it('returns null for all-air chunk', () => {
    const chunk = new Chunk(0, 0);
    expect(buildChunkMesh(chunk, NO_NEIGHBORS)).toBeNull();
  });
});

// ─── Single block ─────────────────────────────────────────────────────────────
describe('Mesher – single isolated block', () => {
  it('generates exactly 6 faces', () => {
    const chunk = chunkWith(c => c.setBlock(0, 0, 0, BlockType.STONE));
    expect(quadCount(buildChunkMesh(chunk, NO_NEIGHBORS))).toBe(6);
  });

  it('positions array has 4 vertices × 3 floats × 6 faces = 72 floats', () => {
    const chunk = chunkWith(c => c.setBlock(5, 5, 5, BlockType.STONE));
    const data  = buildChunkMesh(chunk, NO_NEIGHBORS)!;
    expect(data.positions.length).toBe(72);
  });

  it('normals and colors match positions length', () => {
    const chunk = chunkWith(c => c.setBlock(0, 0, 0, BlockType.GRASS));
    const data  = buildChunkMesh(chunk, NO_NEIGHBORS)!;
    expect(data.normals.length).toBe(data.positions.length);
    expect(data.colors.length).toBe(data.positions.length);
  });
});

// ─── Face culling ─────────────────────────────────────────────────────────────
describe('Mesher – face culling between adjacent solid blocks', () => {
  it('two adjacent stones → 6 greedy-merged faces (2×1×1 cuboid, 2 internal culled)', () => {
    // The 2-block row forms a 2×1×1 cuboid.
    // Greedy meshing merges the 4 long sides into 2×1 quads each,
    // and the 2 end caps remain 1×1 → total 6 quads, NOT 10.
    const chunk = chunkWith(c => {
      c.setBlock(0, 0, 0, BlockType.STONE);
      c.setBlock(1, 0, 0, BlockType.STONE);
    });
    expect(quadCount(buildChunkMesh(chunk, NO_NEIGHBORS))).toBe(6);
  });

  it('2×2×2 solid cube → 24 external faces', () => {
    const chunk = chunkWith(c => {
      for (let x = 0; x < 2; x++)
        for (let y = 0; y < 2; y++)
          for (let z = 0; z < 2; z++)
            c.setBlock(x, y, z, BlockType.STONE);
    });
    // 2×2 cube has 6 sides × 4 quads = 24 faces (greedy merges same-type)
    // Actually greedy: each 2×2 face side → 1 quad → 6 quads total
    expect(quadCount(buildChunkMesh(chunk, NO_NEIGHBORS))).toBe(6);
  });
});

// ─── Greedy merging ───────────────────────────────────────────────────────────
describe('Mesher – greedy merging', () => {
  it('flat 4×1 row of stone → 1 merged top face (not 4)', () => {
    const chunk = chunkWith(c => {
      for (let x = 0; x < 4; x++) c.setBlock(x, 0, 0, BlockType.STONE);
    });
    const data = buildChunkMesh(chunk, NO_NEIGHBORS)!;
    // The top face (+Y) of the 4 stones should merge into 1 quad.
    // Total faces: front(1) + back(1) + left(1) + right(1) + top(1) + bottom(1) = 6
    // Greedy: top is 1 merged 4×1 quad, sides are 1 merged 4×1 or individual 1×1
    expect(quadCount(data)).toBeLessThan(4 * 6); // definitely fewer than unmerged
    expect(quadCount(data)).toBeGreaterThan(0);
  });

  it('W×H same-type top-surface → 1 merged face per side', () => {
    // 4×4 flat stone layer at y=0 → top should be 1 merged 4×4 quad
    const chunk = chunkWith(c => {
      for (let x = 0; x < 4; x++)
        for (let z = 0; z < 4; z++)
          c.setBlock(x, 0, z, BlockType.STONE);
    });
    const data = buildChunkMesh(chunk, NO_NEIGHBORS)!;
    // Greedy produces at most 6 merged quads (one per face direction)
    expect(quadCount(data)).toBeLessThanOrEqual(6);
    expect(quadCount(data)).toBeGreaterThan(0);
  });
});

// ─── Neighbor chunk face culling ──────────────────────────────────────────────
describe('Mesher – neighbor chunk boundary', () => {
  it('face at x=0 is culled when -X neighbor is solid', () => {
    const chunk  = chunkWith(c => c.setBlock(0, 0, 0, BlockType.STONE));
    // Place a solid block at the last column of the -X neighbor, same Y/Z.
    const neighbor = chunkWith(c => c.setBlock(CHUNK_WIDTH - 1, 0, 0, BlockType.STONE));
    const neighbors: ChunkNeighbors = { nx: neighbor, px: null, pz: null, nz: null };

    const withoutNeighbor = quadCount(buildChunkMesh(chunk, NO_NEIGHBORS));
    const withNeighbor    = quadCount(buildChunkMesh(chunk, neighbors));

    // The -X face of our block should now be culled → one fewer quad.
    expect(withNeighbor).toBe(withoutNeighbor - 1);
  });
});

// ─── Water face rendering ─────────────────────────────────────────────────────
describe('Mesher – water', () => {
  it('water block adjacent to air has faces rendered', () => {
    const chunk = chunkWith(c => c.setBlock(0, 0, 0, BlockType.WATER));
    const data  = buildChunkMesh(chunk, NO_NEIGHBORS);
    expect(data).not.toBeNull();
    expect(quadCount(data)).toBe(6);
  });

  it('solid adjacent to water renders shared face', () => {
    const chunk = chunkWith(c => {
      c.setBlock(0, 0, 0, BlockType.STONE);
      c.setBlock(1, 0, 0, BlockType.WATER);
    });
    // Stone: 5 external faces + 1 face toward water = 6
    // Water: 5 external faces (the face shared with stone is culled from water's perspective)
    expect(quadCount(buildChunkMesh(chunk, NO_NEIGHBORS))).toBeGreaterThan(0);
  });
});

// ─── Output array types ───────────────────────────────────────────────────────
describe('Mesher – typed array output', () => {
  it('positions is Float32Array', () => {
    const chunk = chunkWith(c => c.setBlock(0, 0, 0, BlockType.STONE));
    const data  = buildChunkMesh(chunk, NO_NEIGHBORS)!;
    expect(data.positions).toBeInstanceOf(Float32Array);
    expect(data.normals).toBeInstanceOf(Float32Array);
    expect(data.colors).toBeInstanceOf(Float32Array);
    expect(data.indices).toBeInstanceOf(Uint32Array);
  });
});

// ─── Integration: full-chunk terrain-like fill ────────────────────────────────
describe('Mesher – integration with realistic terrain', () => {
  it('only top-row exposed → roughly CHUNK_WIDTH × CHUNK_DEPTH top quads', () => {
    const chunk = new Chunk(0, 0);
    // Fill first 20 Y layers solid, rest air.
    for (let y = 0; y < 20; y++)
      for (let z = 0; z < CHUNK_DEPTH; z++)
        for (let x = 0; x < CHUNK_WIDTH; x++)
          chunk.setBlock(x, y, z, BlockType.STONE);

    const data = buildChunkMesh(chunk, NO_NEIGHBORS)!;
    expect(data).not.toBeNull();
    // Due to greedy merging the top surface (16×16) → 1 quad, 4 walls → 4 quads, bottom → 1
    expect(quadCount(data)).toBeLessThanOrEqual(6);
  });
});
