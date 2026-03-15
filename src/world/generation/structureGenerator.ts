import { CHUNK_WIDTH, CHUNK_DEPTH, SEA_LEVEL } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome, getBiomeSettings } from './biome';
import { columnHash } from './helpers';
import { setVGlobal } from './pendingDecorations';
import { buildDungeon } from './structureTemplates';
import { getBlueprint, getStructureSize } from './structureLookup';

interface StructureInfo {
  originWx: number;
  originWz: number;
  sizeX: number;
  sizeZ: number;
  level: 'A' | 'B' | 'C';
  biome: Biome;
}

const REGION_SIZE = 4;

function getRegionStructure(
  rx: number,
  rz: number,
  seed: number,
  biomeAt: (wx: number, wz: number) => Biome,
): StructureInfo | null {
  const hash = columnHash(rx * 7877, rz * 7919, seed + 999);
  const roll = (hash & 0xffff) / 0xffff;
  let level: 'A' | 'B' | 'C';
  if (roll < 0.1) level = 'C';
  else if (roll < 0.35) level = 'B';
  else if (roll < 0.75) level = 'A';
  else return null;
  const centerWx = rx * REGION_SIZE * CHUNK_WIDTH + (REGION_SIZE * CHUNK_WIDTH) / 2;
  const centerWz = rz * REGION_SIZE * CHUNK_DEPTH + (REGION_SIZE * CHUNK_DEPTH) / 2;
  const offsetX = ((hash >>> 8) & 0xf) - 8;
  const offsetZ = ((hash >>> 12) & 0xf) - 8;
  const originWx = centerWx + offsetX;
  const originWz = centerWz + offsetZ;
  const biome = biomeAt(originWx, originWz);
  const [sizeX, sizeZ] = getStructureSize(biome, level);
  return { originWx, originWz, sizeX, sizeZ, level, biome };
}

export function isInStructureZone(
  wx: number,
  wz: number,
  seed: number,
  biomeAt: (wx: number, wz: number) => Biome,
): boolean {
  const rx = Math.floor(wx / (REGION_SIZE * CHUNK_WIDTH));
  const rz = Math.floor(wz / (REGION_SIZE * CHUNK_DEPTH));
  for (let drx = -1; drx <= 1; drx++)
    for (let drz = -1; drz <= 1; drz++) {
      const info = getRegionStructure(rx + drx, rz + drz, seed, biomeAt);
      if (!info) continue;
      const halfX = Math.floor(info.sizeX / 2);
      const halfZ = Math.floor(info.sizeZ / 2);
      if (
        wx >= info.originWx - halfX &&
        wx < info.originWx + halfX &&
        wz >= info.originWz - halfZ &&
        wz < info.originWz + halfZ
      )
        return true;
    }
  return false;
}

export function placeStructures(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  _surface: Int32Array,
  _biomes: Uint8Array,
  biomeAt: (wx: number, wz: number) => Biome,
  surfaceAt: (wx: number, wz: number) => number,
): void {
  const rx = Math.floor(cx / REGION_SIZE);
  const rz = Math.floor(cz / REGION_SIZE);
  for (let drx = -1; drx <= 1; drx++)
    for (let drz = -1; drz <= 1; drz++) {
      const info = getRegionStructure(rx + drx, rz + drz, seed, biomeAt);
      if (info) placeStructureBlocks(voxels, cx, cz, seed, info, surfaceAt);
    }
  placeDungeons(voxels, cx, cz, seed);
}

function isTerrainEven(
  info: StructureInfo,
  originY: number,
  halfX: number,
  halfZ: number,
  surfaceAt: (wx: number, wz: number) => number,
): boolean {
  const step = Math.max(1, Math.floor(info.sizeX / 4));
  for (let dz = -halfZ; dz < halfZ; dz += step)
    for (let dx = -halfX; dx < halfX; dx += step)
      if (Math.abs(surfaceAt(info.originWx + dx, info.originWz + dz) - originY) > 8) return false;
  return true;
}

function flattenGround(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  info: StructureInfo,
  originY: number,
  halfX: number,
  halfZ: number,
  subsurface: BlockType,
  surfaceAt: (wx: number, wz: number) => number,
): void {
  for (let dz = -halfZ; dz < halfZ; dz++)
    for (let dx = -halfX; dx < halfX; dx++) {
      const wx = info.originWx + dx,
        wz = info.originWz + dz;
      const lx = wx - cx * CHUNK_WIDTH,
        lz = wz - cz * CHUNK_DEPTH;
      const sy = surfaceAt(wx, wz);
      for (let y = sy + 1; y <= originY; y++) setVGlobal(voxels, cx, cz, lx, y, lz, subsurface);
      for (let y = originY + 1; y <= originY + 15; y++)
        setVGlobal(voxels, cx, cz, lx, y, lz, BlockType.AIR);
    }
}

function placeStructureBlocks(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  info: StructureInfo,
  surfaceAt: (wx: number, wz: number) => number,
): void {
  const originY = surfaceAt(info.originWx, info.originWz);
  if (originY <= SEA_LEVEL) return;
  const halfX = Math.floor(info.sizeX / 2);
  const halfZ = Math.floor(info.sizeZ / 2);
  if (!isTerrainEven(info, originY, halfX, halfZ, surfaceAt)) return;
  const hash = columnHash(info.originWx, info.originWz, seed + 777);
  const blocks = getBlueprint(info.biome, info.level, hash);
  const subsurface = getBiomeSettings(info.biome).subsurfaceBlock;
  flattenGround(voxels, cx, cz, info, originY, halfX, halfZ, subsurface, surfaceAt);
  for (const block of blocks) {
    const lx = info.originWx + block.rx - cx * CHUNK_WIDTH;
    const lz = info.originWz + block.rz - cz * CHUNK_DEPTH;
    setVGlobal(voxels, cx, cz, lx, originY + block.ry, lz, block.type);
  }
}

function placeDungeons(voxels: Uint8Array, cx: number, cz: number, seed: number): void {
  const rx = Math.floor(cx / REGION_SIZE);
  const rz = Math.floor(cz / REGION_SIZE);
  const hash = columnHash(rx * 3571, rz * 4219, seed + 1337);
  if ((hash & 0xffff) / 0xffff >= 0.15) return;
  const centerWx = rx * REGION_SIZE * CHUNK_WIDTH + ((hash >>> 4) & 0x3f);
  const centerWz = rz * REGION_SIZE * CHUNK_DEPTH + ((hash >>> 10) & 0x3f);
  const dungeonY = 8 + ((hash >>> 16) & 0x7);
  const lx = centerWx - cx * CHUNK_WIDTH;
  const lz = centerWz - cz * CHUNK_DEPTH;
  for (const block of buildDungeon(hash, dungeonY))
    setVGlobal(voxels, cx, cz, lx + block.rx, block.ry, lz + block.rz, block.type);
}
