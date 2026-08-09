/**
 * @file exteriors.ts
 * @description Exterior structure modules: garden, porch, chimney, lantern posts and hay bale stacks
 * @author Tomi-Tom
 */

import { BlockType } from '../../block/blockType';
import type { StructureBlock } from '../structureBlueprints';
import type { ModuleAnchors } from '../moduleBuilder';

export function buildExterior(variant: string, a: ModuleAnchors): StructureBlock[] {
  switch (variant) {
    case 'garden':
      return buildGarden(a);
    case 'porch':
      return buildPorch(a);
    case 'chimney':
      return buildChimney(a);
    case 'lantern_posts':
      return buildLanternPosts(a);
    case 'hay_bales':
      return buildHayBales(a);
    default:
      return [];
  }
}

/** Garden: fence perimeter + flowers behind the structure */
function buildGarden(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2);
  const hd = Math.floor(a.depth / 2);
  const fy = a.floorY;

  // Fence perimeter behind structure (back garden)
  const gardenZ1 = hd + 1;
  const gardenZ2 = hd + 4;
  for (let x = -hw; x <= hw; x++) {
    b.push({ rx: x, ry: fy, rz: gardenZ1, type: BlockType.FENCE });
    b.push({ rx: x, ry: fy, rz: gardenZ2, type: BlockType.FENCE });
  }
  for (let z = gardenZ1; z <= gardenZ2; z++) {
    b.push({ rx: -hw, ry: fy, rz: z, type: BlockType.FENCE });
    b.push({ rx: hw, ry: fy, rz: z, type: BlockType.FENCE });
  }

  // Flowers inside the garden
  b.push({ rx: -1, ry: fy, rz: gardenZ1 + 1, type: BlockType.FLOWER_RED });
  b.push({ rx: 0, ry: fy, rz: gardenZ1 + 2, type: BlockType.POPPY });
  b.push({ rx: 1, ry: fy, rz: gardenZ1 + 1, type: BlockType.FLOWER_RED });
  b.push({ rx: -1, ry: fy, rz: gardenZ1 + 2, type: BlockType.POPPY });

  return b;
}

/** Porch: slab overhang in front of the door */
function buildPorch(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2);
  const hd = Math.floor(a.depth / 2);
  const fy = a.floorY;

  // Slab platform in front of door
  const porchZ = -hd - 1;
  for (let x = -hw; x <= hw; x++) {
    b.push({ rx: x, ry: 0, rz: porchZ, type: BlockType.SLAB_OAK });
  }

  // Slab overhang above porch
  for (let x = -hw; x <= hw; x++) {
    b.push({ rx: x, ry: fy + 2, rz: porchZ, type: BlockType.SLAB_OAK });
  }

  // Support posts
  b.push({ rx: -hw, ry: fy, rz: porchZ, type: BlockType.FENCE });
  b.push({ rx: -hw, ry: fy + 1, rz: porchZ, type: BlockType.FENCE });
  b.push({ rx: hw, ry: fy, rz: porchZ, type: BlockType.FENCE });
  b.push({ rx: hw, ry: fy + 1, rz: porchZ, type: BlockType.FENCE });

  return b;
}

/** Chimney: cobblestone pillar rising from the roof */
function buildChimney(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) - 1;
  const hd = Math.floor(a.depth / 2) - 1;

  // Cobblestone pillar from floor to above roof
  const chimneyX = hw;
  const chimneyZ = hd;
  for (let y = a.floorY; y <= a.roofBaseY + 3; y++) {
    b.push({ rx: chimneyX, ry: y, rz: chimneyZ, type: BlockType.COBBLESTONE });
  }

  return b;
}

/** Lantern posts: fence + lantern at each corner */
function buildLanternPosts(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) + 1;
  const hd = Math.floor(a.depth / 2) + 1;
  const fy = a.floorY;

  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [-hw, hd],
    [hw, hd],
  ];

  for (const [cx, cz] of corners) {
    b.push({ rx: cx, ry: fy, rz: cz, type: BlockType.FENCE });
    b.push({ rx: cx, ry: fy + 1, rz: cz, type: BlockType.FENCE });
    b.push({ rx: cx, ry: fy + 2, rz: cz, type: BlockType.LANTERN });
  }

  return b;
}

/** Hay bales: decorative stacks near the structure */
function buildHayBales(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) + 2;
  const hd = Math.floor(a.depth / 2);
  const fy = a.floorY;

  // Hay bale stacks (using WOOL as hay bale substitute)
  // Stack on the right side
  b.push({ rx: hw, ry: fy, rz: 0, type: BlockType.WOOL });
  b.push({ rx: hw, ry: fy, rz: 1, type: BlockType.WOOL });
  b.push({ rx: hw, ry: fy + 1, rz: 0, type: BlockType.WOOL });

  // Stack on the left side
  b.push({ rx: -hw, ry: fy, rz: hd - 1, type: BlockType.WOOL });
  b.push({ rx: -hw, ry: fy, rz: hd, type: BlockType.WOOL });

  return b;
}
