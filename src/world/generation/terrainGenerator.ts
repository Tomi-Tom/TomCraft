import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, SEA_LEVEL } from '../../core/utils/constants';
import { NoiseGenerator } from '../../core/math/noise';
import { BlockType } from '../block/blockType';
import { Chunk } from '../chunk/chunk';
import { Biome, sampleBiome, getBiomeSettings, getSurfaceBlock } from './biome';
import { testOre } from './oreGenerator';
import { isCave, ravineRange } from './caveGenerator';
import { placeTrees, placeFlora } from './decorationGenerator';
import { applyPendingDecorations } from './pendingDecorations';
import { sampleRiver, getRiverBedY } from './riverGenerator';
import { placeStructures, isInStructureZone } from './structureGenerator';

/** Column-level precomputed data. */
interface ColumnData {
  surface: Int32Array;
  biomes: Uint8Array;
  ravBot: Int32Array;
  ravTop: Int32Array;
  isRiver: Uint8Array;
  isBank: Uint8Array;
  riverBedY: Int32Array;
  structureZone: Uint8Array;
}

/** Main entry: generate all terrain for a chunk. Deterministic for a given seed. */
export function generateTerrain(chunk: Chunk, seed: number): void {
  const noise = new NoiseGenerator(seed);
  const caveNoise = new NoiseGenerator(seed + 1);
  const tempNoise = new NoiseGenerator(seed + 2);
  const humidNoise = new NoiseGenerator(seed + 3);
  const continentalNoise = new NoiseGenerator(seed + 5);
  const riverNoise = new NoiseGenerator(seed + 4);
  const riverWidthNoise = new NoiseGenerator(seed + 6);

  const biomeAtFn = (wx: number, wz: number): Biome =>
    sampleBiome(wx, wz, tempNoise, humidNoise, continentalNoise);

  const surfaceAtFn = (wx: number, wz: number): number => {
    const s = getBiomeSettings(biomeAtFn(wx, wz));
    return computeSurfaceHeightBlended(wx, wz, s.heightBase, s.heightRange, noise);
  };

  const cols = computeColumns(
    chunk.cx,
    chunk.cz,
    seed,
    noise,
    tempNoise,
    humidNoise,
    continentalNoise,
    riverNoise,
    riverWidthNoise,
  );
  fillVoxels(chunk, noise, caveNoise, cols);
  applyPendingDecorations(chunk.cx, chunk.cz, chunk.blocks);
  dressCaveFloors(chunk, noise);
  placeStructures(
    chunk.blocks,
    chunk.cx,
    chunk.cz,
    seed,
    cols.surface,
    cols.biomes,
    biomeAtFn,
    surfaceAtFn,
  );
  placeTrees(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes, cols.structureZone);
  placeFlora(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes, cols.structureZone);
}

type BiomeFn = (wx: number, wz: number) => Biome;
const BLEND_R = 4;

function blendedHeight(wx: number, wz: number, biomeAt: BiomeFn, noise: NoiseGenerator): number {
  let base = 0,
    range = 0,
    count = 0;
  for (let dz = -BLEND_R; dz <= BLEND_R; dz++)
    for (let dx = -BLEND_R; dx <= BLEND_R; dx++) {
      const s = getBiomeSettings(biomeAt(wx + dx, wz + dz));
      base += s.heightBase;
      range += s.heightRange;
      count++;
    }
  return computeSurfaceHeightBlended(wx, wz, base / count, range / count, noise);
}

function computeColumns(
  cx: number,
  cz: number,
  seed: number,
  noise: NoiseGenerator,
  tN: NoiseGenerator,
  hN: NoiseGenerator,
  cN: NoiseGenerator,
  rN: NoiseGenerator,
  rwN: NoiseGenerator,
): ColumnData {
  const size = CHUNK_WIDTH * CHUNK_DEPTH;
  const cols = allocColumns(size);
  const biomeAt: BiomeFn = (wx: number, wz: number): Biome => sampleBiome(wx, wz, tN, hN, cN);
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = cx * CHUNK_WIDTH + x,
        wz = cz * CHUNK_DEPTH + z,
        idx = x + z * CHUNK_WIDTH;
      cols.biomes[idx] = biomeAt(wx, wz);
      cols.surface[idx] = blendedHeight(wx, wz, biomeAt, noise);
      const rv = ravineRange(wx, wz, cols.surface[idx], noise);
      if (rv) {
        cols.ravBot[idx] = rv[0];
        cols.ravTop[idx] = rv[1];
      }
      const river = sampleRiver(wx, wz, cols.surface[idx], rN, rwN);
      cols.isRiver[idx] = river.isRiver ? 1 : 0;
      cols.isBank[idx] = river.isBank ? 1 : 0;
      cols.riverBedY[idx] = getRiverBedY(river.carveFactor);
      cols.structureZone[idx] = isInStructureZone(wx, wz, seed, biomeAt) ? 1 : 0;
    }
  return cols;
}

