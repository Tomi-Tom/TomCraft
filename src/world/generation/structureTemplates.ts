/**
 * @file structureTemplates.ts
 * @description Hamlet, outpost and snow village templates, re-exporting desert and extra blueprint sets
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import {
  type StructureBlock,
  floor,
  walls,
  pillar,
  buildCabin,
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

export function buildOutpost(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addOutpostFence(b);
  addOutpostCentralTower(b);
  addOutpostArmory(b);
  addOutpostBarracks(b);
  addOutpostStorage(b);
  return b;
}

/** Fence perimeter (20x20) with 2-block gate on south side, torches every 4 blocks */
function addOutpostFence(b: StructureBlock[]): void {
  // North and south fence walls (x=-10..10)
  for (let x = -10; x <= 10; x++) {
    pillar(b, x, 1, 2, -10, BlockType.FENCE);
    pillar(b, x, 1, 2, 10, BlockType.FENCE);
  }
  // East and west fence walls (z=-9..9)
  for (let z = -9; z <= 9; z++) {
    pillar(b, -10, 1, 2, z, BlockType.FENCE);
    pillar(b, 10, 1, 2, z, BlockType.FENCE);
  }
  // Gate entrance on south side (2-block gap at x=0,1)
  b.push({ rx: 0, ry: 1, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -10, type: BlockType.AIR });
  b.push({ rx: 1, ry: 1, rz: -10, type: BlockType.AIR });
  b.push({ rx: 1, ry: 2, rz: -10, type: BlockType.AIR });
  // Torches along fence perimeter every 4 blocks
  for (let x = -8; x <= 8; x += 4) {
    b.push({ rx: x, ry: 3, rz: -10, type: BlockType.TORCH });
    b.push({ rx: x, ry: 3, rz: 10, type: BlockType.TORCH });
  }
  for (let z = -8; z <= 8; z += 4) {
    b.push({ rx: -10, ry: 3, rz: z, type: BlockType.TORCH });
    b.push({ rx: 10, ry: 3, rz: z, type: BlockType.TORCH });
  }
}

/** Central tower: 5x5 stone base, 14 tall, hollow with ladders, platform + lanterns at top */
function addOutpostCentralTower(b: StructureBlock[]): void {
  // Solid stone floor
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE);
  // Stone walls for full height
  walls(b, -2, 1, -2, 2, 14, 2, BlockType.STONE);
  // Hollow interior
  for (let y = 1; y <= 13; y++)
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++) b.push({ rx: x, ry: y, rz: z, type: BlockType.AIR });
  // Door on south side
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -2, type: BlockType.AIR });
  // Ladder inside
  pillar(b, 0, 1, 13, 1, BlockType.LADDER);
  // Observation platform at top
  floor(b, -2, 14, -2, 2, 2, BlockType.STONE);
  // Clear above platform
  for (let x = -1; x <= 1; x++)
    for (let z = -1; z <= 1; z++) b.push({ rx: x, ry: 14, rz: z, type: BlockType.AIR });
  // Fence railing around platform edge
  walls(b, -2, 15, -2, 2, 15, 2, BlockType.FENCE);
  // Clear interior of railing
  for (let x = -1; x <= 1; x++)
    for (let z = -1; z <= 1; z++) b.push({ rx: x, ry: 15, rz: z, type: BlockType.AIR });
  // Lanterns at corners
  b.push({ rx: -2, ry: 16, rz: -2, type: BlockType.LANTERN });
  b.push({ rx: 2, ry: 16, rz: -2, type: BlockType.LANTERN });
  b.push({ rx: -2, ry: 16, rz: 2, type: BlockType.LANTERN });
  b.push({ rx: 2, ry: 16, rz: 2, type: BlockType.LANTERN });
  // Torch inside tower
  b.push({ rx: -1, ry: 3, rz: -1, type: BlockType.TORCH });
}

