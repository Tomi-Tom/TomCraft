/**
 * @file structureTemplatesExtra.ts
 * @description Pueblo, cairn, refuge and two monastery variants built from blueprint primitives
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { type StructureBlock, box, floor, walls, pillar } from './structureBlueprints';
export { buildDungeon } from './structureTemplatesDungeon';

export function buildPueblo(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let tier = 0; tier < 3; tier++) {
    const size = 8 - tier * 2,
      ox = tier * 2,
      oy = tier * 3;
    const hs = Math.floor(size / 2);
    floor(b, ox - hs, oy, -hs, ox + hs, hs, BlockType.RED_SANDSTONE);
    walls(b, ox - hs, oy + 1, -hs, ox + hs, oy + 2, hs, BlockType.RED_SANDSTONE);
    b.push({ rx: ox, ry: oy + 1, rz: -hs, type: BlockType.AIR });
    b.push({ rx: ox, ry: oy + 2, rz: -hs, type: BlockType.AIR });
  }
  pillar(b, 3, 1, 8, 0, BlockType.LADDER);
  return b;
}

export function buildCairn(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let dy = 0; dy < 4; dy++) {
    const r = 2 - dy;
    if (r < 0) {
      b.push({ rx: 0, ry: dy + 1, rz: 0, type: BlockType.COBBLESTONE });
      continue;
    }
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++)
        b.push({ rx: dx, ry: dy + 1, rz: dz, type: BlockType.COBBLESTONE });
  }
  return b;
}

export function buildRefuge(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE);
  walls(b, -2, 1, -2, 2, 3, 2, BlockType.STONE);
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -2, type: BlockType.AIR });
  floor(b, -3, 4, -3, 3, 3, BlockType.COBBLESTONE);
  pillar(b, 2, 1, 5, 2, BlockType.COBBLESTONE);
  return b;
}

export function buildMonastery(_hash: number): StructureBlock[] {
  return (_hash >>> 0) % 2 === 0 ? buildMonasteryA() : buildMonasteryB();
}

function buildMonasteryA(): StructureBlock[] {
  const b: StructureBlock[] = [];
  monasteryAShell(b);
  monasteryAChapelLibrary(b);
  monasteryADormStorage(b);
  monasteryATorches(b);
  return b;
}

function monasteryAShell(b: StructureBlock[]): void {
  floor(b, -10, 0, -10, 10, 10, BlockType.STONE);
  walls(b, -10, 1, -10, 10, 4, 10, BlockType.STONE_BRICKS);
  floor(b, -10, 5, -10, 10, 10, BlockType.STONE_BRICKS);
  b.push({ rx: 0, ry: 1, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -10, type: BlockType.AIR });
  box(b, -6, 1, -6, 6, 4, 6, BlockType.AIR);
  floor(b, -6, 5, -6, 6, 6, BlockType.AIR);
  for (let x = -6; x <= 6; x += 2) {
    pillar(b, x, 1, 4, -6, BlockType.STONE_BRICKS);
    pillar(b, x, 1, 4, 6, BlockType.STONE_BRICKS);
  }
  for (let z = -4; z <= 4; z += 2) {
    pillar(b, -6, 1, 4, z, BlockType.STONE_BRICKS);
    pillar(b, 6, 1, 4, z, BlockType.STONE_BRICKS);
  }
}

function monasteryAChapelLibrary(b: StructureBlock[]): void {
  walls(b, -10, 1, 3, -7, 4, 3, BlockType.STONE_BRICKS);
  b.push({ rx: -8, ry: 1, rz: 3, type: BlockType.AIR });
  b.push({ rx: -8, ry: 2, rz: 3, type: BlockType.AIR });
  for (let z = 5; z <= 9; z += 2) {
    b.push({ rx: -9, ry: 1, rz: z, type: BlockType.BED_FOOT });
    b.push({ rx: -9, ry: 1, rz: z + 1, type: BlockType.BED_HEAD });
  }
  b.push({ rx: -8, ry: 4, rz: 7, type: BlockType.LANTERN });
  walls(b, 7, 1, 3, 7, 4, 10, BlockType.STONE_BRICKS);
  b.push({ rx: 7, ry: 1, rz: 5, type: BlockType.AIR });
  b.push({ rx: 7, ry: 2, rz: 5, type: BlockType.AIR });
  for (let z = 4; z <= 9; z++) {
    b.push({ rx: 9, ry: 1, rz: z, type: BlockType.PLANKS_OAK });
    b.push({ rx: 9, ry: 2, rz: z, type: BlockType.PLANKS_OAK });
  }
  b.push({ rx: 8, ry: 4, rz: 7, type: BlockType.LANTERN });
}

function monasteryADormStorage(b: StructureBlock[]): void {
  walls(b, -10, 1, -4, -7, 4, -4, BlockType.STONE_BRICKS);
  b.push({ rx: -8, ry: 1, rz: -4, type: BlockType.AIR });
  b.push({ rx: -8, ry: 2, rz: -4, type: BlockType.AIR });
  for (const [bx, bz] of [
    [-9, -9],
    [-9, -7],
    [-8, -9],
    [-8, -7],
  ] as const) {
    b.push({ rx: bx, ry: 1, rz: bz, type: BlockType.BED_FOOT });
    b.push({ rx: bx, ry: 1, rz: bz + 1, type: BlockType.BED_HEAD });
  }
  b.push({ rx: -9, ry: 4, rz: -7, type: BlockType.TORCH });
  walls(b, 7, 1, -10, 7, 4, -4, BlockType.STONE_BRICKS);
  b.push({ rx: 7, ry: 1, rz: -6, type: BlockType.AIR });
  b.push({ rx: 7, ry: 2, rz: -6, type: BlockType.AIR });
  b.push({ rx: 9, ry: 1, rz: -9, type: BlockType.CHEST });
  b.push({ rx: 9, ry: 1, rz: -8, type: BlockType.CHEST });
  b.push({ rx: 8, ry: 4, rz: -7, type: BlockType.TORCH });
}

function monasteryATorches(b: StructureBlock[]): void {
  for (let x = -8; x <= 8; x += 4) {
    b.push({ rx: x, ry: 3, rz: -9, type: BlockType.TORCH });
    b.push({ rx: x, ry: 3, rz: 9, type: BlockType.TORCH });
  }
  for (let z = -8; z <= 8; z += 4) {
    b.push({ rx: -9, ry: 3, rz: z, type: BlockType.TORCH });
    b.push({ rx: 9, ry: 3, rz: z, type: BlockType.TORCH });
  }
}

function buildMonasteryB(): StructureBlock[] {
  const b: StructureBlock[] = [];
  monasteryBShell(b);
  monasteryBInterior(b);
  monasteryBCloister(b);
  monasteryBTorches(b);
  return b;
}

function monasteryBShell(b: StructureBlock[]): void {
  floor(b, -8, 0, -14, 8, 14, BlockType.STONE);
  walls(b, -8, 1, -14, 8, 4, 14, BlockType.STONE_BRICKS);
  floor(b, -8, 5, -14, 8, 14, BlockType.STONE_BRICKS);
  b.push({ rx: 0, ry: 1, rz: -14, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -14, type: BlockType.AIR });
  for (const wz of [-7, 0, 7]) {
    walls(b, -8, 1, wz, 8, 4, wz, BlockType.STONE_BRICKS);
    b.push({ rx: 0, ry: 1, rz: wz, type: BlockType.AIR });
    b.push({ rx: 0, ry: 2, rz: wz, type: BlockType.AIR });
  }
  walls(b, 0, 1, -14, 0, 4, -7, BlockType.STONE_BRICKS);
  b.push({ rx: 0, ry: 1, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -10, type: BlockType.AIR });
}

function monasteryBInterior(b: StructureBlock[]): void {
  b.push({ rx: -7, ry: 1, rz: -13, type: BlockType.CHEST });
  b.push({ rx: -7, ry: 1, rz: -12, type: BlockType.CHEST });
  b.push({ rx: -6, ry: 4, rz: -10, type: BlockType.TORCH });
  for (const bx of [2, 4, 6]) {
    b.push({ rx: bx, ry: 1, rz: -13, type: BlockType.BED_FOOT });
    b.push({ rx: bx, ry: 1, rz: -12, type: BlockType.BED_HEAD });
  }
  b.push({ rx: 2, ry: 1, rz: -10, type: BlockType.BED_FOOT });
  b.push({ rx: 2, ry: 1, rz: -9, type: BlockType.BED_HEAD });
  b.push({ rx: 5, ry: 4, rz: -10, type: BlockType.TORCH });
  for (let z = -5; z <= -2; z += 2) {
    for (const px of [-3, 3]) {
      b.push({ rx: px, ry: 1, rz: z, type: BlockType.BED_FOOT });
      b.push({ rx: px, ry: 1, rz: z + 1, type: BlockType.BED_HEAD });
    }
  }
  b.push({ rx: 0, ry: 4, rz: -3, type: BlockType.LANTERN });
  for (let z = 1; z <= 6; z++) {
    for (const lx of [-7, 7]) {
      b.push({ rx: lx, ry: 1, rz: z, type: BlockType.PLANKS_OAK });
      b.push({ rx: lx, ry: 2, rz: z, type: BlockType.PLANKS_OAK });
    }
  }
  b.push({ rx: 0, ry: 4, rz: 4, type: BlockType.LANTERN });
}

function monasteryBCloister(b: StructureBlock[]): void {
  for (let x = -6; x <= 6; x += 2) {
    pillar(b, x, 1, 4, 8, BlockType.STONE_BRICKS);
    pillar(b, x, 1, 4, 13, BlockType.STONE_BRICKS);
  }
  for (let z = 9; z <= 12; z += 2) {
    pillar(b, -6, 1, 4, z, BlockType.STONE_BRICKS);
    pillar(b, 6, 1, 4, z, BlockType.STONE_BRICKS);
  }
  b.push({ rx: 0, ry: 4, rz: 10, type: BlockType.LANTERN });
}

function monasteryBTorches(b: StructureBlock[]): void {
  for (let x = -6; x <= 6; x += 4) {
    b.push({ rx: x, ry: 3, rz: -13, type: BlockType.TORCH });
    b.push({ rx: x, ry: 3, rz: 13, type: BlockType.TORCH });
  }
  for (let z = -12; z <= 12; z += 4) {
    b.push({ rx: -7, ry: 3, rz: z, type: BlockType.TORCH });
    b.push({ rx: 7, ry: 3, rz: z, type: BlockType.TORCH });
  }
}
