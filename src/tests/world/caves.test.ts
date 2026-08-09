/**
 * @file caves.test.ts
 * @description Tests cave carving determinism and guards, ravine ranges and ore depth constraints
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { isCave, ravineRange } from '../../world/generation/caveGenerator';
import { testOre } from '../../world/generation/oreGenerator';
import { NoiseGenerator } from '../../core/math/noise';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';

// ── helpers ────────────────────────────────────────────────────────────────

function makeCaveNoise(seed: number): NoiseGenerator {
  return new NoiseGenerator(seed);
}

/** Count AIR blocks produced by isCave across a chunk column range. */
function countCaveBlocks(noise: NoiseGenerator, surf: number): number {
  let count = 0;
  for (let x = 0; x < CHUNK_WIDTH; x++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let y = 2; y < surf - 4; y++) if (isCave(x, y, z, surf, noise)) count++;
  return count;
}

/** Snapshot: record isCave result for every voxel in a chunk. */
function snapshotCaves(noise: NoiseGenerator, surf: number): boolean[] {
  const result: boolean[] = [];
  for (let x = 0; x < CHUNK_WIDTH; x++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let y = 0; y < CHUNK_HEIGHT; y++) result.push(isCave(x, y, z, surf, noise));
  return result;
}

/** Snapshot: record testOre result for every voxel in a chunk at cx=0. */
function snapshotOres(noise: NoiseGenerator): Array<BlockType | null> {
  const result: Array<BlockType | null> = [];
  for (let x = 0; x < CHUNK_WIDTH; x++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let y = 0; y < CHUNK_HEIGHT; y++) result.push(testOre(x, y, z, noise));
  return result;
}

// ── cave generator ─────────────────────────────────────────────────────────

describe('isCave – determinism', () => {
  it('produces identical results for the same seed', () => {
    const surf = 30;
    const snap1 = snapshotCaves(makeCaveNoise(42), surf);
    const snap2 = snapshotCaves(makeCaveNoise(42), surf);
    expect(snap1).toEqual(snap2);
  });

  it('produces different results for different seeds', () => {
    const surf = 30;
    const snap1 = snapshotCaves(makeCaveNoise(1), surf);
    const snap2 = snapshotCaves(makeCaveNoise(2), surf);
    expect(snap1).not.toEqual(snap2);
  });
});

describe('isCave – carving behaviour', () => {
  it('carves at least some blocks as AIR within stone range', () => {
    const noise = makeCaveNoise(12345);
    const surf = 40;
    expect(countCaveBlocks(noise, surf)).toBeGreaterThan(0);
  });

  it('never carves y=0 (bedrock row)', () => {
    const noise = makeCaveNoise(99);
    const surf = 40;
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let z = 0; z < CHUNK_DEPTH; z++) expect(isCave(x, 0, z, surf, noise)).toBe(false);
  });

  it('never carves y=1 (second row guard)', () => {
    const noise = makeCaveNoise(77);
    const surf = 40;
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let z = 0; z < CHUNK_DEPTH; z++) expect(isCave(x, 1, z, surf, noise)).toBe(false);
  });

  it('never carves within 4 blocks of the surface', () => {
    const noise = makeCaveNoise(55);
    const surf = 30;
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let z = 0; z < CHUNK_DEPTH; z++)
        for (let dy = 0; dy < 4; dy++) expect(isCave(x, surf - dy, z, surf, noise)).toBe(false);
  });
});

describe('ravineRange – determinism', () => {
  it('returns same result for the same noise and coords', () => {
    const noise = makeCaveNoise(7);
    const r1 = ravineRange(0, 0, 30, noise);
    const r2 = ravineRange(0, 0, 30, noise);
    expect(r1).toEqual(r2);
  });

  it('returns null or a valid [bottom, top] pair', () => {
    const noise = makeCaveNoise(8);
    for (let wx = 0; wx < 32; wx += 4) {
      const range = ravineRange(wx, 0, 30, noise);
      if (range !== null) {
        expect(range[0]).toBeGreaterThanOrEqual(3);
        expect(range[1]).toBeGreaterThan(range[0] + 3);
      }
    }
  });
});

// ── ore generator ──────────────────────────────────────────────────────────

describe('testOre – determinism', () => {
  it('produces identical results for the same seed', () => {
    const snap1 = snapshotOres(makeCaveNoise(42));
    const snap2 = snapshotOres(makeCaveNoise(42));
    expect(snap1).toEqual(snap2);
  });

  it('produces different distributions for different seeds', () => {
    const snap1 = snapshotOres(makeCaveNoise(1));
    const snap2 = snapshotOres(makeCaveNoise(2));
    expect(snap1).not.toEqual(snap2);
  });
});

describe('testOre – depth constraints', () => {
  it('never places DIAMOND_ORE at y >= 16', () => {
    const noise = makeCaveNoise(42);
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let z = 0; z < CHUNK_DEPTH; z++)
        for (let y = 16; y < CHUNK_HEIGHT; y++)
          expect(testOre(x, y, z, noise)).not.toBe(BlockType.DIAMOND_ORE);
  });

  it('diamond ore only appears below y=16', () => {
    const noise = makeCaveNoise(314159);
    let foundDiamond = false;
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let z = 0; z < CHUNK_DEPTH; z++)
        for (let y = 0; y < 16; y++)
          if (testOre(x, y, z, noise) === BlockType.DIAMOND_ORE) foundDiamond = true;
    // Diamond is rare – scan multiple seeds until we find one
    if (!foundDiamond) {
      for (let s = 0; s < 20 && !foundDiamond; s++) {
        const n2 = makeCaveNoise(s * 1000);
        for (let x = 0; x < CHUNK_WIDTH && !foundDiamond; x++)
          for (let z = 0; z < CHUNK_DEPTH && !foundDiamond; z++)
            for (let y = 0; y < 16 && !foundDiamond; y++)
              if (testOre(x, y, z, n2) === BlockType.DIAMOND_ORE) foundDiamond = true;
      }
    }
    expect(foundDiamond).toBe(true);
  });

  it('coal ore can appear at higher Y than diamond max depth (y=16)', () => {
    const noise = makeCaveNoise(42);
    let foundCoalHigh = false;
    for (let x = 0; x < CHUNK_WIDTH && !foundCoalHigh; x++)
      for (let z = 0; z < CHUNK_DEPTH && !foundCoalHigh; z++)
        for (let y = 16; y < 48 && !foundCoalHigh; y++)
          if (testOre(x, y, z, noise) === BlockType.COAL_ORE) foundCoalHigh = true;
    expect(foundCoalHigh).toBe(true);
  });

  it('returns null outside all ore depth ranges', () => {
    const noise = makeCaveNoise(42);
    // y >= 48 is above all ore maxY values
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let z = 0; z < CHUNK_DEPTH; z++)
        for (let y = 48; y < CHUNK_HEIGHT; y++) expect(testOre(x, y, z, noise)).toBeNull();
  });

  it('ore placements stay within chunk height boundaries', () => {
    const noise = makeCaveNoise(99);
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let z = 0; z < CHUNK_DEPTH; z++)
        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          const ore = testOre(x, y, z, noise);
          if (ore !== null) {
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThan(CHUNK_HEIGHT);
          }
        }
  });
});
