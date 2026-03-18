import { BlockType } from '../block/blockType';
import { type StructureBlock, floor, walls, pillar } from './structureBlueprints';

export function buildWell(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE_BRICKS);
  walls(b, -2, 1, -2, 2, 1, 2, BlockType.COBBLESTONE);
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ])
    pillar(b, x, 1, 3, z, BlockType.COBBLESTONE);
  floor(b, -2, 3, -2, 2, 2, BlockType.PLANKS_OAK);
  floor(b, -1, 0, -1, 1, 1, BlockType.WATER);
  return b;
}

export function buildFarm(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let x = -4; x <= 4; x++) {
    b.push({ rx: x, ry: 1, rz: -4, type: BlockType.FENCE });
    b.push({ rx: x, ry: 1, rz: 4, type: BlockType.FENCE });
  }
  for (let z = -3; z <= 3; z++) {
    b.push({ rx: -4, ry: 1, rz: z, type: BlockType.FENCE });
    b.push({ rx: 4, ry: 1, rz: z, type: BlockType.FENCE });
  }
  for (let z = -3; z <= 3; z += 2)
    for (let x = -3; x <= 3; x++) b.push({ rx: x, ry: 0, rz: z, type: BlockType.FARMLAND });
  for (let x = -3; x <= 3; x++) b.push({ rx: x, ry: 0, rz: 0, type: BlockType.WATER });
  return b;
}

function addVillagePaths(b: StructureBlock[]): void {
  for (let x = -15; x <= 15; x++) b.push({ rx: x, ry: 0, rz: 0, type: BlockType.COBBLESTONE });
  for (let z = -15; z <= 15; z++) b.push({ rx: 0, ry: 0, rz: z, type: BlockType.COBBLESTONE });
}

function buildHouse(
  b: StructureBlock[],
  hx: number,
  hz: number,
  beds: { rx: number; rz: number }[],
): void {
  floor(b, hx - 3, 0, hz - 3, hx + 3, hz + 3, BlockType.PLANKS_OAK);
  walls(b, hx - 3, 1, hz - 3, hx + 3, 3, hz + 3, BlockType.PLANKS_OAK);
  b.push({ rx: hx, ry: 1, rz: hz - 3, type: BlockType.DOOR_OAK });
  b.push({ rx: hx, ry: 2, rz: hz - 3, type: BlockType.DOOR_OAK });
  addHouseWindows(b, hx, hz, 2);
  b.push({ rx: hx - 2, ry: 3, rz: hz, type: BlockType.LANTERN });
  b.push({ rx: hx + 2, ry: 3, rz: hz, type: BlockType.LANTERN });
  // Add beds inside houses
  b.push({ rx: hx - 2, ry: 1, rz: hz + 1, type: BlockType.BED_HEAD });
  b.push({ rx: hx - 2, ry: 1, rz: hz + 2, type: BlockType.BED_FOOT });
  beds.push({ rx: hx - 2, rz: hz + 1 });
  b.push({ rx: hx + 2, ry: 1, rz: hz + 1, type: BlockType.BED_HEAD });
  b.push({ rx: hx + 2, ry: 1, rz: hz + 2, type: BlockType.BED_FOOT });
  beds.push({ rx: hx + 2, rz: hz + 1 });
  addHouseSecondFloor(b, hx, hz);
}

function addHouseWindows(b: StructureBlock[], hx: number, hz: number, y: number): void {
  for (const dx of [-1, 1]) {
    b.push({ rx: hx + 3, ry: y, rz: hz + dx, type: BlockType.GLASS });
    b.push({ rx: hx - 3, ry: y, rz: hz + dx, type: BlockType.GLASS });
    b.push({ rx: hx + dx, ry: y, rz: hz + 3, type: BlockType.GLASS });
  }
}

function addHouseSecondFloor(b: StructureBlock[], hx: number, hz: number): void {
  floor(b, hx - 3, 4, hz - 3, hx + 3, hz + 3, BlockType.PLANKS_OAK);
  walls(b, hx - 3, 5, hz - 3, hx + 3, 7, hz + 3, BlockType.PLANKS_OAK);
  addHouseWindows(b, hx, hz, 6);
  b.push({ rx: hx + 2, ry: 7, rz: hz, type: BlockType.LANTERN });
  floor(b, hx - 4, 8, hz - 4, hx + 4, hz + 4, BlockType.COBBLESTONE);
  pillar(b, hx + 2, 1, 7, hz + 2, BlockType.LADDER);
}

function buildBlacksmith(b: StructureBlock[], ox: number, oz: number): void {
  floor(b, ox - 2, 0, oz - 2, ox + 2, oz + 2, BlockType.COBBLESTONE);
  walls(b, ox - 2, 1, oz - 2, ox + 2, 3, oz + 2, BlockType.COBBLESTONE);
  b.push({ rx: ox, ry: 1, rz: oz - 2, type: BlockType.DOOR_OAK });
  b.push({ rx: ox, ry: 2, rz: oz - 2, type: BlockType.DOOR_OAK });
  floor(b, ox - 3, 4, oz - 3, ox + 3, oz + 3, BlockType.COBBLESTONE);
  b.push({ rx: ox + 1, ry: 1, rz: oz + 1, type: BlockType.LAVA });
  b.push({ rx: ox + 2, ry: 2, rz: oz, type: BlockType.GLASS });
  b.push({ rx: ox - 2, ry: 2, rz: oz, type: BlockType.GLASS });
  b.push({ rx: ox, ry: 3, rz: oz, type: BlockType.LANTERN });
}

function buildMarketStall(b: StructureBlock[], ox: number, oz: number): void {
  for (const [dx, dz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    pillar(b, ox + dx, 1, 3, oz + dz, BlockType.FENCE);
  floor(b, ox - 1, 4, oz - 1, ox + 1, oz + 1, BlockType.WOOL);
  b.push({ rx: ox, ry: 1, rz: oz, type: BlockType.CRAFTING_TABLE });
}

let lastVillageBedPositions: { rx: number; rz: number }[] = [];

export function getLastVillageBedPositions(): { rx: number; rz: number }[] {
  return lastVillageBedPositions;
}

export function buildVillage(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const beds: { rx: number; rz: number }[] = [];
  b.push(...buildWell(hash));
  addVillagePaths(b);
  const housePos: [number, number][] = [
    [-8, -8],
    [8, -8],
    [-8, 8],
  ];
  for (let i = 0; i < housePos.length; i++) {
    const [hx, hz] = housePos[i];
    buildHouse(b, hx, hz, beds);
  }
  buildBlacksmith(b, 8, 8);
  buildMarketStall(b, -12, 0);
  if ((hash & 0x3) > 1) buildMarketStall(b, 12, 0);
  lastVillageBedPositions = beds;
  return b;
}
