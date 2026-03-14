import { BlockType } from '../block/blockType';
import { NoiseGenerator } from '../../core/math/noise';

export enum Biome {
  PLAINS = 0,
  FOREST = 1,
  BIRCH_FOREST = 2,
  TAIGA = 3,
  SNOW = 4,
  DESERT = 5,
  MESA = 6,
}

export interface BiomeSettings {
  surfaceBlock: BlockType;
  subsurfaceBlock: BlockType;
  treeChance: number;
  floraChance: number;
  heightBase: number;
  heightRange: number;
}

const BIOME_SETTINGS: Record<Biome, BiomeSettings> = {
  [Biome.PLAINS]: {
    surfaceBlock: BlockType.GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.012,
    floraChance: 0.10,
    heightBase: 16,
    heightRange: 14,
  },
  [Biome.FOREST]: {
    surfaceBlock: BlockType.GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.055,
    floraChance: 0.10,
    heightBase: 16,
    heightRange: 28,
  },
  [Biome.BIRCH_FOREST]: {
    surfaceBlock: BlockType.GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.065,
    floraChance: 0.10,
    heightBase: 16,
    heightRange: 28,
  },
  [Biome.TAIGA]: {
    surfaceBlock: BlockType.PODZOL,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.070,
    floraChance: 0,
    heightBase: 18,
    heightRange: 24,
  },
  [Biome.SNOW]: {
    surfaceBlock: BlockType.SNOW_GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.035,
    floraChance: 0,
    heightBase: 22,
    heightRange: 36,
  },
  [Biome.DESERT]: {
    surfaceBlock: BlockType.SAND,
    subsurfaceBlock: BlockType.SAND,
    treeChance: 0.018,
    floraChance: 0,
    heightBase: 16,
    heightRange: 12,
  },
  [Biome.MESA]: {
    surfaceBlock: BlockType.RED_SAND,
    subsurfaceBlock: BlockType.RED_SAND,
    treeChance: 0,
    floraChance: 0,
    heightBase: 24,
    heightRange: 14,
  },
};

export function getBiomeSettings(biome: Biome): BiomeSettings {
  return BIOME_SETTINGS[biome];
}

/** Classify biome from temperature and humidity noise values in [-1, 1]. */
export function classifyBiome(temp: number, humid: number): Biome {
  if (temp < -0.35) {
    return humid < 0 ? Biome.SNOW : Biome.TAIGA;
  }
  if (temp > 0.35) {
    if (humid < -0.25) return Biome.DESERT;
    if (humid > 0.10) return Biome.FOREST;
    return Biome.MESA;
  }
  if (humid < -0.30) return Biome.PLAINS;
  if (humid > 0.25) return Biome.BIRCH_FOREST;
  return Biome.FOREST;
}

/** Sample temperature and humidity for a world-space column. */
export function sampleBiome(
  wx: number, wz: number, tempNoise: NoiseGenerator, humidNoise: NoiseGenerator,
): Biome {
  const temp = tempNoise.raw2D(wx / 600, wz / 600);
  const humid = humidNoise.raw2D(wx / 500 + 200, wz / 500 + 200);
  return classifyBiome(temp, humid);
}
