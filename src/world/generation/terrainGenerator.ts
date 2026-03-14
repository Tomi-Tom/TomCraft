import {
  CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, SEA_LEVEL,
} from '../../core/utils/constants';
import { NoiseGenerator } from '../../core/math/noise';
import { BlockType } from '../block/blockType';
import { Chunk } from '../chunk/chunk';
import { Biome, sampleBiome, getBiomeSettings } from './biome';
import { testOre } from './oreGenerator';
import { isCave, ravineRange } from './caveGenerator';
import { placeTrees, placeFlora } from './decorationGenerator';

/** Column-level precomputed data. */
interface ColumnData {
  surface: Int32Array;
  biomes: Uint8Array;
  ravBot: Int32Array;
  ravTop: Int32Array;
}

/** Main entry: generate all terrain for a chunk. Deterministic for a given seed. */
export function generateTerrain(chunk: Chunk, seed: number): void {
  const noise = new NoiseGenerator(seed);
  const caveNoise = new NoiseGenerator(seed + 1);
  const tempNoise = new NoiseGenerator(seed + 2);
  const humidNoise = new NoiseGenerator(seed + 3);

  const cols = computeColumns(chunk.cx, chunk.cz, noise, tempNoise, humidNoise);
  fillVoxels(chunk, noise, caveNoise, cols);
  dressCaveFloors(chunk, noise);
  placeTrees(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes);
  placeFlora(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes);
}

/** Pass 1: compute surface height, biome, and ravine data per column. */
function computeColumns(
  cx: number, cz: number,
  noise: NoiseGenerator, tempNoise: NoiseGenerator, humidNoise: NoiseGenerator,
): ColumnData {
  const size = CHUNK_WIDTH * CHUNK_DEPTH;
  const surface = new Int32Array(size);
  const biomes = new Uint8Array(size);
  const ravBot = new Int32Array(size).fill(-1);
  const ravTop = new Int32Array(size).fill(-1);

  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = cx * CHUNK_WIDTH + x;
      const wz = cz * CHUNK_DEPTH + z;
      const idx = x + z * CHUNK_WIDTH;

      const biome = sampleBiome(wx, wz, tempNoise, humidNoise);
      biomes[idx] = biome;
      surface[idx] = computeSurfaceHeight(wx, wz, biome, noise);

      const rv = ravineRange(wx, wz, surface[idx], noise);
      if (rv) { ravBot[idx] = rv[0]; ravTop[idx] = rv[1]; }
    }
  }

  return { surface, biomes, ravBot, ravTop };
}

/** Compute height for a single column using three-scale FBM. */
function computeSurfaceHeight(
  wx: number, wz: number, biome: Biome, noise: NoiseGenerator,
): number {
  const continental = noise.fbm2D(wx / 512, wz / 512, 2, 0.5) * 0.35;
  const medium = noise.fbm2D(wx / 140, wz / 140, 3, 0.5) * 0.35;
  const detail = noise.fbm2D(wx / 45, wz / 45, 3, 0.5) * 0.30;
  const t = ((continental + medium + detail) + 1) * 0.5;

  const settings = getBiomeSettings(biome);
  const surf = Math.round(settings.heightBase + t * settings.heightRange);
  return Math.min(surf, CHUNK_HEIGHT - 4);
}

/** Pass 2: fill all voxels column by column. */
function fillVoxels(
  chunk: Chunk, noise: NoiseGenerator, caveNoise: NoiseGenerator, cols: ColumnData,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const idx = x + z * CHUNK_WIDTH;
      fillColumn(
        chunk, x, z,
        cols.surface[idx], cols.biomes[idx] as Biome,
        cols.ravBot[idx], cols.ravTop[idx],
        noise, caveNoise,
      );
    }
  }
}

/** Fill a single column of voxels. */
function fillColumn(
  chunk: Chunk, x: number, z: number,
  surf: number, biome: Biome,
  rBot: number, rTop: number,
  noise: NoiseGenerator, caveNoise: NoiseGenerator,
): void {
  const wx = chunk.cx * CHUNK_WIDTH + x;
  const wz = chunk.cz * CHUNK_DEPTH + z;
  const underwater = surf <= SEA_LEVEL;

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    const block = computeBlock(
      wx, y, wz, surf, biome, underwater, rBot, rTop, noise, caveNoise,
    );
    if (block !== BlockType.AIR) {
      chunk.setBlock(x, y, z, block);
    }
  }
}

/** Determine the block type for a single voxel. */
function computeBlock(
  wx: number, y: number, wz: number,
  surf: number, biome: Biome, underwater: boolean,
  rBot: number, rTop: number,
  noise: NoiseGenerator, caveNoise: NoiseGenerator,
): BlockType {
  if (y === 0) return BlockType.BEDROCK;
  if (y === 1 && noise.raw3D(wx / 4, 0, wz / 4) > 0.30) return BlockType.BEDROCK;
  if (y < surf - 3) return deepStoneBlock(wx, y, wz, surf, rBot, rTop, noise, caveNoise);
  if (y < surf) return subsurfaceBlock(wx, wz, biome, underwater, noise);
  if (y === surf) return surfaceBlock(biome, underwater);
  if (y <= SEA_LEVEL) return BlockType.WATER;
  return BlockType.AIR;
}

/** Block selection for the deep stone zone (y < surf - 3). */
function deepStoneBlock(
  wx: number, y: number, wz: number, surf: number,
  rBot: number, rTop: number,
  noise: NoiseGenerator, caveNoise: NoiseGenerator,
): BlockType {
  if (rBot >= 0 && y >= rBot && y <= rTop) {
    return y <= SEA_LEVEL ? BlockType.WATER : BlockType.AIR;
  }
  if (isCave(wx, y, wz, surf, caveNoise)) {
    return y <= SEA_LEVEL ? BlockType.WATER : BlockType.AIR;
  }
  const ore = testOre(wx, y, wz, noise);
  if (ore !== null) return ore;
  return BlockType.STONE;
}

/** Sub-surface fill block (between surf-3 and surf). */
function subsurfaceBlock(
  wx: number, wz: number, biome: Biome, underwater: boolean,
  noise: NoiseGenerator,
): BlockType {
  if (underwater) {
    return noise.raw2D(wx / 10 + 500, wz / 10 + 500) > 0.15
      ? BlockType.GRAVEL : BlockType.SAND;
  }
  return getBiomeSettings(biome).subsurfaceBlock;
}

/** Surface block based on biome and water level. */
function surfaceBlock(biome: Biome, underwater: boolean): BlockType {
  if (underwater) {
    return biome === Biome.MESA ? BlockType.RED_SAND : BlockType.SAND;
  }
  return getBiomeSettings(biome).surfaceBlock;
}

/** Pass 3: dress cave floors with gravel or dirt. */
function dressCaveFloors(chunk: Chunk, noise: NoiseGenerator): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = chunk.cx * CHUNK_WIDTH + x;
      const wz = chunk.cz * CHUNK_DEPTH + z;
      for (let y = 3; y < CHUNK_HEIGHT - 1; y++) {
        if (chunk.getBlock(x, y, z) !== BlockType.AIR) continue;
        if (chunk.getBlock(x, y - 1, z) !== BlockType.STONE) continue;
        const gn = noise.raw2D(wx / 9 + 330, wz / 9 + 330);
        if (gn > 0.40) chunk.setBlock(x, y - 1, z, BlockType.GRAVEL);
        else if (gn < -0.35) chunk.setBlock(x, y - 1, z, BlockType.DIRT);
      }
    }
  }
}