function allocColumns(size: number): ColumnData {
  return {
    surface: new Int32Array(size),
    biomes: new Uint8Array(size),
    ravBot: new Int32Array(size).fill(-1),
    ravTop: new Int32Array(size).fill(-1),
    isRiver: new Uint8Array(size),
    isBank: new Uint8Array(size),
    riverBedY: new Int32Array(size),
    structureZone: new Uint8Array(size),
  };
}

/** Compute height for a single column using blended biome parameters and three-scale FBM. */
function computeSurfaceHeightBlended(
  wx: number,
  wz: number,
  heightBase: number,
  heightRange: number,
  noise: NoiseGenerator,
): number {
  const continental = noise.fbm2D(wx / 512, wz / 512, 2, 0.5) * 0.35;
  const medium = noise.fbm2D(wx / 140, wz / 140, 3, 0.5) * 0.35;
  const detail = noise.fbm2D(wx / 45, wz / 45, 3, 0.5) * 0.3;
  const t = (continental + medium + detail + 1) * 0.5;
  const surf = Math.round(heightBase + t * heightRange);
  return Math.min(surf, CHUNK_HEIGHT - 4);
}

/** Pass 2: fill all voxels column by column. */
function fillVoxels(
  chunk: Chunk,
  noise: NoiseGenerator,
  caveNoise: NoiseGenerator,
  cols: ColumnData,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const idx = x + z * CHUNK_WIDTH;
      fillColumn(
        chunk,
        x,
        z,
        cols.surface[idx],
        cols.biomes[idx] as Biome,
        cols.ravBot[idx],
        cols.ravTop[idx],
        cols.isRiver[idx] === 1,
        cols.isBank[idx] === 1,
        cols.riverBedY[idx],
        noise,
        caveNoise,
      );
    }
  }
}

function riverBlock(
  y: number,
  riverBedY: number,
  biome: Biome,
  wx: number,
  wz: number,
  noise: NoiseGenerator,
): BlockType {
  if (y === riverBedY + 1)
    return noise.raw2D(wx / 30 + 500, wz / 30 + 500) > 0.2 ? BlockType.SAND : BlockType.GRAVEL;
  if (y <= SEA_LEVEL)
    return biome === Biome.DESERT || biome === Biome.MESA ? BlockType.AIR : BlockType.WATER;
  return BlockType.AIR;
}

function fillColumn(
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
  noise: NoiseGenerator,
  caveNoise: NoiseGenerator,
): void {
  const wx = chunk.cx * CHUNK_WIDTH + x,
    wz = chunk.cz * CHUNK_DEPTH + z;
  const underwater = surf <= SEA_LEVEL;
  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    let block = computeBlock(wx, y, wz, surf, biome, underwater, rBot, rTop, noise, caveNoise);
    if (isRiver && y > bedY && y <= surf) block = riverBlock(y, bedY, biome, wx, wz, noise);
    if (isBank && y === surf && !underwater) block = BlockType.SAND;
    if (block !== BlockType.AIR) chunk.setBlock(x, y, z, block);
  }
}

/** Determine the block type for a single voxel. */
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

/** Block selection for the deep stone zone (y < surf - 3). */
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
  wx: number,
  wz: number,
  biome: Biome,
  underwater: boolean,
  noise: NoiseGenerator,
): BlockType {
  if (underwater) {
    return noise.raw2D(wx / 10 + 500, wz / 10 + 500) > 0.15 ? BlockType.GRAVEL : BlockType.SAND;
  }
  return getBiomeSettings(biome).subsurfaceBlock;
}

/** Surface block based on biome, water level, and altitude. */
function surfaceBlock(biome: Biome, underwater: boolean, surfaceY: number): BlockType {
  return getSurfaceBlock(biome, surfaceY, underwater);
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
        if (gn > 0.4) chunk.setBlock(x, y - 1, z, BlockType.GRAVEL);
        else if (gn < -0.35) chunk.setBlock(x, y - 1, z, BlockType.DIRT);
      }
    }
  }
}
