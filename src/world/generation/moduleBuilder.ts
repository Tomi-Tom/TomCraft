/**
 * @file moduleBuilder.ts
 * @description Assembles modular buildings by hash-picking foundation, wall, roof, interior and exterior modules
 * @author Tomi-Tom
 */

import type { StructureBlock } from './structureBlueprints';
import { buildFoundation } from './modules/foundations';
import { buildWalls } from './modules/walls';
import { buildRoof } from './modules/roofs';
import { buildInterior } from './modules/interiors';
import { buildExterior } from './modules/exteriors';

export type StructureTemplate = 'village_house' | 'cabin' | 'watchtower' | 'chalet' | 'igloo';

export interface ModuleAnchors {
  floorY: number;
  roofBaseY: number;
  doorPos: { rx: number; rz: number };
  width: number;
  depth: number;
  wallHeight: number;
}

/** Simple deterministic hash-based picker using multiplicative mixing */
function pick<T>(options: T[], hash: number, shift: number): T {
  // Mix the hash with the shift to get different selections per module
  const mixed = Math.imul(hash ^ (shift * 2654435761), 2246822519) >>> 0;
  return options[mixed % options.length];
}

const CONFIGS: Record<
  StructureTemplate,
  {
    width: number;
    depth: number;
    wallHeight: number;
    foundations: string[];
    walls: string[];
    roofs: string[];
    interiors: string[];
    exteriors: string[];
  }
> = {
  village_house: {
    width: 7,
    depth: 7,
    wallHeight: 4,
    foundations: ['stone_base', 'cobble_base', 'stilts'],
    walls: ['oak_walls', 'birch_walls', 'stone_walls', 'mixed_walls'],
    roofs: ['flat', 'gable', 'hip', 'a_frame', 'overhang'],
    interiors: ['empty', 'furnished_basic', 'furnished_full', 'workshop', 'kitchen'],
    exteriors: ['garden', 'porch', 'chimney', 'lantern_posts', 'hay_bales'],
  },
  cabin: {
    width: 6,
    depth: 6,
    wallHeight: 4,
    foundations: ['cobble_base', 'stilts'],
    walls: ['oak_walls', 'birch_walls', 'stone_walls'],
    roofs: ['gable', 'hip', 'a_frame', 'overhang'],
    interiors: ['furnished_basic', 'furnished_full', 'workshop', 'kitchen'],
    exteriors: ['garden', 'chimney'],
  },
  watchtower: {
    width: 5,
    depth: 5,
    wallHeight: 10,
    foundations: ['stone_base', 'cobble_base'],
    walls: ['oak_walls', 'stone_walls', 'mixed_walls'],
    roofs: ['flat', 'gable'],
    interiors: [],
    exteriors: [],
  },
  chalet: {
    width: 7,
    depth: 7,
    wallHeight: 5,
    foundations: ['stone_base', 'cobble_base'],
    walls: ['spruce_walls', 'birch_walls', 'mixed_walls'],
    roofs: ['gable', 'a_frame', 'overhang'],
    interiors: ['furnished_basic', 'furnished_full', 'kitchen'],
    exteriors: ['chimney'],
  },
  igloo: {
    width: 5,
    depth: 5,
    wallHeight: 3,
    foundations: ['snow_base', 'snow_base'],
    walls: [],
    roofs: [],
    interiors: ['furnished_basic', 'furnished_full', 'kitchen'],
    exteriors: [],
  },
};

export function assembleModularStructure(
  template: StructureTemplate,
  hash: number,
): StructureBlock[] {
  const cfg = CONFIGS[template];
  const anchors: ModuleAnchors = {
    floorY: 1,
    roofBaseY: 1 + cfg.wallHeight,
    doorPos: { rx: Math.floor(cfg.width / 2), rz: 0 },
    width: cfg.width,
    depth: cfg.depth,
    wallHeight: cfg.wallHeight,
  };
  const blocks: StructureBlock[] = [];
  blocks.push(...buildFoundation(pick(cfg.foundations, hash, 0), anchors));
  if (cfg.walls.length > 0) blocks.push(...buildWalls(pick(cfg.walls, hash, 4), anchors, hash));
  if (cfg.roofs.length > 0) blocks.push(...buildRoof(pick(cfg.roofs, hash, 8), anchors));
  if (cfg.interiors.length > 0)
    blocks.push(...buildInterior(pick(cfg.interiors, hash, 12), anchors));
  if (cfg.exteriors.length > 0)
    blocks.push(...buildExterior(pick(cfg.exteriors, hash, 16), anchors));
  return blocks;
}
