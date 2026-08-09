/**
 * @file structureBlueprints.ts
 * @description Block-shape primitives (box, walls, floor, pillar) plus lumber camp and cabin blueprints
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { Biome } from './biome';

export interface StructureBlock {
  rx: number;
  ry: number;
  rz: number;
  type: BlockType;
}

export function box(
  b: StructureBlock[],
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  type: BlockType,
): void {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++) b.push({ rx: x, ry: y, rz: z, type });
}

export function hollowBox(
  b: StructureBlock[],
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  type: BlockType,
): void {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++)
        if (x === x1 || x === x2 || z === z1 || z === z2 || y === y1 || y === y2)
          b.push({ rx: x, ry: y, rz: z, type });
}

export function floor(
  b: StructureBlock[],
  x1: number,
  y: number,
  z1: number,
  x2: number,
  z2: number,
  type: BlockType,
): void {
  for (let z = z1; z <= z2; z++)
    for (let x = x1; x <= x2; x++) b.push({ rx: x, ry: y, rz: z, type });
}

export function walls(
  b: StructureBlock[],
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  type: BlockType,
): void {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++)
        if (x === x1 || x === x2 || z === z1 || z === z2) b.push({ rx: x, ry: y, rz: z, type });
}

export function pillar(
  b: StructureBlock[],
  x: number,
  y1: number,
  y2: number,
  z: number,
  type: BlockType,
): void {
  for (let y = y1; y <= y2; y++) b.push({ rx: x, ry: y, rz: z, type });
}

export { buildTotem, buildWatchtower, buildIgloo, buildChalet } from './structureBlueprintsExtra';
export { buildWell, buildFarm, buildVillage } from './structureBlueprintsVillage';
export {
  buildWitchHut,
  buildRuinedPortal,
  buildBridge,
  buildLighthouse,
} from './structureBlueprintsNew';

// ─── FOREST / BIRCH_FOREST ──────────────────────────────

export function buildLumberCamp(_hash: number, biome: Biome): StructureBlock[] {
  const b: StructureBlock[] = [];
  const log = biome === Biome.BIRCH_FOREST ? BlockType.WOOD_BIRCH : BlockType.WOOD_OAK;
  for (let x = -2; x <= 0; x++)
    for (let y = 1; y <= 2; y++) b.push({ rx: x, ry: y, rz: 0, type: log });
  b.push({ rx: 2, ry: 1, rz: 0, type: BlockType.CRAFTING_TABLE });
  return b;
}

export function addRoofRow(
  b: StructureBlock[],
  dz: number,
  planks: BlockType,
  profile: ReadonlyArray<[number, number]>,
): void {
  for (const [rx, ry] of profile) b.push({ rx, ry, rz: dz, type: planks });
}

export function buildCabin(_hash: number, biome: Biome): StructureBlock[] {
  const b: StructureBlock[] = [];
  const planks = biome === Biome.BIRCH_FOREST ? BlockType.PLANKS_BIRCH : BlockType.PLANKS_OAK;
  const log = biome === Biome.BIRCH_FOREST ? BlockType.WOOD_BIRCH : BlockType.WOOD_OAK;
  floor(b, -3, 0, -3, 3, 3, planks);
  walls(b, -3, 1, -3, 3, 3, 3, log);
  b.push({ rx: 0, ry: 1, rz: -3, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -3, type: BlockType.AIR });
  b.push({ rx: 3, ry: 2, rz: 0, type: BlockType.GLASS });
  b.push({ rx: -3, ry: 2, rz: 0, type: BlockType.GLASS });
  addCabinInterior(b);
  addCabinChimney(b);
  addCabinRoof(b, planks);
  addCabinGarden(b);
  return b;
}

function addCabinInterior(b: StructureBlock[]): void {
  b.push({ rx: 2, ry: 1, rz: 2, type: BlockType.CRAFTING_TABLE });
  b.push({ rx: 2, ry: 3, rz: 2, type: BlockType.LANTERN });
  b.push({ rx: -2, ry: 3, rz: -2, type: BlockType.LANTERN });
}

function addCabinChimney(b: StructureBlock[]): void {
  pillar(b, -2, 4, 8, 2, BlockType.COBBLESTONE);
  b.push({ rx: -2, ry: 9, rz: 2, type: BlockType.LANTERN });
}

function addCabinRoof(b: StructureBlock[], planks: BlockType): void {
  const p: [number, number][] = [
    [-5, 4],
    [-4, 4],
    [-3, 5],
    [-2, 6],
    [-1, 6],
    [0, 6],
    [1, 6],
    [2, 6],
    [3, 5],
    [4, 4],
    [5, 4],
  ];
  for (let dz = -5; dz <= 5; dz++) addRoofRow(b, dz, planks, p);
}

function addCabinGarden(b: StructureBlock[]): void {
  for (let x = -3; x <= 3; x++) {
    b.push({ rx: x, ry: 1, rz: 5, type: BlockType.FENCE });
    b.push({ rx: x, ry: 1, rz: 8, type: BlockType.FENCE });
  }
  for (let z = 5; z <= 8; z++) {
    b.push({ rx: -3, ry: 1, rz: z, type: BlockType.FENCE });
    b.push({ rx: 3, ry: 1, rz: z, type: BlockType.FENCE });
  }
  b.push({ rx: -1, ry: 1, rz: 6, type: BlockType.FLOWER_RED });
  b.push({ rx: 1, ry: 1, rz: 7, type: BlockType.POPPY });
}
