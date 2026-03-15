import { BlockType } from '../block/blockType';
import { type StructureBlock, hollowBox, box, floor, walls, pillar } from './structureBlueprints';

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
  const b: StructureBlock[] = [];
  walls(b, -10, 1, -10, 10, 4, 10, BlockType.STONE_BRICKS);
  b.push({ rx: 0, ry: 1, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 3, rz: -10, type: BlockType.AIR });
  floor(b, -5, 0, 2, 5, 8, BlockType.STONE_BRICKS);
  walls(b, -5, 1, 2, 5, 5, 8, BlockType.STONE_BRICKS);
  floor(b, -5, 6, 2, 5, 8, BlockType.STONE_BRICKS);
  walls(b, -2, 1, -8, 2, 8, -4, BlockType.STONE_BRICKS);
  floor(b, -2, 9, -8, 2, -4, BlockType.STONE_BRICKS);
  for (let y = 3; y <= 7; y += 2) {
    b.push({ rx: 2, ry: y, rz: -6, type: BlockType.GLASS });
    b.push({ rx: -2, ry: y, rz: -6, type: BlockType.GLASS });
  }
  return b;
}

export function buildDungeon(_hash: number, baseY: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  hollowBox(b, -3, baseY, -3, 3, baseY + 4, 3, BlockType.STONE_BRICKS);
  box(b, -2, baseY + 1, -2, 2, baseY + 3, 2, BlockType.AIR);
  for (let dx = -2; dx <= 2; dx += 2)
    for (let dz = -2; dz <= 2; dz += 2)
      b.push({ rx: dx, ry: baseY, rz: dz, type: BlockType.MOSSY_STONE_BRICKS });
  for (const [dx, dz] of [
    [0, -3],
    [0, 3],
  ]) {
    b.push({ rx: dx, ry: baseY + 1, rz: dz, type: BlockType.AIR });
    b.push({ rx: dx, ry: baseY + 2, rz: dz, type: BlockType.AIR });
  }
  return b;
}
