/**
 * @file biome.ts
 * @description Biome enum, per-biome terrain settings and temperature/humidity classification
 * @author Tomi-Tom
 */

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
  MOUNTAIN = 7,
  JUNGLE = 8,
  SWAMP = 9,
  MUSHROOM = 10,
  SAVANNA = 11,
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
    floraChance: 0.1,
    heightBase: 16,
    heightRange: 14,
  },
  [Biome.FOREST]: {
    surfaceBlock: BlockType.GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.055,
    floraChance: 0.1,
    heightBase: 16,
    heightRange: 28,
  },
  [Biome.BIRCH_FOREST]: {
    surfaceBlock: BlockType.GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.065,
    floraChance: 0.1,
    heightBase: 16,
    heightRange: 28,
  },
  [Biome.TAIGA]: {
    surfaceBlock: BlockType.PODZOL,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.07,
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
  [Biome.MOUNTAIN]: {
    surfaceBlock: BlockType.STONE,
    subsurfaceBlock: BlockType.STONE,
    treeChance: 0.01,
    floraChance: 0,
    heightBase: 28,
    heightRange: 22,
  },
  [Biome.JUNGLE]: {
    surfaceBlock: BlockType.GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.06,
    floraChance: 0.2,
    heightBase: 20,
    heightRange: 30,
  },
  [Biome.SWAMP]: {
    surfaceBlock: BlockType.GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.025,
    floraChance: 0.08,
    heightBase: 14,
    heightRange: 8,
  },
  [Biome.MUSHROOM]: {
    surfaceBlock: BlockType.PODZOL,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.03,
    floraChance: 0,
    heightBase: 18,
    heightRange: 18,
  },
  [Biome.SAVANNA]: {
    surfaceBlock: BlockType.GRASS,
    subsurfaceBlock: BlockType.DIRT,
    treeChance: 0.008,
    floraChance: 0.06,
    heightBase: 16,
    heightRange: 10,
  },
};

export function getBiomeSettings(biome: Biome): BiomeSettings {
  return BIOME_SETTINGS[biome];
}

/** Classify biome from temperature and humidity noise values in [-1, 1]. */
export function classifyBiome(temp: number, humid: number): Biome {
  if (temp < -0.35) {
    if (humid > 0.15) return Biome.MUSHROOM;
    return humid < 0 ? Biome.SNOW : Biome.TAIGA;
  }
  if (temp > 0.35) {
    if (humid < -0.25) return Biome.DESERT;
    if (humid > 0.3) return Biome.JUNGLE;
    if (humid > 0.1) return Biome.FOREST;
    if (humid < -0.05) return Biome.SAVANNA;
    return Biome.MESA;
  }
  if (humid > 0.4) return Biome.SWAMP;
  if (humid < -0.3) return Biome.PLAINS;
  if (humid > 0.25) return Biome.BIRCH_FOREST;
  return Biome.FOREST;
}

/** Sample temperature and humidity for a world-space column. */
export function sampleBiome(
  wx: number,
  wz: number,
  tempNoise: NoiseGenerator,
  humidNoise: NoiseGenerator,
  continentalNoise?: NoiseGenerator,
): Biome {
  if (continentalNoise) {
    const c = continentalNoise.raw2D(wx / 900, wz / 900);
    if (c > 0.45) return Biome.MOUNTAIN;
  }
  const temp = tempNoise.raw2D(wx / 600, wz / 600);
  const humid = humidNoise.raw2D(wx / 500 + 200, wz / 500 + 200);
  return classifyBiome(temp, humid);
}

export function getSurfaceBlock(biome: Biome, surfaceY: number, underwater: boolean): BlockType {
  if (underwater) {
    if (biome === Biome.SWAMP) return BlockType.DIRT;
    return biome === Biome.MESA ? BlockType.RED_SAND : BlockType.SAND;
  }
  if (biome === Biome.MOUNTAIN) {
    if (surfaceY > 48) return BlockType.SNOW_BLOCK;
    if (surfaceY > 40) return BlockType.STONE;
    return BlockType.GRASS;
  }
  return getBiomeSettings(biome).surfaceBlock;
}
