import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, SEA_LEVEL } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import { columnHash } from './helpers';
import { placeOakTree, placeBirchTree, placeSpruceTree, placeCactus } from './treeGenerator';

type TreeArgs = [Uint8Array, number, number, number, number, number, number];
type TreeFn = (...args: TreeArgs) => void;

const treeDefs: [Biome, number, TreeFn, number, number][] = [
  [Biome.FOREST, 0.055, placeOakTree, 4, 3],
  [Biome.BIRCH_FOREST, 0.065, placeBirchTree, 5, 3],
  [Biome.TAIGA, 0.07, placeSpruceTree, 6, 4],
  [Biome.SNOW, 0.035, placeSpruceTree, 5, 4],
  [Biome.PLAINS, 0.012, placeOakTree, 4, 2],
  [Biome.DESERT, 0.018, placeCactus, 1, 3],
  [Biome.MOUNTAIN, 0.01, placeSpruceTree, 5, 3],
];

function skipColumn(idx: number, sz?: Uint8Array, rv?: Uint8Array, bk?: Uint8Array): boolean {
  return (
    (sz !== undefined && sz[idx] > 0) ||
    (rv !== undefined && rv[idx] > 0) ||
    (bk !== undefined && bk[idx] > 0)
  );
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
): void {
  for (const [b, thresh, fn, hBase, hRange] of treeDefs) {
    if (biome !== b) continue;
    if (r1 < thresh) fn(v, cx, cz, x, surf, z, hBase + Math.floor(r2 * hRange));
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
  placeTreeForBiome(voxels, cx, cz, x, surface[idx], z, biomes[idx] as Biome, r1, r2);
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
      if (skipColumn(idx, sz, rv, bk) || surface[idx] <= SEA_LEVEL) continue;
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
): void {
  const aboveSurf = surf + 1;
  if (aboveSurf >= CHUNK_HEIGHT) return;
  const aboveIdx = x + z * CHUNK_WIDTH + aboveSurf * CHUNK_WIDTH * CHUNK_DEPTH;
  if (voxels[aboveIdx] !== BlockType.AIR) return;
  const rng = columnHash(cx * CHUNK_WIDTH + x + 7919, cz * CHUNK_DEPTH + z + 6271, seed);
  if ((rng & 0xff) / 255 < 0.1) voxels[aboveIdx] = pickFlora((rng >>> 8) & 0x7);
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
      tryPlaceFlora(voxels, x, z, surface[idx], cx, cz, seed);
    }
}

function hasFlora(biome: Biome): boolean {
  return biome === Biome.PLAINS || biome === Biome.FOREST || biome === Biome.BIRCH_FOREST;
}

function pickFlora(kind: number): BlockType {
  if (kind < 3) return BlockType.TALL_GRASS;
  if (kind < 4) return BlockType.FLOWER_RED;
  if (kind < 5) return BlockType.FLOWER_YELLOW;
  if (kind < 6) return BlockType.FERN;
  return BlockType.POPPY;
}
