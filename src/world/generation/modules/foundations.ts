/**
 * @file foundations.ts
 * @description Foundation module emitting a stone, cobble, snow or stilted plank base slab
 * @author Tomi-Tom
 */

import { BlockType } from '../../block/blockType';
import type { StructureBlock } from '../structureBlueprints';
import type { ModuleAnchors } from '../moduleBuilder';

export function buildFoundation(variant: string, a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  const block = variantBlock(variant);
  for (let x = -hw; x <= hw; x++)
    for (let z = -hd; z <= hd; z++) b.push({ rx: x, ry: 0, rz: z, type: block });
  if (variant === 'stilts') {
    for (const [x, z] of [
      [-hw, -hd],
      [hw, -hd],
      [-hw, hd],
      [hw, hd],
    ] as const) {
      for (let y = -3; y < 0; y++) b.push({ rx: x, ry: y, rz: z, type: BlockType.FENCE });
    }
  }
  return b;
}

function variantBlock(v: string): BlockType {
  switch (v) {
    case 'stone_base':
      return BlockType.STONE;
    case 'cobble_base':
      return BlockType.COBBLESTONE;
    case 'stilts':
      return BlockType.PLANKS_OAK;
    case 'snow_base':
      return BlockType.SNOW_BLOCK;
    default:
      return BlockType.COBBLESTONE;
  }
}
