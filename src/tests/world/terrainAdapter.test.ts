/**
 * @file terrainAdapter.test.ts
 * @description Tests footprint slope strategies and terrain adaptation fill blocks and access stairs
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { analyzeFootprint, adaptToTerrain } from '../../world/generation/terrainAdapter';

describe('analyzeFootprint', () => {
  it('returns flat strategy for even terrain', () => {
    const surface = () => 64;
    const result = analyzeFootprint(0, 0, 8, 8, surface);
    expect(result.strategy).toBe('flat');
    expect(result.minY).toBe(64);
    expect(result.maxY).toBe(64);
  });

  it('returns raised strategy for moderate slope', () => {
    // width=8, hx=4, so wx ranges from -4 to 3 → heights 60..67, variance=7
    const surface = (wx: number) => 64 + wx;
    const result = analyzeFootprint(0, 0, 8, 8, surface);
    expect(result.strategy).toBe('raised');
  });

  it('returns terraced strategy for steep slope', () => {
    const surface = (wx: number) => 64 + wx;
    const result = analyzeFootprint(0, 0, 12, 12, surface);
    expect(result.strategy).toBe('terraced');
  });

  it('rejects variance above 15', () => {
    const surface = (wx: number) => 64 + wx * 2;
    const result = analyzeFootprint(0, 0, 12, 12, surface);
    expect(result.strategy).toBe('rejected');
  });
});

describe('adaptToTerrain', () => {
  it('returns correct baseY for flat terrain', () => {
    const surface = () => 64;
    const placement = adaptToTerrain(0, 0, 8, 8, surface, 3); // Biome.TAIGA
    expect(placement.baseY).toBe(64);
    expect(placement.strategy).toBe('flat');
    // Flat terrain has no height difference, so no fill blocks needed for the footprint
    // but border blend may produce blocks
    expect(placement.fillBlocks.length).toBe(0);
  });

  it('generates fill blocks and access stairs for raised terrain', () => {
    // Biome.TAIGA=3 has subsurfaceBlock=DIRT(2)
    // wx ranges from -4 to 3, heights = 60..61..62..63..64..65..66..67, variance=7 → 'raised'
    const surface = (wx: number) => 64 + wx;
    const placement = adaptToTerrain(0, 0, 8, 8, surface, 3);
    expect(placement.strategy).toBe('raised');
    expect(placement.fillBlocks.some((b) => b.type === 2)).toBe(true); // DIRT
    expect(placement.accessStairs.length).toBeGreaterThan(0);
  });
});
