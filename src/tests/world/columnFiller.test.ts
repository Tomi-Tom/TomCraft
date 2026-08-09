/**
 * Phase 7.A — coverage for src/world/generation/columnFiller.ts.
 *
 * fillColumn writes a single (x, z) column of a chunk using:
 *   - Y=0 always BEDROCK
 *   - Y=1 sometimes BEDROCK (3D-noise gated)
 *   - deep stone (with cave/ravine carve + ore replacement) until surf-3
 *   - subsurface (dirt / sand / red_sand / stone, biome-driven) until surf
 *   - surface block (grass / sand / podzol / mountain rules) at surf
 *   - WATER above surf up to SEA_LEVEL when underwater
 *   - AIR above
 *
 * Pinned invariants:
 *   - determinism (same seed + coords → same column)
 *   - bedrock floor at Y=0
 *   - no block written above the surface in the dry case (and below
 *     SEA_LEVEL fills with WATER when surf is below sea level)
 *   - DESERT surface = SAND, MESA surface = RED_SAND, PLAINS surface = GRASS
 *   - MOUNTAIN tier blocks (snow above 48, stone above 40, grass below)
 *   - extreme low surf (deep ocean) → SEA_LEVEL of water
 *   - extreme high surf (Y=63 ceiling) → no out-of-bounds writes
 *   - river columns place sand/gravel bed and water above
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk, FLUID_LEVEL_MAX } from '../../world/chunk/chunk';
import { fillColumn } from '../../world/generation/columnFiller';
import { Biome } from '../../world/generation/biome';
import { BlockType } from '../../world/block/blockType';
import { NoiseGenerator } from '../../core/math/noise';
import { CHUNK_HEIGHT, SEA_LEVEL } from '../../core/utils/constants';

const noise = new NoiseGenerator(42);
const caveNoise = new NoiseGenerator(123);

function newChunk(): Chunk {
  return new Chunk(0, 0);
}

function readColumn(chunk: Chunk, x: number, z: number): BlockType[] {
  const col: BlockType[] = [];
  for (let y = 0; y < CHUNK_HEIGHT; y++) col.push(chunk.getBlock(x, y, z));
  return col;
}

describe('fillColumn — determinism', () => {
  it('produces identical columns for identical inputs', () => {
    const a = newChunk();
    const b = newChunk();
    fillColumn(a, 5, 5, 30, Biome.PLAINS, -1, -1, false, false, 0, 0, noise, caveNoise);
    fillColumn(b, 5, 5, 30, Biome.PLAINS, -1, -1, false, false, 0, 0, noise, caveNoise);
    expect(readColumn(a, 5, 5)).toEqual(readColumn(b, 5, 5));
  });

  it('writes nothing outside the (x, z) column it was given', () => {
    const chunk = newChunk();
    fillColumn(chunk, 7, 9, 30, Biome.PLAINS, -1, -1, false, false, 0, 0, noise, caveNoise);
    // Sample a neighbour column — it must be all AIR (untouched).
    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      expect(chunk.getBlock(0, y, 0)).toBe(BlockType.AIR);
      expect(chunk.getBlock(7, y, 8)).toBe(BlockType.AIR);
    }
  });
});

describe('fillColumn — vertical layering invariants', () => {
  it('always places BEDROCK at Y=0', () => {
    const chunk = newChunk();
    for (let x = 0; x < 4; x++) {
      for (let z = 0; z < 4; z++) {
        fillColumn(chunk, x, z, 25, Biome.PLAINS, -1, -1, false, false, 0, 0, noise, caveNoise);
        expect(chunk.getBlock(x, 0, z)).toBe(BlockType.BEDROCK);
      }
    }
  });

  it('writes only AIR above the surface for a dry above-sea column', () => {
    const chunk = newChunk();
    const surf = 30; // well above SEA_LEVEL=18 → underwater=false
    fillColumn(chunk, 3, 3, surf, Biome.PLAINS, -1, -1, false, false, 0, 0, noise, caveNoise);
    for (let y = surf + 1; y < CHUNK_HEIGHT; y++) {
      expect(chunk.getBlock(3, y, 3)).toBe(BlockType.AIR);
    }
  });

  it('fills WATER between surf and SEA_LEVEL when the surface is below sea level', () => {
    const chunk = newChunk();
    const surf = 12; // underwater (< SEA_LEVEL=18)
    fillColumn(chunk, 2, 2, surf, Biome.PLAINS, -1, -1, false, false, 0, 0, noise, caveNoise);
    for (let y = surf + 1; y <= SEA_LEVEL; y++) {
      expect(chunk.getBlock(2, y, 2)).toBe(BlockType.WATER);
      expect(chunk.getFluidLevel(2, y, 2)).toBe(FLUID_LEVEL_MAX);
    }
    // Above SEA_LEVEL → AIR
    for (let y = SEA_LEVEL + 1; y < CHUNK_HEIGHT; y++) {
      expect(chunk.getBlock(2, y, 2)).toBe(BlockType.AIR);
    }
  });
});

describe('fillColumn — biome surface rules', () => {
  it('DESERT places SAND at the surface (above water)', () => {
    const chunk = newChunk();
    const surf = 25;
    fillColumn(chunk, 1, 1, surf, Biome.DESERT, -1, -1, false, false, 0, 0, noise, caveNoise);
    expect(chunk.getBlock(1, surf, 1)).toBe(BlockType.SAND);
  });

  it('MESA places RED_SAND at the surface (above water)', () => {
    const chunk = newChunk();
    const surf = 26;
    fillColumn(chunk, 1, 1, surf, Biome.MESA, -1, -1, false, false, 0, 0, noise, caveNoise);
    expect(chunk.getBlock(1, surf, 1)).toBe(BlockType.RED_SAND);
  });

  it('PLAINS places GRASS at the surface (above water)', () => {
    const chunk = newChunk();
    const surf = 24;
    fillColumn(chunk, 1, 1, surf, Biome.PLAINS, -1, -1, false, false, 0, 0, noise, caveNoise);
    expect(chunk.getBlock(1, surf, 1)).toBe(BlockType.GRASS);
  });

  it('MOUNTAIN tiers: GRASS at low elevation, STONE in mid, SNOW_BLOCK above 48', () => {
    const low = newChunk();
    fillColumn(low, 0, 0, 35, Biome.MOUNTAIN, -1, -1, false, false, 0, 0, noise, caveNoise);
    expect(low.getBlock(0, 35, 0)).toBe(BlockType.GRASS);

    const mid = newChunk();
    fillColumn(mid, 0, 0, 45, Biome.MOUNTAIN, -1, -1, false, false, 0, 0, noise, caveNoise);
    expect(mid.getBlock(0, 45, 0)).toBe(BlockType.STONE);

    const high = newChunk();
    fillColumn(high, 0, 0, 55, Biome.MOUNTAIN, -1, -1, false, false, 0, 0, noise, caveNoise);
    expect(high.getBlock(0, 55, 0)).toBe(BlockType.SNOW_BLOCK);
  });
});

describe('fillColumn — extreme surface heights', () => {
  it('handles a deep-ocean surf=2 column without writing out-of-bounds', () => {
    const chunk = newChunk();
    // Should not throw and should still bedrock the floor.
    expect(() =>
      fillColumn(chunk, 0, 0, 2, Biome.PLAINS, -1, -1, false, false, 0, 0, noise, caveNoise),
    ).not.toThrow();
    expect(chunk.getBlock(0, 0, 0)).toBe(BlockType.BEDROCK);
    // Above surf and up to SEA_LEVEL → WATER
    for (let y = 3; y <= SEA_LEVEL; y++) {
      expect(chunk.getBlock(0, y, 0)).toBe(BlockType.WATER);
    }
  });

  it('handles a sky-high surf=CHUNK_HEIGHT-1 column without overflow', () => {
    const chunk = newChunk();
    const surf = CHUNK_HEIGHT - 1;
    expect(() =>
      fillColumn(chunk, 0, 0, surf, Biome.MOUNTAIN, -1, -1, false, false, 0, 0, noise, caveNoise),
    ).not.toThrow();
    expect(chunk.getBlock(0, 0, 0)).toBe(BlockType.BEDROCK);
    // The top voxel is the surface — must be a real surface block (not AIR).
    expect(chunk.getBlock(0, surf, 0)).not.toBe(BlockType.AIR);
  });
});

describe('fillColumn — river + bank behaviour', () => {
  it('a sand bank overrides the biome surface block (above water)', () => {
    const chunk = newChunk();
    const surf = 22; // > SEA_LEVEL → not underwater
    fillColumn(chunk, 4, 4, surf, Biome.PLAINS, -1, -1, false, true, 0, 0, noise, caveNoise);
    expect(chunk.getBlock(4, surf, 4)).toBe(BlockType.SAND);
  });

  it('a river column places SAND or GRAVEL one block above the bed', () => {
    const chunk = newChunk();
    const surf = 22;
    const bedY = 14;
    fillColumn(chunk, 8, 8, surf, Biome.PLAINS, -1, -1, true, false, bedY, 0.6, noise, caveNoise);
    const bedTop = chunk.getBlock(8, bedY + 1, 8);
    expect(bedTop === BlockType.SAND || bedTop === BlockType.GRAVEL).toBe(true);
  });

  it('a river column fills WATER between the bed and the surface (wet biome)', () => {
    const chunk = newChunk();
    const surf = 22;
    const bedY = 14;
    fillColumn(chunk, 6, 6, surf, Biome.PLAINS, -1, -1, true, false, bedY, 0.6, noise, caveNoise);
    // y=bedY+2..surf-1 should be water (waterLevel = max(surf-1, SEA_LEVEL))
    for (let y = bedY + 2; y < surf; y++) {
      expect(chunk.getBlock(6, y, 6)).toBe(BlockType.WATER);
    }
  });

  it('river fluid level scales with edgeFactor (centre = full, mid = 7, edge = 6)', () => {
    const centre = newChunk();
    const mid = newChunk();
    const edge = newChunk();
    const surf = 22;
    const bedY = 14;
    fillColumn(centre, 0, 0, surf, Biome.PLAINS, -1, -1, true, false, bedY, 0.9, noise, caveNoise);
    fillColumn(mid, 0, 0, surf, Biome.PLAINS, -1, -1, true, false, bedY, 0.35, noise, caveNoise);
    fillColumn(edge, 0, 0, surf, Biome.PLAINS, -1, -1, true, false, bedY, 0.1, noise, caveNoise);
    // Sample one water voxel inside the river column
    const sampleY = bedY + 3;
    expect(centre.getFluidLevel(0, sampleY, 0)).toBe(FLUID_LEVEL_MAX);
    expect(mid.getFluidLevel(0, sampleY, 0)).toBe(7);
    expect(edge.getFluidLevel(0, sampleY, 0)).toBe(6);
  });

  it('a DESERT river leaves the bed exposed (no water, dry-biome rule)', () => {
    const chunk = newChunk();
    const surf = 22;
    const bedY = 14;
    fillColumn(chunk, 5, 5, surf, Biome.DESERT, -1, -1, true, false, bedY, 0.6, noise, caveNoise);
    // Above the gravel/sand bed, the dry-biome branch returns AIR.
    for (let y = bedY + 2; y <= surf; y++) {
      expect(chunk.getBlock(5, y, 5)).not.toBe(BlockType.WATER);
    }
  });
});

describe('fillColumn — ravine carving', () => {
  it('clears out blocks inside an explicit ravine band (rBot..rTop)', () => {
    const chunk = newChunk();
    const surf = 30;
    const rBot = 6;
    const rTop = 18;
    fillColumn(chunk, 2, 2, surf, Biome.PLAINS, rBot, rTop, false, false, 0, 0, noise, caveNoise);
    // Inside ravine band, the deep-stone branch returns AIR (above SEA_LEVEL)
    // or WATER (at/below SEA_LEVEL=18). Either way: no STONE / DIRT / ORE.
    for (let y = rBot; y <= rTop && y < surf - 3; y++) {
      const b = chunk.getBlock(2, y, 2);
      expect(b === BlockType.AIR || b === BlockType.WATER).toBe(true);
    }
  });
});
