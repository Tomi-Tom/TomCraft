/**
 * @file terrainAdapter.ts
 * @description Analyzes a structure footprint and emits fill, access stairs and border blend, or rejects it
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { Biome, getBiomeSettings } from './biome';
import type { StructureBlock } from './structureBlueprints';

export type TerrainStrategy = 'flat' | 'raised' | 'terraced' | 'rejected';

export interface FootprintAnalysis {
  strategy: TerrainStrategy;
  minY: number;
  maxY: number;
  baseY: number;
  heights: Int32Array; // per-column height grid (width × depth)
}

export interface TerrainPlacement {
  baseY: number;
  strategy: TerrainStrategy;
  fillBlocks: StructureBlock[];
  accessStairs: StructureBlock[];
  borderBlend: StructureBlock[];
}

export function analyzeFootprint(
  originX: number,
  originZ: number,
  width: number,
  depth: number,
  surfaceAt: (wx: number, wz: number) => number,
): FootprintAnalysis {
  const hx = Math.floor(width / 2),
    hz = Math.floor(depth / 2);
  const heights = new Int32Array(width * depth);
  let minY = 999,
    maxY = -999;
  for (let dz = 0; dz < depth; dz++) {
    for (let dx = 0; dx < width; dx++) {
      const y = surfaceAt(originX - hx + dx, originZ - hz + dz);
      heights[dz * width + dx] = y;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const variance = maxY - minY;
  let strategy: TerrainStrategy;
  if (variance <= 3) strategy = 'flat';
  else if (variance <= 8) strategy = 'raised';
  else if (variance <= 15) strategy = 'terraced';
  else strategy = 'rejected';
  const baseY = Math.floor((minY + maxY) / 2);
  return { strategy, minY, maxY, baseY, heights };
}

export function adaptToTerrain(
  originX: number,
  originZ: number,
  width: number,
  depth: number,
  surfaceAt: (wx: number, wz: number) => number,
  biome: Biome,
): TerrainPlacement {
  const analysis = analyzeFootprint(originX, originZ, width, depth, surfaceAt);
  if (analysis.strategy === 'rejected') {
    return {
      baseY: analysis.baseY,
      strategy: 'rejected',
      fillBlocks: [],
      accessStairs: [],
      borderBlend: [],
    };
  }
  const hx = Math.floor(width / 2),
    hz = Math.floor(depth / 2);
  const sub = getSubsurface(biome);
  const fillBlocks: StructureBlock[] = [];
  const accessStairs: StructureBlock[] = [];
  const borderBlend: StructureBlock[] = [];

  // Fill columns from surface to baseY
  for (let dz = 0; dz < depth; dz++) {
    for (let dx = 0; dx < width; dx++) {
      const colY = analysis.heights[dz * width + dx];
      const rx = dx - hx,
        rz = dz - hz;
      // Fill up from surface to baseY if surface is below
      for (let y = colY + 1; y <= analysis.baseY; y++) {
        fillBlocks.push({ rx, ry: y - analysis.baseY, rz, type: sub });
      }
      // Fill down from baseY to surface (retaining wall)
      if (colY > analysis.baseY) {
        for (let y = analysis.baseY + 1; y <= colY; y++) {
          fillBlocks.push({ rx, ry: y - analysis.baseY, rz, type: BlockType.AIR });
        }
      }
    }
  }

  // Access stairs on lowest side for raised/terraced
  if (analysis.strategy !== 'flat') {
    const lowestSide = findLowestSide(analysis, width, depth);
    buildAccessStairs(accessStairs, analysis, lowestSide, hx, hz);
  }

  // Border blending (2-block gradient around structure)
  buildBorderBlend(borderBlend, originX, originZ, width, depth, analysis.baseY, surfaceAt, sub);

  return {
    baseY: analysis.baseY,
    strategy: analysis.strategy,
    fillBlocks,
    accessStairs,
    borderBlend,
  };
}

function getSubsurface(biome: Biome): BlockType {
  const settings = getBiomeSettings(biome);
  return settings.subsurfaceBlock ?? BlockType.DIRT;
}

type Side = 'north' | 'south' | 'east' | 'west';

function findLowestSide(analysis: FootprintAnalysis, w: number, d: number): Side {
  let nAvg = 0,
    sAvg = 0,
    eAvg = 0,
    wAvg = 0;
  for (let i = 0; i < w; i++) {
    nAvg += analysis.heights[i]; // z=0 row
    sAvg += analysis.heights[(d - 1) * w + i]; // z=depth-1 row
  }
  for (let j = 0; j < d; j++) {
    wAvg += analysis.heights[j * w]; // x=0 column
    eAvg += analysis.heights[j * w + (w - 1)]; // x=width-1 column
  }
  nAvg /= w;
  sAvg /= w;
  eAvg /= d;
  wAvg /= d;
  const min = Math.min(nAvg, sAvg, eAvg, wAvg);
  if (min === nAvg) return 'north';
  if (min === sAvg) return 'south';
  if (min === eAvg) return 'east';
  return 'west';
}

function buildAccessStairs(
  stairs: StructureBlock[],
  analysis: FootprintAnalysis,
  side: Side,
  hx: number,
  hz: number,
): void {
  const diff = analysis.baseY - analysis.minY;
  if (diff <= 1) return;
  const stairBlock = BlockType.STAIRS_COBBLE;
  for (let step = 0; step < diff; step++) {
    const ry = -step;
    let rx: number;
    let rz: number;
    if (side === 'north') {
      rz = -hz - 1 - step;
      rx = 0;
    } else if (side === 'south') {
      rz = hz + 1 + step;
      rx = 0;
    } else if (side === 'west') {
      rx = -hx - 1 - step;
      rz = 0;
    } else {
      rx = hx + 1 + step;
      rz = 0;
    }
    stairs.push({ rx, ry, rz, type: stairBlock });
    stairs.push({
      rx: rx + (side === 'north' || side === 'south' ? 1 : 0),
      ry,
      rz: rz + (side === 'east' || side === 'west' ? 1 : 0),
      type: stairBlock,
    });
  }
}

function buildBorderBlend(
  blend: StructureBlock[],
  ox: number,
  oz: number,
  w: number,
  d: number,
  baseY: number,
  surfaceAt: (wx: number, wz: number) => number,
  sub: BlockType,
): void {
  const hx = Math.floor(w / 2),
    hz = Math.floor(d / 2);
  const pad = 2;
  for (let dz = -hz - pad; dz <= hz + pad; dz++) {
    for (let dx = -hx - pad; dx <= hx + pad; dx++) {
      if (dx >= -hx && dx <= hx && dz >= -hz && dz <= hz) continue;
      const surfY = surfaceAt(ox + dx, oz + dz);
      const target = Math.round(baseY + (surfY - baseY) * 0.5);
      if (surfY < target) {
        for (let y = surfY + 1; y <= target; y++) {
          blend.push({ rx: dx, ry: y - baseY, rz: dz, type: sub });
        }
      }
    }
  }
}
