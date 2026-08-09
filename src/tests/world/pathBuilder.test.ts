/**
 * @file pathBuilder.test.ts
 * @description Tests path tracing rejections, biome-specific materials, width and lantern placement
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { tracePath } from '../../world/generation/pathBuilder';
import { BlockType } from '../../world/block/blockType';

describe('tracePath', () => {
  it('creates path blocks between two points on flat terrain', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 20, 0, surface, 0); // Biome.PLAINS
    expect(blocks.length).toBeGreaterThan(0);
    const pathBlocks = blocks.filter((b) => b.type === BlockType.GRAVEL);
    expect(pathBlocks.every((b) => b.ry === 24)).toBe(true);
  });

  it('skips paths longer than 64 blocks', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 100, 0, surface, 0);
    expect(blocks.length).toBe(0);
  });

  it('skips paths crossing water', () => {
    // surfaceAt returns SEA_LEVEL (18) for middle section (underwater)
    const surface = (wx: number) => (wx > 5 && wx < 15 ? 16 : 24);
    const blocks = tracePath(0, 0, 20, 0, surface, 0);
    expect(blocks.length).toBe(0);
  });

  it('skips paths shorter than 3 blocks', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 1, 0, surface, 0);
    expect(blocks.length).toBe(0);
  });

  it('aborts on cliffs (height change > 3)', () => {
    const surface = (wx: number) => (wx >= 10 ? 30 : 24);
    const blocks = tracePath(0, 0, 20, 0, surface, 0);
    expect(blocks.length).toBe(0);
  });

  it('uses gravel for plains biome', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 10, 0, surface, 0); // PLAINS
    const pathBlocks = blocks.filter((b) => b.type === BlockType.GRAVEL);
    expect(pathBlocks.length).toBeGreaterThan(0);
  });

  it('uses sandstone for desert biome', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 10, 0, surface, 5); // DESERT
    const pathBlocks = blocks.filter((b) => b.type === BlockType.SANDSTONE);
    expect(pathBlocks.length).toBeGreaterThan(0);
  });

  it('uses cobblestone for snow biome', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 10, 0, surface, 4); // SNOW
    const pathBlocks = blocks.filter((b) => b.type === BlockType.COBBLESTONE);
    expect(pathBlocks.length).toBeGreaterThan(0);
  });

  it('uses dirt for forest biome', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 10, 0, surface, 1); // FOREST
    const pathBlocks = blocks.filter((b) => b.type === BlockType.DIRT);
    expect(pathBlocks.length).toBeGreaterThan(0);
  });

  it('adds lanterns for plains biome paths', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 20, 0, surface, 0); // PLAINS
    const lanterns = blocks.filter((b) => b.type === BlockType.LANTERN);
    const fences = blocks.filter((b) => b.type === BlockType.FENCE);
    expect(lanterns.length).toBeGreaterThan(0);
    expect(fences.length).toBeGreaterThan(0);
  });

  it('does not add lanterns for desert biome', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 20, 0, surface, 5); // DESERT
    const lanterns = blocks.filter((b) => b.type === BlockType.LANTERN);
    expect(lanterns.length).toBe(0);
  });

  it('produces path blocks with width of 2', () => {
    const surface = () => 24;
    const blocks = tracePath(0, 0, 10, 0, surface, 0); // PLAINS
    const pathBlocks = blocks.filter((b) => b.type === BlockType.GRAVEL);
    // Should have roughly 2 blocks per step (PATH_WIDTH = 2)
    const steps = 10 + 1; // ceil(dist) + 1
    expect(pathBlocks.length).toBe(steps * 2);
  });
});
