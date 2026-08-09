/**
 * @file structureGenerator.ts
 * @description Picks per-region structures, fits them to terrain and queues chests, spawners and villagers
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, SEA_LEVEL } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import { columnHash } from './helpers';
import { setVGlobal } from './pendingDecorations';
import { getBlueprint, getStructureSize } from './structureLookup';
import { getLastVillageBedPositions } from './structureBlueprintsVillage';
import { adaptToTerrain } from './terrainAdapter';
import { placeStructureChests, placeDungeons } from './structureLoot';
import type { StructureLootTag } from '../../gameplay/data/lootTables';

export interface ChestPlacement {
  wx: number;
  wy: number;
  wz: number;
  tier: 'A' | 'B' | 'C' | StructureLootTag;
  seed: number;
}
export interface SpawnerPlacement {
  wx: number;
  wy: number;
  wz: number;
  mobType: string;
}
export interface VillagerSpawn {
  wx: number;
  wy: number;
  wz: number;
}

let pendingChests: ChestPlacement[] = [];
let pendingSpawners: SpawnerPlacement[] = [];
let pendingVillagerSpawns: VillagerSpawn[] = [];

export function collectPendingChests(): ChestPlacement[] {
  const r = pendingChests;
  pendingChests = [];
  return r;
}
export function collectPendingSpawners(): SpawnerPlacement[] {
  const r = pendingSpawners;
  pendingSpawners = [];
  return r;
}
export function collectPendingVillagerSpawns(): VillagerSpawn[] {
  const r = pendingVillagerSpawns;
  pendingVillagerSpawns = [];
  return r;
}

interface StructureInfo {
  originWx: number;
  originWz: number;
  sizeX: number;
  sizeZ: number;
  level: 'A' | 'B' | 'C';
  biome: Biome;
}
type BiomeFn = (wx: number, wz: number) => Biome;
type SurfaceFn = (wx: number, wz: number) => number;
const REGION_SIZE = 4;

function getRegionStructure(
  rx: number,
  rz: number,
  seed: number,
  biomeAt: BiomeFn,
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
  const originWx = centerWx + (((hash >>> 8) & 0xf) - 8);
  const originWz = centerWz + (((hash >>> 12) & 0xf) - 8);
  const biome = biomeAt(originWx, originWz);
  const [sizeX, sizeZ] = getStructureSize(biome, level);
  return { originWx, originWz, sizeX, sizeZ, level, biome };
}

export function isInStructureZone(wx: number, wz: number, seed: number, biomeAt: BiomeFn): boolean {
  const rx = Math.floor(wx / (REGION_SIZE * CHUNK_WIDTH));
  const rz = Math.floor(wz / (REGION_SIZE * CHUNK_DEPTH));
  for (let drx = -1; drx <= 1; drx++)
    for (let drz = -1; drz <= 1; drz++) {
      const info = getRegionStructure(rx + drx, rz + drz, seed, biomeAt);
      if (!info) continue;
      const hx = Math.floor(info.sizeX / 2),
        hz = Math.floor(info.sizeZ / 2);
      if (
        wx >= info.originWx - hx &&
        wx < info.originWx + hx &&
        wz >= info.originWz - hz &&
        wz < info.originWz + hz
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
  biomeAt: BiomeFn,
  surfaceAt: SurfaceFn,
): void {
  const rx = Math.floor(cx / REGION_SIZE),
    rz = Math.floor(cz / REGION_SIZE);
  for (let drx = -1; drx <= 1; drx++)
    for (let drz = -1; drz <= 1; drz++) {
      const info = getRegionStructure(rx + drx, rz + drz, seed, biomeAt);
      if (info) placeStructureBlocks(voxels, cx, cz, seed, info, surfaceAt);
    }
  placeDungeons(voxels, cx, cz, seed, pendingChests, pendingSpawners);
}

function queueVillagerSpawnsForVillage(info: StructureInfo, originY: number): void {
  const beds = getLastVillageBedPositions().slice(0, 3);
  for (const bp of beds) {
    pendingVillagerSpawns.push({
      wx: info.originWx + bp.rx,
      wy: originY + 1,
      wz: info.originWz + bp.rz,
    });
  }
}

function placeFoundation(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  placement: ReturnType<typeof adaptToTerrain>,
  lxBase: number,
  lzBase: number,
  originY: number,
  info: StructureInfo,
): void {
  for (const b of placement.fillBlocks)
    setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
  for (const b of placement.accessStairs)
    setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
  for (const b of placement.borderBlend)
    setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
  const hx = Math.floor(info.sizeX / 2),
    hz = Math.floor(info.sizeZ / 2);
  for (let dz = -hz; dz < hz; dz++)
    for (let dx = -hx; dx < hx; dx++)
      for (let y = originY + 1; y <= originY + 15; y++)
        setVGlobal(voxels, cx, cz, lxBase + dx, y, lzBase + dz, BlockType.AIR);
}

function tryQueueVillagers(cx: number, cz: number, info: StructureInfo, originY: number): void {
  const originCx = Math.floor(info.originWx / CHUNK_WIDTH);
  const originCz = Math.floor(info.originWz / CHUNK_DEPTH);
  if (info.level !== 'C' || cx !== originCx || cz !== originCz) return;
  if (info.biome === Biome.MOUNTAIN || info.biome === Biome.TAIGA) {
    pendingVillagerSpawns.push({ wx: info.originWx, wy: originY + 1, wz: info.originWz });
  } else {
    queueVillagerSpawnsForVillage(info, originY);
  }
}

function placeStructureBlocks(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  info: StructureInfo,
  surfaceAt: SurfaceFn,
): void {
  const centerY = surfaceAt(info.originWx, info.originWz);
  if (centerY <= SEA_LEVEL) return;
  const placement = adaptToTerrain(
    info.originWx,
    info.originWz,
    info.sizeX,
    info.sizeZ,
    surfaceAt,
    info.biome,
  );
  if (placement.strategy === 'rejected') return;
  const originY = placement.baseY;
  const lxBase = info.originWx - cx * CHUNK_WIDTH,
    lzBase = info.originWz - cz * CHUNK_DEPTH;
  placeFoundation(voxels, cx, cz, placement, lxBase, lzBase, originY, info);
  const hash = columnHash(info.originWx, info.originWz, seed + 777);
  for (const block of getBlueprint(info.biome, info.level, hash))
    setVGlobal(
      voxels,
      cx,
      cz,
      lxBase + block.rx,
      originY + block.ry,
      lzBase + block.rz,
      block.type,
    );
  placeStructureChests(
    voxels,
    cx,
    cz,
    info.originWx,
    info.originWz,
    info.sizeX,
    info.sizeZ,
    info.biome,
    info.level,
    originY,
    hash,
    pendingChests,
  );
  tryQueueVillagers(cx, cz, info, originY);
}
