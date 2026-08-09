/**
 * Phase 2.6 / 3.1.1 — baseline benchmarks for the chunk mesher.
 *
 * Run with `pnpm exec vitest bench src/tests/perf` (vitest 2.x has a
 * built-in benchmark runner). Numbers go to bench/results/<sha>.json
 * via the runner script (Phase 3.1.1).
 *
 * Three deliberately different chunk shapes to stress different cases:
 *   - empty: should mesh almost instantly (best case)
 *   - solid: every block opaque, every face culled internally → only
 *     the outer hull. Today this is where greedy merging would help
 *     most (hundreds of merged quads instead of one per block).
 *   - checkerboard: every block exposed → worst case for any mesher.
 *
 * @author Tomi-Tom
 */

import { bench, describe } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { greedyMeshSplit } from '../../world/meshing/greedyMesher';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';

function emptyChunk(): Chunk {
  return new Chunk(0, 0);
}

function solidChunk(type: BlockType = BlockType.STONE, ySpan = 32): Chunk {
  const c = new Chunk(0, 0);
  for (let y = 0; y < ySpan; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) c.setBlock(x, y, z, type);
  return c;
}

function checkerboardChunk(): Chunk {
  const c = new Chunk(0, 0);
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        if ((x + y + z) % 2 === 0) c.setBlock(x, y, z, BlockType.STONE);
      }
  return c;
}

describe('greedyMeshSplit', () => {
  const empty = emptyChunk();
  const solid = solidChunk();
  const checker = checkerboardChunk();

  bench('empty chunk', () => {
    greedyMeshSplit(empty);
  });

  bench('solid 32-tall chunk', () => {
    greedyMeshSplit(solid);
  });

  bench('checkerboard chunk (worst case)', () => {
    greedyMeshSplit(checker);
  });
});
