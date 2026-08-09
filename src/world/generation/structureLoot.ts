/**
 * @file structureLoot.ts
 * @description Places structure chests using biome loot tags and scatters dungeons with spawners
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import { columnHash } from './helpers';
import { setVGlobal } from './pendingDecorations';
import { buildDungeon } from './structureTemplates';
import type { StructureLootTag } from '../../gameplay/data/lootTables';
import type { ChestPlacement, SpawnerPlacement } from './structureGenerator';

const REGION_SIZE = 4;
const DUNGEON_MOBS = ['zombie', 'skeleton', 'spider'];

const LOOT_TAGS: Partial<Record<Biome, [StructureLootTag, StructureLootTag]>> = {
  [Biome.PLAINS]: ['village', 'village'],
  [Biome.SAVANNA]: ['village', 'village'],
  [Biome.FOREST]: ['cabin', 'village'],
  [Biome.BIRCH_FOREST]: ['cabin', 'village'],
  [Biome.JUNGLE]: ['cabin', 'village'],
  [Biome.SWAMP]: ['cabin', 'village'],
  [Biome.TAIGA]: ['cabin', 'outpost'],
  [Biome.SNOW]: ['cabin', 'village'],
  [Biome.DESERT]: ['desert_temple', 'desert_temple'],
  [Biome.MESA]: ['dungeon', 'village'],
  [Biome.MOUNTAIN]: ['cabin', 'monastery'],
};

function getLootTag(biome: Biome, level: 'A' | 'B' | 'C'): StructureLootTag {
  const pair = LOOT_TAGS[biome];
  return pair ? pair[level === 'C' ? 1 : 0] : 'village';
}

export function placeStructureChests(
  v: Uint8Array,
  cx: number,
  cz: number,
  originWx: number,
  originWz: number,
  sizeX: number,
  sizeZ: number,
  biome: Biome,
  level: 'A' | 'B' | 'C',
  oy: number,
  hash: number,
  chests: ChestPlacement[],
): void {
  const count = level === 'A' ? 1 : level === 'B' ? 2 : 3;
  const qx = Math.floor(sizeX / 4),
    qz = Math.floor(sizeZ / 4);
  const tag = getLootTag(biome, level);
  for (let i = 0; i < count; i++) {
    const h = columnHash(hash, i * 3137, 0xdead);
    const dx = ((h & 0xff) % (qx * 2 + 1)) - qx,
      dz = (((h >>> 8) & 0xff) % (qz * 2 + 1)) - qz;
    const wx = originWx + dx,
      wz = originWz + dz,
      wy = oy + 1;
    setVGlobal(v, cx, cz, wx - cx * CHUNK_WIDTH, wy, wz - cz * CHUNK_DEPTH, BlockType.CHEST);
    chests.push({ wx, wy, wz, tier: tag, seed: columnHash(wx, wz, hash + i * 1009) });
  }
}

export function placeDungeons(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  chests: ChestPlacement[],
  spawners: SpawnerPlacement[],
): void {
  const rx = Math.floor(cx / REGION_SIZE),
    rz = Math.floor(cz / REGION_SIZE);
  const hash = columnHash(rx * 3571, rz * 4219, seed + 1337);
  if ((hash & 0xffff) / 0xffff >= 0.15) return;
  const centerWx = rx * REGION_SIZE * CHUNK_WIDTH + ((hash >>> 4) & 0x3f);
  const centerWz = rz * REGION_SIZE * CHUNK_DEPTH + ((hash >>> 10) & 0x3f);
  const dungeonY = 8 + (((hash >>> 16) & 0x1f) % 23);
  const lx = centerWx - cx * CHUNK_WIDTH,
    lz = centerWz - cz * CHUNK_DEPTH;
  let chestIdx = 0;
  for (const block of buildDungeon(hash, dungeonY)) {
    setVGlobal(voxels, cx, cz, lx + block.rx, block.ry, lz + block.rz, block.type);
    if (block.type === BlockType.CHEST) {
      const wx = centerWx + block.rx,
        wz = centerWz + block.rz;
      chests.push({
        wx,
        wy: block.ry,
        wz,
        tier: 'dungeon',
        seed: columnHash(wx, wz, hash + chestIdx * 1009),
      });
      chestIdx++;
    } else if (block.type === BlockType.SPAWNER) {
      spawners.push({
        wx: centerWx + block.rx,
        wy: block.ry,
        wz: centerWz + block.rz,
        mobType: DUNGEON_MOBS[hash % 3],
      });
    }
  }
}
