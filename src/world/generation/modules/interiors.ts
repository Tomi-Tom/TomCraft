/**
 * @file interiors.ts
 * @description Interior furnishing modules: empty, basic, full, workshop and kitchen block layouts
 * @author Tomi-Tom
 */

import { BlockType } from '../../block/blockType';
import type { StructureBlock } from '../structureBlueprints';
import type { ModuleAnchors } from '../moduleBuilder';

export function buildInterior(variant: string, a: ModuleAnchors): StructureBlock[] {
  switch (variant) {
    case 'empty':
      return buildEmpty();
    case 'furnished_basic':
      return buildFurnishedBasic(a);
    case 'furnished_full':
      return buildFurnishedFull(a);
    case 'workshop':
      return buildWorkshop(a);
    case 'kitchen':
      return buildKitchen(a);
    default:
      return buildEmpty();
  }
}

function buildEmpty(): StructureBlock[] {
  return [];
}

/** Basic furnishing: bed + chest + lantern */
function buildFurnishedBasic(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) - 1;
  const hd = Math.floor(a.depth / 2) - 1;
  const fy = a.floorY;

  // Bed in back-left corner
  b.push({ rx: -hw, ry: fy, rz: hd, type: BlockType.BED_HEAD });
  b.push({ rx: -hw, ry: fy, rz: hd - 1, type: BlockType.BED_FOOT });

  // Chest in back-right corner
  b.push({ rx: hw, ry: fy, rz: hd, type: BlockType.CHEST });

  // Lantern on ceiling center
  b.push({ rx: 0, ry: a.roofBaseY - 1, rz: 0, type: BlockType.LANTERN });

  return b;
}

/** Full furnishing: bed + chest + crafting table + furnace + 2 lanterns */
function buildFurnishedFull(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) - 1;
  const hd = Math.floor(a.depth / 2) - 1;
  const fy = a.floorY;

  // Bed in back-left corner
  b.push({ rx: -hw, ry: fy, rz: hd, type: BlockType.BED_HEAD });
  b.push({ rx: -hw, ry: fy, rz: hd - 1, type: BlockType.BED_FOOT });

  // Chest in back-right corner
  b.push({ rx: hw, ry: fy, rz: hd, type: BlockType.CHEST });

  // Crafting table next to chest
  b.push({ rx: hw, ry: fy, rz: hd - 1, type: BlockType.CRAFTING_TABLE });

  // Furnace on left wall
  b.push({ rx: -hw, ry: fy, rz: 0, type: BlockType.FURNACE });

  // Lanterns on ceiling
  b.push({ rx: -1, ry: a.roofBaseY - 1, rz: -1, type: BlockType.LANTERN });
  b.push({ rx: 1, ry: a.roofBaseY - 1, rz: 1, type: BlockType.LANTERN });

  return b;
}

/** Workshop: crafting table + furnace + chest + torches */
function buildWorkshop(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) - 1;
  const hd = Math.floor(a.depth / 2) - 1;
  const fy = a.floorY;

  // Crafting table center-back
  b.push({ rx: 0, ry: fy, rz: hd, type: BlockType.CRAFTING_TABLE });

  // Two furnaces along back wall
  b.push({ rx: -1, ry: fy, rz: hd, type: BlockType.FURNACE });
  b.push({ rx: 1, ry: fy, rz: hd, type: BlockType.FURNACE });

  // Chests along side wall
  b.push({ rx: hw, ry: fy, rz: 0, type: BlockType.CHEST });
  b.push({ rx: hw, ry: fy, rz: 1, type: BlockType.CHEST });

  // Torches on walls
  b.push({ rx: -hw, ry: fy + 2, rz: 0, type: BlockType.TORCH });
  b.push({ rx: hw, ry: fy + 2, rz: -hd, type: BlockType.TORCH });

  // Lantern on ceiling
  b.push({ rx: 0, ry: a.roofBaseY - 1, rz: 0, type: BlockType.LANTERN });

  return b;
}

/** Kitchen: furnace + chest (food storage) + crafting table + lanterns */
function buildKitchen(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) - 1;
  const hd = Math.floor(a.depth / 2) - 1;
  const fy = a.floorY;

  // Furnaces along back wall (cooking stations)
  b.push({ rx: -1, ry: fy, rz: hd, type: BlockType.FURNACE });
  b.push({ rx: 0, ry: fy, rz: hd, type: BlockType.FURNACE });

  // Crafting table as prep station
  b.push({ rx: 1, ry: fy, rz: hd, type: BlockType.CRAFTING_TABLE });

  // Food storage chest
  b.push({ rx: hw, ry: fy, rz: 0, type: BlockType.CHEST });

  // Bed in corner (cook's quarters)
  b.push({ rx: -hw, ry: fy, rz: -hd, type: BlockType.BED_HEAD });
  b.push({ rx: -hw, ry: fy, rz: -hd + 1, type: BlockType.BED_FOOT });

  // Lanterns
  b.push({ rx: 0, ry: a.roofBaseY - 1, rz: 0, type: BlockType.LANTERN });
  b.push({ rx: -hw, ry: a.roofBaseY - 1, rz: hd, type: BlockType.LANTERN });

  return b;
}
