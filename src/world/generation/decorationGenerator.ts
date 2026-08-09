/**
 * @file decorationGenerator.ts
 * @description Places biome trees with deterministic spacing plus grass, ferns and flowers on the surface
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, SEA_LEVEL } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import { columnHash } from './helpers';
import {
  placeOakTree,
  placeBirchTree,
  placeSpruceTree,
  placeCactus,
  placeJungleTree,
  placeSavannaTree,
  placeSwampTree,
  placeMushroomTree,
} from './treeGenerator';

type TreeArgs = [Uint8Array, number, number, number, number, number, number];
type TreeFn = (...args: TreeArgs) => void;

const MIN_TREE_DIST = 3;

const treeDefs: [Biome, number, TreeFn, number, number][] = [
  [Biome.FOREST, 0.035, placeOakTree, 6, 5],
  [Biome.BIRCH_FOREST, 0.04, placeBirchTree, 7, 5],
  [Biome.TAIGA, 0.045, placeSpruceTree, 8, 6],
  [Biome.SNOW, 0.02, placeSpruceTree, 7, 5],
  [Biome.PLAINS, 0.006, placeOakTree, 5, 4],
  [Biome.DESERT, 0.012, placeCactus, 2, 3],
  [Biome.MOUNTAIN, 0.006, placeSpruceTree, 7, 4],
  [Biome.JUNGLE, 0.06, placeJungleTree, 12, 8],
  [Biome.SWAMP, 0.025, placeSwampTree, 6, 4],
  [Biome.MUSHROOM, 0.03, placeMushroomTree, 5, 4],
  [Biome.SAVANNA, 0.008, placeSavannaTree, 5, 3],
];

function skipColumn(idx: number, sz?: Uint8Array, rv?: Uint8Array, bk?: Uint8Array): boolean {
  return (
    (sz !== undefined && sz[idx] > 0) ||
    (rv !== undefined && rv[idx] > 0) ||
    (bk !== undefined && bk[idx] > 0)
  );
}

function getTreeThreshold(biome: Biome): number {
  for (const [b, thresh] of treeDefs) {
    if (biome === b) return thresh;
  }
  return 0;
}

/**
 * Check if this column is the "winner" among all nearby columns that also
 * want to place a tree. Uses deterministic hashing so the result is the same
 * regardless of chunk processing order.
 */
function isSpacedFromNeighbors(wx: number, wz: number, seed: number, biome: Biome): boolean {
  const thresh = getTreeThreshold(biome);
  if (thresh <= 0) return true;
  const myHash = columnHash(wx, wz, seed);
  const myR1 = (myHash & 0xffff) / 0xffff;
  for (let dz = -MIN_TREE_DIST; dz <= MIN_TREE_DIST; dz++) {
    for (let dx = -MIN_TREE_DIST; dx <= MIN_TREE_DIST; dx++) {
      if (dx === 0 && dz === 0) continue;
      const nHash = columnHash(wx + dx, wz + dz, seed);
      const nR1 = (nHash & 0xffff) / 0xffff;
      // Neighbor also wants a tree and has a lower (better) hash → we yield
      if (nR1 < thresh && nR1 < myR1) return false;
    }
  }
  return true;
}

function placeTreeForBiome(
  v: Uint8Array,
  cx: number,
  cz: number,
  x: number,
  surf: number,
  z: number,
  biome: Biome,
  r1: number,
  r2: number,
  seed: number,
): void {
  for (const [b, thresh, fn, hBase, hRange] of treeDefs) {
    if (biome !== b) continue;
    if (r1 >= thresh) return;
    const wx = cx * CHUNK_WIDTH + x,
      wz = cz * CHUNK_DEPTH + z;
    if (!isSpacedFromNeighbors(wx, wz, seed, biome)) return;
    fn(v, cx, cz, x, surf, z, hBase + Math.floor(r2 * hRange));
    return;
  }
}

function tryPlaceTree(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  x: number,
  z: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
): void {
  const idx = x + z * CHUNK_WIDTH;
  const wx = cx * CHUNK_WIDTH + x,
    wz = cz * CHUNK_DEPTH + z;
  const hash = columnHash(wx, wz, seed);
  const r1 = (hash & 0xffff) / 0xffff,
    r2 = ((hash >>> 16) & 0xffff) / 0xffff;
  placeTreeForBiome(voxels, cx, cz, x, surface[idx], z, biomes[idx] as Biome, r1, r2, seed);
}

export function placeTrees(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
  sz?: Uint8Array,
  rv?: Uint8Array,
  bk?: Uint8Array,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const idx = x + z * CHUNK_WIDTH;
      const biome = biomes[idx] as Biome;
      const minY = biome === Biome.SWAMP ? SEA_LEVEL - 2 : SEA_LEVEL;
      if (skipColumn(idx, sz, rv, bk) || surface[idx] <= minY) continue;
      tryPlaceTree(voxels, cx, cz, x, z, seed, surface, biomes);
    }
}

function tryPlaceFlora(
  voxels: Uint8Array,
  x: number,
  z: number,
  surf: number,
  cx: number,
  cz: number,
  seed: number,
  biome: Biome,
): void {
  const aboveSurf = surf + 1;
  if (aboveSurf >= CHUNK_HEIGHT) return;
  const aboveIdx = x + z * CHUNK_WIDTH + aboveSurf * CHUNK_WIDTH * CHUNK_DEPTH;
  if (voxels[aboveIdx] !== BlockType.AIR) return;
  const rng = columnHash(cx * CHUNK_WIDTH + x + 7919, cz * CHUNK_DEPTH + z + 6271, seed);
  const chance = floraChance(biome);
  if ((rng & 0xff) / 255 < chance) voxels[aboveIdx] = pickBiomeFlora(biome, (rng >>> 8) & 0x7);
}

export function placeFlora(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
  sz?: Uint8Array,
  rv?: Uint8Array,
  bk?: Uint8Array,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const idx = x + z * CHUNK_WIDTH;
      if (
        skipColumn(idx, sz, rv, bk) ||
        surface[idx] <= SEA_LEVEL ||
        !hasFlora(biomes[idx] as Biome)
      )
        continue;
      tryPlaceFlora(voxels, x, z, surface[idx], cx, cz, seed, biomes[idx] as Biome);
    }
}

function hasFlora(biome: Biome): boolean {
  return (
    biome === Biome.PLAINS ||
    biome === Biome.FOREST ||
    biome === Biome.BIRCH_FOREST ||
    biome === Biome.TAIGA ||
    biome === Biome.JUNGLE ||
    biome === Biome.SWAMP ||
    biome === Biome.SAVANNA
  );
}

function floraChance(biome: Biome): number {
  if (biome === Biome.TAIGA) return 0.15;
  if (biome === Biome.JUNGLE) return 0.35;
  if (biome === Biome.SWAMP) return 0.2;
  if (biome === Biome.SAVANNA) return 0.12;
  return 0.25;
}

function pickBiomeFlora(biome: Biome, kind: number): BlockType {
  if (biome === Biome.TAIGA) return BlockType.FERN;
  if (biome === Biome.JUNGLE) return kind < 5 ? BlockType.FERN : BlockType.TALL_GRASS;
  if (biome === Biome.SWAMP || biome === Biome.SAVANNA) return BlockType.TALL_GRASS;
  return pickFlora(kind);
}

function pickFlora(kind: number): BlockType {
  if (kind < 4) return BlockType.TALL_GRASS;
  if (kind < 5) return BlockType.FLOWER_RED;
  if (kind < 7) return BlockType.FERN;
  return BlockType.POPPY;
}
