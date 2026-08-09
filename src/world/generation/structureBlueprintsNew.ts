/**
 * @file structureBlueprintsNew.ts
 * @description Blueprints for witch hut, ruined portal, bridge and multi-stage lighthouse
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { type StructureBlock, floor, walls, pillar } from './structureBlueprints';

// ─── WITCH HUT (Forest A-level) ─────────────────────────

function addHutStilts(b: StructureBlock[]): void {
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ])
    pillar(b, x, 1, 2, z, BlockType.WOOD_SPRUCE);
}

export function buildWitchHut(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addHutStilts(b);
  floor(b, -2, 3, -2, 2, 2, BlockType.PLANKS_SPRUCE);
  walls(b, -2, 4, -2, 2, 6, 2, BlockType.WOOD_SPRUCE);
  b.push({ rx: 0, ry: 4, rz: -2, type: BlockType.AIR });
  b.push({ rx: 0, ry: 5, rz: -2, type: BlockType.AIR });
  floor(b, -3, 7, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  b.push({ rx: 0, ry: 4, rz: 0, type: BlockType.COBBLESTONE });
  b.push({ rx: 0, ry: 6, rz: 0, type: BlockType.LANTERN });
  b.push({ rx: -1, ry: 6, rz: -1, type: BlockType.LANTERN });
  pillar(b, 0, 1, 3, -3, BlockType.LADDER);
  return b;
}

// ─── RUINED PORTAL (any biome, rare) ────────────────────

function addPortalFrame(b: StructureBlock[]): void {
  pillar(b, -2, 1, 4, 0, BlockType.OBSIDIAN);
  pillar(b, 2, 1, 4, 0, BlockType.OBSIDIAN);
  for (let x = -1; x <= 1; x++) {
    b.push({ rx: x, ry: 1, rz: 0, type: BlockType.OBSIDIAN });
    b.push({ rx: x, ry: 5, rz: 0, type: BlockType.OBSIDIAN });
  }
}

function addPortalDebris(b: StructureBlock[]): void {
  b.push({ rx: -2, ry: 5, rz: 0, type: BlockType.AIR });
  b.push({ rx: 2, ry: 4, rz: 0, type: BlockType.AIR });
  for (const [dx, dz] of [
    [-3, -1],
    [3, 1],
    [-1, -2],
    [2, 2],
    [-3, 2],
  ])
    b.push({ rx: dx, ry: 1, rz: dz, type: BlockType.RED_SANDSTONE });
  b.push({ rx: -1, ry: 1, rz: 1, type: BlockType.MOSSY_STONE_BRICKS });
  b.push({ rx: 1, ry: 1, rz: -1, type: BlockType.MOSSY_STONE_BRICKS });
}

export function buildRuinedPortal(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addPortalFrame(b);
  addPortalDebris(b);
  return b;
}

// ─── BRIDGE (Mountain B-level) ──────────────────────────

function addBridgePillars(b: StructureBlock[]): void {
  for (const dz of [-3, 3]) {
    pillar(b, -1, -3, 1, dz, BlockType.STONE);
    pillar(b, 1, -3, 1, dz, BlockType.STONE);
  }
}

export function buildBridge(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addBridgePillars(b);
  floor(b, -1, 1, -4, 1, 4, BlockType.PLANKS_OAK);
  for (let z = -4; z <= 4; z++) {
    b.push({ rx: -2, ry: 2, rz: z, type: BlockType.FENCE });
    b.push({ rx: 2, ry: 2, rz: z, type: BlockType.FENCE });
  }
  b.push({ rx: -2, ry: 3, rz: -4, type: BlockType.LANTERN });
  b.push({ rx: 2, ry: 3, rz: -4, type: BlockType.LANTERN });
  b.push({ rx: -2, ry: 3, rz: 4, type: BlockType.LANTERN });
  b.push({ rx: 2, ry: 3, rz: 4, type: BlockType.LANTERN });
  return b;
}

// ─── LIGHTHOUSE (Plains B-level) ────────────────────────

/** Layers 0-3: solid stone base with hollow interior, door, and ladder */
function addLighthouseBase(b: StructureBlock[]): void {
  // Solid 5x5 floor
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE);
  // Stone walls layers 1-3
  walls(b, -2, 1, -2, 2, 3, 2, BlockType.STONE);
  // Hollow interior
  for (let y = 1; y <= 3; y++)
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++) b.push({ rx: x, ry: y, rz: z, type: BlockType.AIR });
  // Door on south side
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -2, type: BlockType.AIR });
  // Ladder inside against north wall
  pillar(b, 0, 1, 3, 1, BlockType.LADDER);
  // Torch inside
  b.push({ rx: -1, ry: 2, rz: -1, type: BlockType.TORCH });
}

/** Layers 4-11: stone brick body with ladder, platform every 4 layers */
function addLighthouseTower(b: StructureBlock[]): void {
  // Stone brick walls for layers 4-11
  walls(b, -2, 4, -2, 2, 11, 2, BlockType.STONE_BRICKS);
  // Clear interior
  for (let y = 4; y <= 11; y++)
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++) b.push({ rx: x, ry: y, rz: z, type: BlockType.AIR });
  // Platforms every 4 layers (at y=4 and y=8)
  floor(b, -1, 4, -1, 1, 1, BlockType.STONE_BRICKS);
  floor(b, -1, 8, -1, 1, 1, BlockType.STONE_BRICKS);
  // Ladder continuing up (clear the ladder position on platforms)
  pillar(b, 0, 4, 11, 1, BlockType.LADDER);
  // Glass windows on alternating sides
  for (let y = 6; y <= 10; y += 2) {
    b.push({ rx: 2, ry: y, rz: 0, type: BlockType.GLASS });
    b.push({ rx: -2, ry: y, rz: 0, type: BlockType.GLASS });
  }
  // Torch on each platform
  b.push({ rx: -1, ry: 5, rz: -1, type: BlockType.TORCH });
  b.push({ rx: -1, ry: 9, rz: -1, type: BlockType.TORCH });
}

/** Layers 12-14: glass top enclosure with lantern */
function addLighthouseTop(b: StructureBlock[]): void {
  // Platform at layer 12
  floor(b, -2, 12, -2, 2, 2, BlockType.STONE_BRICKS);
  // Glass enclosure walls layers 12-14
  for (let y = 12; y <= 14; y++) walls(b, -2, y, -2, 2, y, 2, BlockType.GLASS);
  // Clear interior of glass enclosure
  for (let y = 12; y <= 14; y++)
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++) b.push({ rx: x, ry: y, rz: z, type: BlockType.AIR });
  // Ladder up to top
  pillar(b, 0, 12, 14, 1, BlockType.LADDER);
  // Lantern at very top
  b.push({ rx: 0, ry: 14, rz: 0, type: BlockType.LANTERN });
}

export function buildLighthouse(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addLighthouseBase(b);
  addLighthouseTower(b);
  addLighthouseTop(b);
  return b;
}
