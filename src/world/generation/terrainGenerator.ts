import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { NoiseGenerator } from '../../core/math/noise';
import { BlockType } from '../block/blockType';
import { Chunk } from '../chunk/chunk';
import { Biome, sampleBiome, getBiomeSettings } from './biome';
import { ravineRange, decorateCaves } from './caveGenerator';
import { fillColumn } from './columnFiller';
import { placeTrees, placeFlora } from './decorationGenerator';
import { placeLavaLakes } from './lavaLakeGenerator';
import { applyPendingDecorations } from './pendingDecorations';
import { sampleRiver, getRiverBedY } from './riverGenerator';
import {
  placeStructures,
  isInStructureZone,
  collectPendingChests,
  collectPendingSpawners,
  collectPendingVillagerSpawns,
  type ChestPlacement,
  type SpawnerPlacement,
  type VillagerSpawn,
} from './structureGenerator';

export interface TerrainResult {
  chests: ChestPlacement[];
  spawners: SpawnerPlacement[];
  villagerSpawns: VillagerSpawn[];
}

interface ColumnData {
  surface: Int32Array;
  biomes: Uint8Array;
  ravBot: Int32Array;
  ravTop: Int32Array;
  isRiver: Uint8Array;
  isBank: Uint8Array;
  riverBedY: Int32Array;
  riverEdgeFactor: Float32Array;
  structureZone: Uint8Array;
}
type BiomeFn = (wx: number, wz: number) => Biome;
interface NoiseSet {
  main: NoiseGenerator;
  cave: NoiseGenerator;
  temp: NoiseGenerator;
  humid: NoiseGenerator;
  continental: NoiseGenerator;
  river: NoiseGenerator;
  riverWidth: NoiseGenerator;
}

function createNoiseSet(seed: number): NoiseSet {
  return {
    main: new NoiseGenerator(seed),
    cave: new NoiseGenerator(seed + 1),
    temp: new NoiseGenerator(seed + 2),
    humid: new NoiseGenerator(seed + 3),
    continental: new NoiseGenerator(seed + 5),
    river: new NoiseGenerator(seed + 4),
    riverWidth: new NoiseGenerator(seed + 6),
  };
}

/** Main entry: generate all terrain for a chunk. */
export function generateTerrain(chunk: Chunk, seed: number): TerrainResult {
  const ns = createNoiseSet(seed);
  const biomeAtFn: BiomeFn = (wx, wz) => sampleBiome(wx, wz, ns.temp, ns.humid, ns.continental);
  const surfaceAtFn = (wx: number, wz: number): number => {
    const s = getBiomeSettings(biomeAtFn(wx, wz));
    return computeSurfaceHeightBlended(wx, wz, s.heightBase, s.heightRange, ns.main);
  };
  const cols = computeColumns(chunk.cx, chunk.cz, seed, ns);
  fillVoxels(chunk, ns.main, ns.cave, cols);
  applyPendingDecorations(chunk.cx, chunk.cz, chunk.blocks);
  dressCaveFloors(chunk, ns.main);
  decorateCaves(chunk, ns.cave);
  const { blocks } = chunk,
    { cx, cz } = chunk;
  placeStructures(blocks, cx, cz, seed, cols.surface, cols.biomes, biomeAtFn, surfaceAtFn);
  placeLavaLakes(blocks, cx, cz, seed, cols.surface, cols.biomes);
  const { structureZone: sz, isRiver: rv, isBank: bk } = cols;
  placeTrees(blocks, cx, cz, seed, cols.surface, cols.biomes, sz, rv, bk);
  placeFlora(blocks, cx, cz, seed, cols.surface, cols.biomes, sz, rv, bk);
  return {
    chests: collectPendingChests(),
    spawners: collectPendingSpawners(),
    villagerSpawns: collectPendingVillagerSpawns(),
  };
}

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

function fillColumnData(
  cols: ColumnData,
  idx: number,
  wx: number,
  wz: number,
  seed: number,
  ns: NoiseSet,
  biomeAt: BiomeFn,
): void {
  cols.biomes[idx] = biomeAt(wx, wz);
  cols.surface[idx] = blendedHeight(wx, wz, biomeAt, ns.main);
  const rv = ravineRange(wx, wz, cols.surface[idx], ns.main);
  if (rv) {
    cols.ravBot[idx] = rv[0];
    cols.ravTop[idx] = rv[1];
  }
  const biome = cols.biomes[idx] as Biome;
  const noRivers = biome === Biome.DESERT || biome === Biome.MESA || biome === Biome.SWAMP;
  const river = sampleRiver(wx, wz, cols.surface[idx], ns.river, ns.riverWidth);
  cols.isRiver[idx] = !noRivers && river.isRiver ? 1 : 0;
  cols.isBank[idx] = !noRivers && river.isBank ? 1 : 0;
  cols.riverBedY[idx] = getRiverBedY(cols.surface[idx], river.riverDepth);
  cols.riverEdgeFactor[idx] = river.edgeFactor;
  cols.structureZone[idx] = isInStructureZone(wx, wz, seed, biomeAt) ? 1 : 0;
}

function computeColumns(cx: number, cz: number, seed: number, ns: NoiseSet): ColumnData {
  const cols = allocColumns(CHUNK_WIDTH * CHUNK_DEPTH);
  const biomeAt: BiomeFn = (wx, wz) => sampleBiome(wx, wz, ns.temp, ns.humid, ns.continental);
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++)
      fillColumnData(
        cols,
        x + z * CHUNK_WIDTH,
        cx * CHUNK_WIDTH + x,
        cz * CHUNK_DEPTH + z,
        seed,
        ns,
        biomeAt,
      );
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
    riverEdgeFactor: new Float32Array(size),
    structureZone: new Uint8Array(size),
  };
}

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

function fillVoxels(
  chunk: Chunk,
  noise: NoiseGenerator,
  caveNoise: NoiseGenerator,
  cols: ColumnData,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const i = x + z * CHUNK_WIDTH;
      fillColumn(
        chunk,
        x,
        z,
        cols.surface[i],
        cols.biomes[i] as Biome,
        cols.ravBot[i],
        cols.ravTop[i],
        cols.isRiver[i] === 1,
        cols.isBank[i] === 1,
        cols.riverBedY[i],
        cols.riverEdgeFactor[i],
        noise,
        caveNoise,
      );
    }
}

function dressCaveFloors(chunk: Chunk, noise: NoiseGenerator): void {
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = chunk.cx * CHUNK_WIDTH + x,
        wz = chunk.cz * CHUNK_DEPTH + z;
      for (let y = 3; y < CHUNK_HEIGHT - 1; y++) {
        if (
          chunk.getBlock(x, y, z) !== BlockType.AIR ||
          chunk.getBlock(x, y - 1, z) !== BlockType.STONE
        )
          continue;
        const gn = noise.raw2D(wx / 9 + 330, wz / 9 + 330);
        if (gn > 0.4) chunk.setBlock(x, y - 1, z, BlockType.GRAVEL);
        else if (gn < -0.35) chunk.setBlock(x, y - 1, z, BlockType.DIRT);
      }
    }
}
