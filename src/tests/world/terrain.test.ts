/**
 * @file terrain.test.ts
 * @description Tests terrain generation determinism per seed and the bedrock floor at y=0
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { generateTerrain } from '../../world/generation/terrainGenerator';

describe('Terrain Generation', () => {
  it('is deterministic for the same seed and coords', () => {
    const a = new Chunk(3, 7);
    const b = new Chunk(3, 7);
    generateTerrain(a, 12345);
    generateTerrain(b, 12345);
    expect(a.blocks).toEqual(b.blocks);
  });

  it('produces different terrain for different seeds', () => {
    const a = new Chunk(0, 0);
    const b = new Chunk(0, 0);
    generateTerrain(a, 111);
    generateTerrain(b, 222);
    expect(a.blocks).not.toEqual(b.blocks);
  });

  it('has bedrock at y=0', () => {
    const c = new Chunk(0, 0);
    generateTerrain(c, 42);
    // Every column should have bedrock at y=0
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        expect(c.getBlock(x, 0, z)).toBe(8); // BEDROCK = 8
      }
    }
  });
});
