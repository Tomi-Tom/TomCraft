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

// ─── PLAINS ──────────────────────────────────────────────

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

export function buildVillage(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  b.push(...buildWell(hash));
  for (let x = -15; x <= 15; x++) b.push({ rx: x, ry: 0, rz: 0, type: BlockType.DIRT });
  for (let z = -15; z <= 15; z++) b.push({ rx: 0, ry: 0, rz: z, type: BlockType.DIRT });
  const housePos: [number, number][] = [
    [-8, -8],
    [8, -8],
    [-8, 8],
    [8, 8],
  ];
  const count = 3 + ((hash & 0x3) > 1 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const [hx, hz] = housePos[i];
    floor(b, hx - 2, 0, hz - 2, hx + 2, hz + 2, BlockType.PLANKS_OAK);
    walls(b, hx - 2, 1, hz - 2, hx + 2, 3, hz + 2, BlockType.PLANKS_OAK);
    b.push({ rx: hx, ry: 1, rz: hz - 2, type: BlockType.AIR });
    b.push({ rx: hx, ry: 2, rz: hz - 2, type: BlockType.AIR });
    floor(b, hx - 3, 4, hz - 3, hx + 3, hz + 3, BlockType.COBBLESTONE);
    b.push({ rx: hx + 2, ry: 2, rz: hz, type: BlockType.GLASS });
    b.push({ rx: hx - 2, ry: 2, rz: hz, type: BlockType.GLASS });
    b.push({ rx: hx, ry: 3, rz: hz, type: BlockType.LANTERN });
  }
  return b;
}

// ─── FOREST / BIRCH_FOREST ──────────────────────────────

export function buildLumberCamp(_hash: number, biome: Biome): StructureBlock[] {
  const b: StructureBlock[] = [];
  const log = biome === Biome.BIRCH_FOREST ? BlockType.WOOD_BIRCH : BlockType.WOOD_OAK;
  for (let x = -2; x <= 0; x++)
    for (let y = 1; y <= 2; y++) b.push({ rx: x, ry: y, rz: 0, type: log });
  b.push({ rx: 2, ry: 1, rz: 0, type: BlockType.CRAFTING_TABLE });
  return b;
}

export function roofRow(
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
  const p: [number, number][] = [
    [-4, 4],
    [-3, 5],
    [-2, 6],
    [-1, 6],
    [0, 6],
    [1, 6],
    [2, 6],
    [3, 5],
    [4, 4],
  ];
  for (let dz = -4; dz <= 4; dz++) roofRow(b, dz, planks, p);
  return b;
}

// ─── TAIGA ───────────────────────────────────────────────

export function buildTotem(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  pillar(b, 0, 1, 5, 0, BlockType.WOOD_SPRUCE);
  b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.WOOD_SPRUCE });
  b.push({ rx: 1, ry: 3, rz: 0, type: BlockType.WOOD_SPRUCE });
  b.push({ rx: 0, ry: 5, rz: 0, type: BlockType.LEAVES_SPRUCE });
  return b;
}

export function buildWatchtower(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ])
    pillar(b, x, 1, 8, z, BlockType.WOOD_SPRUCE);
  floor(b, -3, 8, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  walls(b, -3, 9, -3, 3, 9, 3, BlockType.FENCE);
  pillar(b, 0, 1, 7, -2, BlockType.LADDER);
  floor(b, -2, 10, -2, 2, 2, BlockType.PLANKS_SPRUCE);
  return b;
}

export function buildIgloo(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let dy = 0; dy <= 2; dy++) {
    const lr = dy === 2 ? 1 : 3 - dy;
    for (let dx = -lr; dx <= lr; dx++)
      for (let dz = -lr; dz <= lr; dz++)
        if (dx * dx + dz * dz <= lr * lr + 1)
          if (dy === 0 || dy === 2 || Math.abs(dx) === lr || Math.abs(dz) === lr)
            b.push({ rx: dx, ry: dy + 1, rz: dz, type: BlockType.SNOW_BLOCK });
  }
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.AIR });
  floor(b, -2, 0, -2, 2, 2, BlockType.SNOW_BLOCK);
  return b;
}

export function buildChalet(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  floor(b, -3, 0, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  walls(b, -3, 1, -3, 3, 4, 3, BlockType.WOOD_SPRUCE);
  b.push({ rx: 0, ry: 1, rz: -3, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -3, type: BlockType.AIR });
  b.push({ rx: 3, ry: 2, rz: 0, type: BlockType.GLASS });
  b.push({ rx: -3, ry: 2, rz: 0, type: BlockType.GLASS });
  const p: [number, number][] = [
    [-4, 5],
    [-3, 6],
    [-2, 7],
    [-1, 7],
    [0, 7],
    [1, 7],
    [2, 7],
    [3, 6],
    [4, 5],
  ];
  for (let dz = -4; dz <= 4; dz++) roofRow(b, dz, BlockType.PLANKS_SPRUCE, p);
  pillar(b, 2, 5, 8, 2, BlockType.COBBLESTONE);
  return b;
}
