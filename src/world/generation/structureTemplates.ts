import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import {
  type StructureBlock,
  floor,
  walls,
  pillar,
  buildCabin,
  buildWatchtower,
  buildChalet,
} from './structureBlueprints';

export {
  buildPueblo,
  buildCairn,
  buildRefuge,
  buildMonastery,
  buildDungeon,
} from './structureTemplatesExtra';

export function buildHamlet(hash: number, biome: Biome): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let x = -10; x <= 10; x++) b.push({ rx: x, ry: 0, rz: 0, type: BlockType.DIRT });
  const count = 2 + (hash & 1);
  const positions: [number, number][] = [
    [-6, -5],
    [6, -5],
    [0, 6],
  ];
  for (let i = 0; i < count; i++) {
    const [ox, oz] = positions[i];
    for (const bl of buildCabin(hash + i, biome))
      b.push({ rx: bl.rx + ox, ry: bl.ry, rz: bl.rz + oz, type: bl.type });
  }
  for (let x = -10; x <= 10; x += 3) {
    b.push({ rx: x, ry: 1, rz: 1, type: BlockType.FENCE });
    b.push({ rx: x, ry: 1, rz: -1, type: BlockType.FENCE });
  }
  return b;
}

export function buildOutpost(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let x = -9; x <= 9; x++) {
    pillar(b, x, 1, 3, -9, BlockType.FENCE);
    pillar(b, x, 1, 3, 9, BlockType.FENCE);
  }
  for (let z = -8; z <= 8; z++) {
    pillar(b, -9, 1, 3, z, BlockType.FENCE);
    pillar(b, 9, 1, 3, z, BlockType.FENCE);
  }
  b.push({ rx: 0, ry: 1, rz: -9, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -9, type: BlockType.AIR });
  for (const [tx, tz] of [
    [-8, -8],
    [8, 8],
  ])
    for (const bl of buildWatchtower(hash))
      b.push({ rx: bl.rx + tx, ry: bl.ry, rz: bl.rz + tz, type: bl.type });
  floor(b, -3, 0, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  walls(b, -3, 1, -3, 3, 3, 3, BlockType.WOOD_SPRUCE);
  floor(b, -3, 4, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  return b;
}

export function buildSnowVillage(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let x = -12; x <= 12; x++) b.push({ rx: x, ry: 0, rz: 0, type: BlockType.SNOW_BLOCK });
  const positions: [number, number][] = [
    [-7, -6],
    [7, -6],
    [-7, 6],
    [7, 6],
  ];
  const count = 3 + (hash & 1);
  for (let i = 0; i < count; i++) {
    const [ox, oz] = positions[i];
    for (const bl of buildChalet(hash + i))
      b.push({ rx: bl.rx + ox, ry: bl.ry, rz: bl.rz + oz, type: bl.type });
  }
  for (let x = -10; x <= 10; x += 5) b.push({ rx: x, ry: 1, rz: 1, type: BlockType.LANTERN });
  return b;
}

export function buildGiantCactus(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const h = 4 + (hash & 0x3);
  pillar(b, 0, 1, h, 0, BlockType.CACTUS);
  if (h > 4) {
    b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.CACTUS });
    b.push({ rx: -1, ry: 4, rz: 0, type: BlockType.CACTUS });
  }
  b.push({ rx: 1, ry: h - 1, rz: 0, type: BlockType.CACTUS });
  return b;
}

export function buildDesertTemple(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addTempleUpper(b);
  addTempleLower(b);
  return b;
}

