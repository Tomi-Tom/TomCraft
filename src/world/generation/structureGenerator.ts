import { CHUNK_WIDTH, CHUNK_DEPTH, SEA_LEVEL } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import { columnHash } from './helpers';
import { setVGlobal } from './pendingDecorations';
import { buildDungeon } from './structureTemplates';
import { getBlueprint, getStructureSize } from './structureLookup';
import { getLastVillageBedPositions } from './structureBlueprintsVillage';
import { adaptToTerrain } from './terrainAdapter';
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
  placeDungeons(voxels, cx, cz, seed);
}

function queueVillagerSpawnsForVillage(info: StructureInfo, originY: number): void {
  const beds = getLastVillageBedPositions().slice(0, 6);
  for (const bp of beds) {
    pendingVillagerSpawns.push({
      wx: info.originWx + bp.rx,
      wy: originY + 1,
      wz: info.originWz + bp.rz,
    });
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
  const lxBase = info.originWx - cx * CHUNK_WIDTH;
  const lzBase = info.originWz - cz * CHUNK_DEPTH;

  // Place foundation fill blocks
  for (const b of placement.fillBlocks) {
    setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
  }
  // Place access stairs
  for (const b of placement.accessStairs) {
    setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
  }
  // Place border blend
  for (const b of placement.borderBlend) {
    setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
  }

  // Clear air above the foundation for the structure
  const hx = Math.floor(info.sizeX / 2),
    hz = Math.floor(info.sizeZ / 2);
  for (let dz = -hz; dz < hz; dz++)
    for (let dx = -hx; dx < hx; dx++)
      for (let y = originY + 1; y <= originY + 15; y++)
        setVGlobal(voxels, cx, cz, lxBase + dx, y, lzBase + dz, BlockType.AIR);

  const hash = columnHash(info.originWx, info.originWz, seed + 777);
  for (const block of getBlueprint(info.biome, info.level, hash)) {
    setVGlobal(
      voxels,
      cx,
      cz,
      lxBase + block.rx,
      originY + block.ry,
      lzBase + block.rz,
      block.type,
    );
  }
  placeStructureChests(voxels, cx, cz, info, originY, hash);
  // Only spawn villagers once — when processing the chunk containing the structure origin
  const originCx = Math.floor(info.originWx / CHUNK_WIDTH);
  const originCz = Math.floor(info.originWz / CHUNK_DEPTH);
  if (info.level === 'C' && cx === originCx && cz === originCz) {
    if (info.biome === Biome.MOUNTAIN || info.biome === Biome.TAIGA) {
      pendingVillagerSpawns.push(
        { wx: info.originWx, wy: originY + 1, wz: info.originWz },
        { wx: info.originWx + 2, wy: originY + 1, wz: info.originWz },
      );
    } else {
      queueVillagerSpawnsForVillage(info, originY);
    }
  }
}

/** Map a biome + structure level to an appropriate loot tag. */
function getLootTag(biome: Biome, level: 'A' | 'B' | 'C'): StructureLootTag {
  switch (biome) {
    case Biome.PLAINS:
    case Biome.SAVANNA:
      return 'village'; // wells, farms, villages
    case Biome.FOREST:
    case Biome.BIRCH_FOREST:
    case Biome.JUNGLE:
    case Biome.SWAMP:
      return level === 'C' ? 'village' : 'cabin'; // hamlets (village-like) or cabins
    case Biome.TAIGA:
      return level === 'C' ? 'outpost' : 'cabin'; // outpost or watchtower/totem
    case Biome.SNOW:
      return level === 'C' ? 'village' : 'cabin'; // snow village or igloo/chalet
    case Biome.DESERT:
      return 'desert_temple'; // giant cactus, desert temple, oasis
    case Biome.MESA:
      return level === 'C' ? 'village' : 'dungeon'; // pueblo or ruins/abandoned mine
    case Biome.MOUNTAIN:
      return level === 'C' ? 'monastery' : 'cabin'; // monastery or cairn/refuge
    default:
      return 'village';
  }
}

function placeStructureChests(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  info: StructureInfo,
  originY: number,
  hash: number,
): void {
  const count = info.level === 'A' ? 1 : info.level === 'B' ? 2 : 3;
  const qx = Math.floor(info.sizeX / 4),
    qz = Math.floor(info.sizeZ / 4);
  const tag = getLootTag(info.biome, info.level);
  for (let i = 0; i < count; i++) {
    const h = columnHash(hash, i * 3137, 0xdead);
    const dx = ((h & 0xff) % (qx * 2 + 1)) - qx;
    const dz = (((h >>> 8) & 0xff) % (qz * 2 + 1)) - qz;
    const wx = info.originWx + dx,
      wz = info.originWz + dz,
      wy = originY + 1;
    const lx = wx - cx * CHUNK_WIDTH,
      lz = wz - cz * CHUNK_DEPTH;
    setVGlobal(voxels, cx, cz, lx, wy, lz, BlockType.CHEST);
    pendingChests.push({ wx, wy, wz, tier: tag, seed: columnHash(wx, wz, hash + i * 1009) });
  }
}

function placeDungeons(voxels: Uint8Array, cx: number, cz: number, seed: number): void {
  const rx = Math.floor(cx / REGION_SIZE),
    rz = Math.floor(cz / REGION_SIZE);
  const hash = columnHash(rx * 3571, rz * 4219, seed + 1337);
  if ((hash & 0xffff) / 0xffff >= 0.15) return;
  const centerWx = rx * REGION_SIZE * CHUNK_WIDTH + ((hash >>> 4) & 0x3f);
  const centerWz = rz * REGION_SIZE * CHUNK_DEPTH + ((hash >>> 10) & 0x3f);
  const dungeonY = 8 + ((hash >>> 16) & 0x1f) % 23;
  const lx = centerWx - cx * CHUNK_WIDTH,
    lz = centerWz - cz * CHUNK_DEPTH;
  let chestIdx = 0;
  for (const block of buildDungeon(hash, dungeonY)) {
    setVGlobal(voxels, cx, cz, lx + block.rx, block.ry, lz + block.rz, block.type);
    if (block.type === BlockType.CHEST) {
      const wx = centerWx + block.rx,
        wz = centerWz + block.rz;
      const chestSeed = columnHash(wx, wz, hash + chestIdx * 1009);
      pendingChests.push({ wx, wy: block.ry, wz, tier: 'dungeon', seed: chestSeed });
      chestIdx++;
    } else if (block.type === BlockType.SPAWNER) {
      const mobTypes = ['zombie', 'skeleton', 'spider'];
      const mobType = mobTypes[hash % 3];
      pendingSpawners.push({
        wx: centerWx + block.rx,
        wy: block.ry,
        wz: centerWz + block.rz,
        mobType,
      });
    }
  }
}
