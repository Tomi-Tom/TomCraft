import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT, SEA_LEVEL } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import { columnHash } from './helpers';
import { placeOakTree, placeBirchTree, placeSpruceTree, placeCactus } from './treeGenerator';

/**
 * Place trees on the chunk surface based on biome.
 * surface/biomes arrays are indexed as [x + z * CHUNK_WIDTH].
 */
export function placeTrees(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
  structureZone?: Uint8Array,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const idx = x + z * CHUNK_WIDTH;
      if (structureZone && structureZone[idx]) continue;
      const surf = surface[idx];
      if (surf <= SEA_LEVEL) continue;

      const biome = biomes[idx] as Biome;
      const wx = cx * CHUNK_WIDTH + x;
      const wz = cz * CHUNK_DEPTH + z;
      const hash = columnHash(wx, wz, seed);
      const r1 = (hash & 0xffff) / 0xffff;
      const r2 = ((hash >>> 16) & 0xffff) / 0xffff;

      placeTreeForBiome(voxels, cx, cz, x, surf, z, biome, r1, r2);
    }
  }
}

function placeTreeForBiome(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  x: number,
  surf: number,
  z: number,
  biome: Biome,
  r1: number,
  r2: number,
): void {
  switch (biome) {
    case Biome.FOREST:
      if (r1 < 0.055) placeOakTree(voxels, cx, cz, x, surf, z, 4 + Math.floor(r2 * 3));
      break;
    case Biome.BIRCH_FOREST:
      if (r1 < 0.065) placeBirchTree(voxels, cx, cz, x, surf, z, 5 + Math.floor(r2 * 3));
      break;
    case Biome.TAIGA:
      if (r1 < 0.07) placeSpruceTree(voxels, cx, cz, x, surf, z, 6 + Math.floor(r2 * 4));
      break;
    case Biome.SNOW:
      if (r1 < 0.035) placeSpruceTree(voxels, cx, cz, x, surf, z, 5 + Math.floor(r2 * 4));
      break;
    case Biome.PLAINS:
      if (r1 < 0.012) placeOakTree(voxels, cx, cz, x, surf, z, 4 + Math.floor(r2 * 2));
      break;
    case Biome.DESERT:
      if (r1 < 0.018) placeCactus(voxels, cx, cz, x, surf, z, 1 + Math.floor(r2 * 3));
      break;
    case Biome.MOUNTAIN:
      if (r1 < 0.01) placeSpruceTree(voxels, cx, cz, x, surf, z, 5 + Math.floor(r2 * 3));
      break;
  }
}

/** Place flora (tall grass, flowers, ferns) on valid biome surfaces. */
export function placeFlora(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
  structureZone?: Uint8Array,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const idx = x + z * CHUNK_WIDTH;
      if (structureZone && structureZone[idx]) continue;
      const surf = surface[idx];
      if (surf <= SEA_LEVEL) continue;

      const biome = biomes[idx] as Biome;
      if (!hasFlora(biome)) continue;

      const aboveSurf = surf + 1;
      if (aboveSurf >= CHUNK_HEIGHT) continue;

      const aboveIdx = x + z * CHUNK_WIDTH + aboveSurf * CHUNK_WIDTH * CHUNK_DEPTH;
      if (voxels[aboveIdx] !== BlockType.AIR) continue;

      const wx = cx * CHUNK_WIDTH + x;
      const wz = cz * CHUNK_DEPTH + z;
      const rng = columnHash(wx + 7919, wz + 6271, seed);
      if ((rng & 0xff) / 255 < 0.1) {
        voxels[aboveIdx] = pickFlora((rng >>> 8) & 0x7);
      }
    }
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