function addTempleUpper(b: StructureBlock[]): void {
  floor(b, -4, 0, -4, 4, 4, BlockType.SANDSTONE);
  walls(b, -4, 1, -4, 4, 5, 4, BlockType.SANDSTONE);
  for (const [x, z] of [
    [-4, -4],
    [4, -4],
    [-4, 4],
    [4, 4],
  ])
    pillar(b, x, 5, 8, z, BlockType.SANDSTONE);
  pillar(b, -2, 1, 5, -4, BlockType.SANDSTONE);
  pillar(b, 2, 1, 5, -4, BlockType.SANDSTONE);
  b.push({ rx: 0, ry: 1, rz: -4, type: BlockType.DOOR_OAK });
  for (let y = 2; y <= 3; y++) b.push({ rx: 0, ry: y, rz: -4, type: BlockType.AIR });
  floor(b, -4, 7, -4, 4, 4, BlockType.SANDSTONE);
}

function addTempleLower(b: StructureBlock[]): void {
  for (let y = -1; y >= -5; y--) {
    b.push({ rx: 0, ry: y, rz: 0, type: BlockType.AIR });
    b.push({ rx: 0, ry: y, rz: -1, type: BlockType.AIR });
  }
  pillar(b, 1, -5, 0, 0, BlockType.LADDER);
  floor(b, -3, -6, -3, 3, 3, BlockType.SANDSTONE);
  walls(b, -3, -5, -3, 3, -2, 3, BlockType.SANDSTONE);
  b.push({ rx: -2, ry: -4, rz: -2, type: BlockType.LANTERN });
  b.push({ rx: 2, ry: -4, rz: 2, type: BlockType.LANTERN });
}

function addOasisTerrain(b: StructureBlock[]): void {
  for (let dx = -5; dx <= 5; dx++)
    for (let dz = -5; dz <= 5; dz++) {
      const d = dx * dx + dz * dz;
      if (d <= 10) b.push({ rx: dx, ry: 0, rz: dz, type: BlockType.WATER });
      else if (d <= 25) b.push({ rx: dx, ry: 0, rz: dz, type: BlockType.SAND });
    }
}

function addOasisPalms(b: StructureBlock[]): void {
  for (const [px, pz] of [
    [5, 0],
    [-5, 3],
    [0, -6],
  ]) {
    pillar(b, px, 1, 5, pz, BlockType.WOOD_OAK);
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        if (Math.abs(dx) + Math.abs(dz) <= 2)
          b.push({ rx: px + dx, ry: 6, rz: pz + dz, type: BlockType.LEAVES_OAK });
  }
}

export function buildOasis(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addOasisTerrain(b);
  addOasisPalms(b);
  for (let dx = 7; dx <= 10; dx++) {
    for (let dz = -2; dz <= 2; dz++) b.push({ rx: dx, ry: 1, rz: dz, type: BlockType.FENCE });
    b.push({ rx: dx, ry: 2, rz: 0, type: BlockType.WOOL });
  }
  floor(b, 7, 3, -2, 10, 2, BlockType.WOOL);
  return b;
}

export function buildRuin(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let x = -2; x <= 2; x++)
    pillar(b, x, 1, 1 + (((hash + x) >>> 0) & 1), -2, BlockType.RED_SANDSTONE);
  for (let z = -1; z <= 2; z++)
    pillar(b, -2, 1, 1 + (((hash + z) >>> 0) & 1), z, BlockType.RED_SANDSTONE);
  return b;
}

export function buildAbandonedMine(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  pillar(b, -1, 1, 3, 0, BlockType.WOOD_OAK);
  pillar(b, 1, 1, 3, 0, BlockType.WOOD_OAK);
  b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  b.push({ rx: 0, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  b.push({ rx: 1, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  for (let dz = 1; dz <= 4; dz++) {
    b.push({ rx: 0, ry: 1, rz: dz, type: BlockType.AIR });
    b.push({ rx: 0, ry: 2, rz: dz, type: BlockType.AIR });
    if (dz % 2 === 0) {
      pillar(b, -1, 1, 3, dz, BlockType.WOOD_OAK);
      pillar(b, 1, 1, 3, dz, BlockType.WOOD_OAK);
      b.push({ rx: 0, ry: 3, rz: dz, type: BlockType.PLANKS_OAK });
    }
  }
  return b;
}
