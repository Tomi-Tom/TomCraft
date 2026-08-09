/**
 * @file roofs.ts
 * @description Roof modules producing flat, gable, hip, A-frame and overhang shapes from module anchors
 * @author Tomi-Tom
 */

import { BlockType } from '../../block/blockType';
import type { StructureBlock } from '../structureBlueprints';
import type { ModuleAnchors } from '../moduleBuilder';

export function buildRoof(variant: string, a: ModuleAnchors): StructureBlock[] {
  switch (variant) {
    case 'flat':
      return buildFlatRoof(a);
    case 'gable':
      return buildGableRoof(a);
    case 'hip':
      return buildHipRoof(a);
    case 'a_frame':
      return buildAFrameRoof(a);
    case 'overhang':
      return buildOverhangRoof(a);
    default:
      return buildFlatRoof(a);
  }
}

function buildFlatRoof(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  for (let x = -hw; x <= hw; x++)
    for (let z = -hd; z <= hd; z++)
      b.push({ rx: x, ry: a.roofBaseY, rz: z, type: BlockType.SLAB_OAK });
  return b;
}

function buildGableRoof(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  const roofH = Math.ceil(a.width / 2);
  for (let layer = 0; layer < roofH; layer++) {
    const xMin = -hw + layer,
      xMax = hw - layer;
    if (xMin > xMax) break;
    for (let x = xMin; x <= xMax; x++)
      for (let z = -hd - 1; z <= hd + 1; z++)
        b.push({ rx: x, ry: a.roofBaseY + layer, rz: z, type: BlockType.STAIRS_OAK });
  }
  return b;
}

function buildHipRoof(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  const roofH = Math.min(Math.ceil(a.width / 2), Math.ceil(a.depth / 2));
  for (let layer = 0; layer < roofH; layer++) {
    const xMin = -hw + layer,
      xMax = hw - layer;
    const zMin = -hd + layer,
      zMax = hd - layer;
    if (xMin > xMax || zMin > zMax) break;
    for (let x = xMin; x <= xMax; x++)
      for (let z = zMin; z <= zMax; z++)
        b.push({ rx: x, ry: a.roofBaseY + layer, rz: z, type: BlockType.STAIRS_OAK });
  }
  return b;
}

function buildAFrameRoof(a: ModuleAnchors): StructureBlock[] {
  // Steep gable — same as gable but each layer shrinks by 1 on each side
  return buildGableRoof(a);
}

function buildOverhangRoof(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) + 1,
    hd = Math.floor(a.depth / 2) + 1;
  for (let x = -hw; x <= hw; x++)
    for (let z = -hd; z <= hd; z++)
      b.push({ rx: x, ry: a.roofBaseY, rz: z, type: BlockType.SLAB_OAK });
  // Second layer slightly inset
  for (let x = -hw + 1; x <= hw - 1; x++)
    for (let z = -hd + 1; z <= hd - 1; z++)
      b.push({ rx: x, ry: a.roofBaseY + 1, rz: z, type: BlockType.PLANKS_OAK });
  return b;
}
