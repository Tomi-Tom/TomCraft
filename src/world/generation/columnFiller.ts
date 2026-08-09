/**
 * @file columnFiller.ts
 * @description Fills one chunk column with bedrock, ore-bearing stone, caves, ravines, river bed and water
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, SEA_LEVEL } from '../../core/utils/constants';
import { NoiseGenerator } from '../../core/math/noise';
import { BlockType } from '../block/blockType';
import { Chunk, FLUID_LEVEL_MAX } from '../chunk/chunk';
import { Biome, getBiomeSettings, getSurfaceBlock } from './biome';
import { testOre } from './oreGenerator';
import { isCave } from './caveGenerator';

function isDryBiome(biome: Biome): boolean {
  return biome === Biome.DESERT || biome === Biome.MESA;
}

/** Compute the fluid level for river water based on edge proximity. */
function riverFluidLevel(edgeFactor: number): number {
  if (edgeFactor > 0.5) return FLUID_LEVEL_MAX;
  if (edgeFactor > 0.2) return 7;
  return 6;
}

function riverBlock(
  y: number,
  bedY: number,
  surfY: number,
  biome: Biome,
  wx: number,
  wz: number,
  noise: NoiseGenerator,
): BlockType {
  if (y === bedY + 1)
    return noise.raw2D(wx / 30 + 500, wz / 30 + 500) > 0.2 ? BlockType.SAND : BlockType.GRAVEL;
  if (isDryBiome(biome)) return BlockType.AIR;
  const waterLevel = Math.max(surfY - 1, SEA_LEVEL);
  if (y <= waterLevel) return BlockType.WATER;
  return BlockType.AIR;
}

function surfaceBlock(biome: Biome, underwater: boolean, surfaceY: number): BlockType {
  return getSurfaceBlock(biome, surfaceY, underwater);
}

function subsurfaceBlock(
  wx: number,
  wz: number,
  biome: Biome,
  underwater: boolean,
  noise: NoiseGenerator,
): BlockType {
  if (underwater)
    return noise.raw2D(wx / 10 + 500, wz / 10 + 500) > 0.15 ? BlockType.GRAVEL : BlockType.SAND;
  return getBiomeSettings(biome).subsurfaceBlock;
}

function deepStoneBlock(
  wx: number,
  y: number,
  wz: number,
  surf: number,
  rBot: number,
  rTop: number,
  noise: NoiseGenerator,
  caveNoise: NoiseGenerator,
): BlockType {
  if (rBot >= 0 && y >= rBot && y <= rTop) return y <= SEA_LEVEL ? BlockType.WATER : BlockType.AIR;
  if (isCave(wx, y, wz, surf, caveNoise)) return y <= SEA_LEVEL ? BlockType.WATER : BlockType.AIR;
  const ore = testOre(wx, y, wz, noise);
  if (ore !== null) return ore;
  return BlockType.STONE;
}

function computeBlock(
  wx: number,
  y: number,
  wz: number,
  surf: number,
  biome: Biome,
  underwater: boolean,
  rBot: number,
  rTop: number,
  noise: NoiseGenerator,
  caveNoise: NoiseGenerator,
): BlockType {
  if (y === 0) return BlockType.BEDROCK;
  if (y === 1 && noise.raw3D(wx / 4, 0, wz / 4) > 0.3) return BlockType.BEDROCK;
  if (y < surf - 3) return deepStoneBlock(wx, y, wz, surf, rBot, rTop, noise, caveNoise);
  if (y < surf) return subsurfaceBlock(wx, wz, biome, underwater, noise);
  if (y === surf) return surfaceBlock(biome, underwater, surf);
  if (y <= SEA_LEVEL) return BlockType.WATER;
  return BlockType.AIR;
}

export function fillColumn(
  chunk: Chunk,
  x: number,
  z: number,
  surf: number,
  biome: Biome,
  rBot: number,
  rTop: number,
  isRiver: boolean,
  isBank: boolean,
  bedY: number,
  edgeFactor: number,
  noise: NoiseGenerator,
  caveNoise: NoiseGenerator,
): void {
  const wx = chunk.cx * CHUNK_WIDTH + x,
    wz = chunk.cz * CHUNK_DEPTH + z;
  const underwater = surf <= SEA_LEVEL;
  const fluidLvl = isRiver ? riverFluidLevel(edgeFactor) : FLUID_LEVEL_MAX;
  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    let block = computeBlock(wx, y, wz, surf, biome, underwater, rBot, rTop, noise, caveNoise);
    if (isRiver && y > bedY && y <= surf) block = riverBlock(y, bedY, surf, biome, wx, wz, noise);
    if (isBank && y === surf && !underwater) block = BlockType.SAND;
    if (block !== BlockType.AIR) {
      chunk.setBlock(x, y, z, block);
      if (block === BlockType.WATER) chunk.setFluidLevel(x, y, z, fluidLvl);
    }
  }
}