/** Armory building (3x4): crafting table + chest, offset to NW */
function addOutpostArmory(b: StructureBlock[]): void {
  const ox = -7,
    oz = 4;
  floor(b, ox, 0, oz, ox + 2, oz + 3, BlockType.STONE);
  walls(b, ox, 1, oz, ox + 2, 3, oz + 3, BlockType.COBBLESTONE);
  floor(b, ox, 4, oz, ox + 2, oz + 3, BlockType.COBBLESTONE);
  // Door
  b.push({ rx: ox + 1, ry: 1, rz: oz, type: BlockType.AIR });
  b.push({ rx: ox + 1, ry: 2, rz: oz, type: BlockType.AIR });
  // Clear interior
  b.push({ rx: ox + 1, ry: 1, rz: oz + 1, type: BlockType.AIR });
  b.push({ rx: ox + 1, ry: 2, rz: oz + 1, type: BlockType.AIR });
  b.push({ rx: ox + 1, ry: 1, rz: oz + 2, type: BlockType.AIR });
  b.push({ rx: ox + 1, ry: 2, rz: oz + 2, type: BlockType.AIR });
  // Furnishings
  b.push({ rx: ox + 1, ry: 1, rz: oz + 2, type: BlockType.CRAFTING_TABLE });
  b.push({ rx: ox + 1, ry: 1, rz: oz + 1, type: BlockType.CHEST });
  b.push({ rx: ox + 1, ry: 3, rz: oz + 1, type: BlockType.TORCH });
}

/** Barracks building (3x4): 3 beds, offset to NE */
function addOutpostBarracks(b: StructureBlock[]): void {
  const ox = 5,
    oz = 4;
  floor(b, ox, 0, oz, ox + 2, oz + 3, BlockType.STONE);
  walls(b, ox, 1, oz, ox + 2, 3, oz + 3, BlockType.COBBLESTONE);
  floor(b, ox, 4, oz, ox + 2, oz + 3, BlockType.COBBLESTONE);
  // Door
  b.push({ rx: ox + 1, ry: 1, rz: oz, type: BlockType.AIR });
  b.push({ rx: ox + 1, ry: 2, rz: oz, type: BlockType.AIR });
  // Clear interior
  for (let z = oz + 1; z <= oz + 2; z++) {
    b.push({ rx: ox + 1, ry: 1, rz: z, type: BlockType.AIR });
    b.push({ rx: ox + 1, ry: 2, rz: z, type: BlockType.AIR });
  }
  // 3 beds (BED_FOOT at lower z, BED_HEAD at higher z)
  b.push({ rx: ox, ry: 1, rz: oz + 1, type: BlockType.BED_FOOT });
  b.push({ rx: ox, ry: 1, rz: oz + 2, type: BlockType.BED_HEAD });
  b.push({ rx: ox + 1, ry: 1, rz: oz + 1, type: BlockType.BED_FOOT });
  b.push({ rx: ox + 1, ry: 1, rz: oz + 2, type: BlockType.BED_HEAD });
  b.push({ rx: ox + 2, ry: 1, rz: oz + 1, type: BlockType.BED_FOOT });
  b.push({ rx: ox + 2, ry: 1, rz: oz + 2, type: BlockType.BED_HEAD });
  b.push({ rx: ox + 1, ry: 3, rz: oz + 1, type: BlockType.TORCH });
}

/** Storage building (3x4): 2 chests, offset to south */
function addOutpostStorage(b: StructureBlock[]): void {
  const ox = -7,
    oz = -8;
  floor(b, ox, 0, oz, ox + 2, oz + 3, BlockType.STONE);
  walls(b, ox, 1, oz, ox + 2, 3, oz + 3, BlockType.COBBLESTONE);
  floor(b, ox, 4, oz, ox + 2, oz + 3, BlockType.COBBLESTONE);
  // Door
  b.push({ rx: ox + 1, ry: 1, rz: oz + 3, type: BlockType.AIR });
  b.push({ rx: ox + 1, ry: 2, rz: oz + 3, type: BlockType.AIR });
  // Clear interior
  for (let z = oz + 1; z <= oz + 2; z++) {
    b.push({ rx: ox + 1, ry: 1, rz: z, type: BlockType.AIR });
    b.push({ rx: ox + 1, ry: 2, rz: z, type: BlockType.AIR });
  }
  // 2 chests
  b.push({ rx: ox + 1, ry: 1, rz: oz + 1, type: BlockType.CHEST });
  b.push({ rx: ox + 1, ry: 1, rz: oz + 2, type: BlockType.CHEST });
  b.push({ rx: ox + 1, ry: 3, rz: oz + 1, type: BlockType.TORCH });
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
