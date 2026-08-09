/**
 * @file biome.test.ts
 * @description Tests biome classification, per-biome settings, surface block selection and sampleBiome
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  Biome,
  classifyBiome,
  getBiomeSettings,
  sampleBiome,
  getSurfaceBlock,
} from '../../world/generation/biome';
import { BlockType } from '../../world/block/blockType';

describe('classifyBiome', () => {
  it('returns consistent results for the same inputs', () => {
    expect(classifyBiome(0.5, -0.4)).toBe(classifyBiome(0.5, -0.4));
    expect(classifyBiome(-0.5, 0.5)).toBe(classifyBiome(-0.5, 0.5));
    expect(classifyBiome(0.0, 0.0)).toBe(classifyBiome(0.0, 0.0));
  });

  it('different temperature/humidity combos produce different biomes', () => {
    const coldWet = classifyBiome(-0.5, 0.5);
    const hotDry = classifyBiome(0.8, -0.4);
    const hotWet = classifyBiome(0.8, 0.5);
    expect(coldWet).not.toBe(hotDry);
    expect(hotDry).not.toBe(hotWet);
  });

  // Snow: temp < -0.35 && humid < 0
  it('returns SNOW for cold, dry conditions', () => {
    expect(classifyBiome(-0.5, -0.1)).toBe(Biome.SNOW);
    expect(classifyBiome(-0.9, -0.5)).toBe(Biome.SNOW);
  });

  // Taiga: temp < -0.35 && 0 <= humid <= 0.15
  it('returns TAIGA for cold, mildly humid conditions', () => {
    expect(classifyBiome(-0.5, 0.05)).toBe(Biome.TAIGA);
    expect(classifyBiome(-0.8, 0.14)).toBe(Biome.TAIGA);
  });

  // Mushroom: temp < -0.35 && humid > 0.15
  it('returns MUSHROOM for cold, very humid conditions', () => {
    expect(classifyBiome(-0.5, 0.5)).toBe(Biome.MUSHROOM);
    expect(classifyBiome(-0.9, 0.9)).toBe(Biome.MUSHROOM);
  });

  // Desert: temp > 0.35 && humid < -0.25
  it('returns DESERT for hot, dry conditions', () => {
    expect(classifyBiome(0.8, -0.4)).toBe(Biome.DESERT);
    expect(classifyBiome(0.5, -0.9)).toBe(Biome.DESERT);
  });

  // Jungle: temp > 0.35 && humid > 0.3
  it('returns JUNGLE for hot, very humid conditions', () => {
    expect(classifyBiome(0.8, 0.5)).toBe(Biome.JUNGLE);
    expect(classifyBiome(0.5, 0.9)).toBe(Biome.JUNGLE);
  });

  // Forest: temp > 0.35 && 0.1 < humid <= 0.3
  it('returns FOREST for hot, moderately humid conditions', () => {
    expect(classifyBiome(0.8, 0.2)).toBe(Biome.FOREST);
  });

  // Savanna: temp > 0.35 && -0.25 <= humid < -0.05
  it('returns SAVANNA for hot, slightly dry conditions', () => {
    expect(classifyBiome(0.8, -0.1)).toBe(Biome.SAVANNA);
  });

  // Mesa: temp > 0.35 && -0.05 <= humid <= 0.1
  it('returns MESA for hot, neutral humidity conditions', () => {
    expect(classifyBiome(0.8, 0.0)).toBe(Biome.MESA);
  });

  // Swamp: -0.35 <= temp <= 0.35 && humid > 0.4
  it('returns SWAMP for moderate temperature, very high humidity', () => {
    expect(classifyBiome(0.0, 0.5)).toBe(Biome.SWAMP);
    expect(classifyBiome(0.2, 0.9)).toBe(Biome.SWAMP);
  });

  // Plains: -0.35 <= temp <= 0.35 && humid < -0.3
  it('returns PLAINS for moderate temperature, low humidity', () => {
    expect(classifyBiome(0.0, -0.5)).toBe(Biome.PLAINS);
    expect(classifyBiome(0.2, -0.8)).toBe(Biome.PLAINS);
  });

  // BirchForest: -0.35 <= temp <= 0.35 && 0.25 < humid <= 0.4
  it('returns BIRCH_FOREST for moderate temperature, moderately high humidity', () => {
    expect(classifyBiome(0.0, 0.3)).toBe(Biome.BIRCH_FOREST);
  });

  // Forest fallback: -0.35 <= temp <= 0.35 && -0.3 <= humid <= 0.25
  it('returns FOREST for moderate temperature and humidity', () => {
    expect(classifyBiome(0.0, 0.0)).toBe(Biome.FOREST);
    expect(classifyBiome(0.2, 0.1)).toBe(Biome.FOREST);
  });
});

describe('getBiomeSettings', () => {
  it('returns a valid BiomeSettings object for every biome', () => {
    const biomes = [
      Biome.PLAINS,
      Biome.FOREST,
      Biome.BIRCH_FOREST,
      Biome.TAIGA,
      Biome.SNOW,
      Biome.DESERT,
      Biome.MESA,
      Biome.MOUNTAIN,
      Biome.JUNGLE,
      Biome.SWAMP,
      Biome.MUSHROOM,
      Biome.SAVANNA,
    ];
    for (const biome of biomes) {
      const settings = getBiomeSettings(biome);
      expect(settings).toBeDefined();
      expect(typeof settings.surfaceBlock).toBe('number');
      expect(typeof settings.subsurfaceBlock).toBe('number');
      expect(typeof settings.treeChance).toBe('number');
      expect(typeof settings.floraChance).toBe('number');
      expect(typeof settings.heightBase).toBe('number');
      expect(typeof settings.heightRange).toBe('number');
      expect(settings.treeChance).toBeGreaterThanOrEqual(0);
      expect(settings.floraChance).toBeGreaterThanOrEqual(0);
      expect(settings.heightBase).toBeGreaterThan(0);
      expect(settings.heightRange).toBeGreaterThan(0);
    }
  });

  it('Desert biome uses SAND as surface block', () => {
    const settings = getBiomeSettings(Biome.DESERT);
    expect(settings.surfaceBlock).toBe(BlockType.SAND);
    expect(settings.subsurfaceBlock).toBe(BlockType.SAND);
  });

  it('Snow biome uses SNOW_GRASS as surface block', () => {
    const settings = getBiomeSettings(Biome.SNOW);
    expect(settings.surfaceBlock).toBe(BlockType.SNOW_GRASS);
  });

  it('Mesa biome uses RED_SAND as surface block', () => {
    const settings = getBiomeSettings(Biome.MESA);
    expect(settings.surfaceBlock).toBe(BlockType.RED_SAND);
  });

  it('Mountain biome uses STONE as surface block', () => {
    const settings = getBiomeSettings(Biome.MOUNTAIN);
    expect(settings.surfaceBlock).toBe(BlockType.STONE);
  });

  it('Plains, Forest, BirchForest, Jungle, Swamp, Savanna use GRASS as surface block', () => {
    const grassBiomes = [
      Biome.PLAINS,
      Biome.FOREST,
      Biome.BIRCH_FOREST,
      Biome.JUNGLE,
      Biome.SWAMP,
      Biome.SAVANNA,
    ];
    for (const biome of grassBiomes) {
      expect(getBiomeSettings(biome).surfaceBlock).toBe(BlockType.GRASS);
    }
  });

  it('Taiga and Mushroom biomes use PODZOL as surface block', () => {
    expect(getBiomeSettings(Biome.TAIGA).surfaceBlock).toBe(BlockType.PODZOL);
    expect(getBiomeSettings(Biome.MUSHROOM).surfaceBlock).toBe(BlockType.PODZOL);
  });
});

describe('getSurfaceBlock', () => {
  it('returns SAND underwater for most biomes', () => {
    expect(getSurfaceBlock(Biome.PLAINS, 10, true)).toBe(BlockType.SAND);
    expect(getSurfaceBlock(Biome.FOREST, 10, true)).toBe(BlockType.SAND);
    expect(getSurfaceBlock(Biome.SNOW, 10, true)).toBe(BlockType.SAND);
  });

  it('returns DIRT underwater for SWAMP', () => {
    expect(getSurfaceBlock(Biome.SWAMP, 10, true)).toBe(BlockType.DIRT);
  });

  it('returns RED_SAND underwater for MESA', () => {
    expect(getSurfaceBlock(Biome.MESA, 10, true)).toBe(BlockType.RED_SAND);
  });

  it('returns SNOW_BLOCK for MOUNTAIN at high elevations', () => {
    expect(getSurfaceBlock(Biome.MOUNTAIN, 50, false)).toBe(BlockType.SNOW_BLOCK);
  });

  it('returns STONE for MOUNTAIN at medium elevations', () => {
    expect(getSurfaceBlock(Biome.MOUNTAIN, 42, false)).toBe(BlockType.STONE);
  });

  it('returns GRASS for MOUNTAIN at low elevations', () => {
    expect(getSurfaceBlock(Biome.MOUNTAIN, 30, false)).toBe(BlockType.GRASS);
  });

  it('returns the biome surface block for non-mountain, non-underwater', () => {
    expect(getSurfaceBlock(Biome.DESERT, 15, false)).toBe(BlockType.SAND);
    expect(getSurfaceBlock(Biome.PLAINS, 15, false)).toBe(BlockType.GRASS);
    expect(getSurfaceBlock(Biome.SNOW, 15, false)).toBe(BlockType.SNOW_GRASS);
  });
});

describe('sampleBiome', () => {
  // Minimal stub for NoiseGenerator
  const makeNoise = (value: number) =>
    ({
      raw2D: (_x: number, _z: number) => value,
    }) as unknown as import('../../core/math/noise').NoiseGenerator;

  it('returns MOUNTAIN when continental noise exceeds 0.45', () => {
    const result = sampleBiome(0, 0, makeNoise(0), makeNoise(0), makeNoise(0.9));
    expect(result).toBe(Biome.MOUNTAIN);
  });

  it('does not return MOUNTAIN when continental noise is below threshold', () => {
    // temp=0.8, humid=-0.4 → DESERT
    const result = sampleBiome(0, 0, makeNoise(0.8), makeNoise(-0.4), makeNoise(0.1));
    expect(result).toBe(Biome.DESERT);
  });

  it('delegates to classifyBiome when no continental noise is provided', () => {
    // temp=0.8, humid=-0.4 → DESERT
    const result = sampleBiome(0, 0, makeNoise(0.8), makeNoise(-0.4));
    expect(result).toBe(Biome.DESERT);
  });

  it('is deterministic for the same inputs', () => {
    const temp = makeNoise(0.2);
    const humid = makeNoise(0.1);
    const r1 = sampleBiome(100, 200, temp, humid);
    const r2 = sampleBiome(100, 200, temp, humid);
    expect(r1).toBe(r2);
  });
});
