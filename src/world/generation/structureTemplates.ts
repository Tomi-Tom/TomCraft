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
export {
  buildGiantCactus,
  buildDesertTemple,
  buildOasis,
  buildRuin,
  buildAbandonedMine,
} from './structureTemplatesDesert';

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
  addOutpostFence(b);
  for (const [tx, tz] of [
    [-8, -8],
    [8, 8],
  ])
    for (const bl of buildWatchtower(hash))
      b.push({ rx: bl.rx + tx, ry: bl.ry, rz: bl.rz + tz, type: bl.type });
  addOutpostWalkway(b);
  addOutpostBarracks(b);
  addOutpostStorage(b);
  return b;
}

function addOutpostFence(b: StructureBlock[]): void {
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
}

function addOutpostWalkway(b: StructureBlock[]): void {
  for (let i = -5; i <= 5; i++) {
    b.push({ rx: i, ry: 12, rz: i, type: BlockType.PLANKS_SPRUCE });
    b.push({ rx: i, ry: 13, rz: i - 1, type: BlockType.FENCE });
    b.push({ rx: i, ry: 13, rz: i + 1, type: BlockType.FENCE });
  }
}

function addOutpostBarracks(b: StructureBlock[]): void {
  floor(b, -3, 0, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  walls(b, -3, 1, -3, 3, 3, 3, BlockType.WOOD_SPRUCE);
  floor(b, -3, 4, -3, 3, 3, BlockType.PLANKS_SPRUCE);
}

function addOutpostStorage(b: StructureBlock[]): void {
  for (let x = 3; x <= 7; x++) {
    b.push({ rx: x, ry: 1, rz: -3, type: BlockType.FENCE });
    b.push({ rx: x, ry: 1, rz: 3, type: BlockType.FENCE });
  }
  for (let z = -2; z <= 2; z++) {
    b.push({ rx: 3, ry: 1, rz: z, type: BlockType.FENCE });
    b.push({ rx: 7, ry: 1, rz: z, type: BlockType.FENCE });
  }
  b.push({ rx: 5, ry: 1, rz: 0, type: BlockType.CRAFTING_TABLE });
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
