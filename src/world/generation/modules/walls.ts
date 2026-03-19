import { BlockType } from '../../block/blockType';
import type { StructureBlock } from '../structureBlueprints';
import type { ModuleAnchors } from '../moduleBuilder';

export function buildWalls(variant: string, a: ModuleAnchors, _hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  const block = wallBlock(variant);
  for (let y = a.floorY; y < a.roofBaseY; y++) {
    for (let x = -hw; x <= hw; x++) {
      for (let z = -hd; z <= hd; z++) {
        if (x > -hw && x < hw && z > -hd && z < hd) continue; // interior
        b.push({ rx: x, ry: y, rz: z, type: block });
      }
    }
  }
  // Door opening (front center, 2 blocks tall)
  const dr = a.doorPos;
  b.push({ rx: dr.rx, ry: a.floorY, rz: -hd, type: doorBlock(variant) });
  b.push({ rx: dr.rx, ry: a.floorY + 1, rz: -hd, type: BlockType.AIR });
  // Windows (1 per side at height floorY+2)
  const wy = a.floorY + 2;
  if (a.width >= 5) {
    b.push({ rx: 0, ry: wy, rz: hd, type: BlockType.GLASS }); // back
    b.push({ rx: -hw, ry: wy, rz: 0, type: BlockType.GLASS }); // left
    b.push({ rx: hw, ry: wy, rz: 0, type: BlockType.GLASS }); // right
  }
  return b;
}

function wallBlock(v: string): BlockType {
  switch (v) {
    case 'oak_walls':
      return BlockType.PLANKS_OAK;
    case 'birch_walls':
      return BlockType.PLANKS_BIRCH;
    case 'spruce_walls':
      return BlockType.PLANKS_SPRUCE;
    case 'stone_walls':
      return BlockType.COBBLESTONE;
    case 'mixed_walls':
      return BlockType.STONE_BRICKS;
    default:
      return BlockType.PLANKS_OAK;
  }
}

function doorBlock(v: string): BlockType {
  switch (v) {
    case 'birch_walls':
      return BlockType.DOOR_BIRCH;
    case 'spruce_walls':
      return BlockType.DOOR_SPRUCE;
    default:
      return BlockType.DOOR_OAK;
  }
}
