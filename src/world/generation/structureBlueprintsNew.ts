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
  b.push({ rx: 0, ry: 4, rz: -2, type: BlockType.DOOR_SPRUCE });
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

function addLighthouseBase(b: StructureBlock[]): void {
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE_BRICKS);
  walls(b, -2, 1, -2, 2, 4, 2, BlockType.COBBLESTONE);
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.DOOR_OAK });
  b.push({ rx: 0, ry: 2, rz: -2, type: BlockType.AIR });
}

function addLighthouseTower(b: StructureBlock[]): void {
  walls(b, -1, 5, -1, 1, 10, 1, BlockType.STONE_BRICKS);
  pillar(b, 0, 1, 10, -1, BlockType.LADDER);
  for (let y = 6; y <= 9; y += 3) {
    b.push({ rx: 1, ry: y, rz: 0, type: BlockType.GLASS });
    b.push({ rx: -1, ry: y, rz: 0, type: BlockType.GLASS });
  }
}

function addLighthouseTop(b: StructureBlock[]): void {
  floor(b, -2, 11, -2, 2, 2, BlockType.STONE_BRICKS);
  walls(b, -2, 12, -2, 2, 12, 2, BlockType.FENCE);
  b.push({ rx: 0, ry: 12, rz: 0, type: BlockType.LANTERN });
  b.push({ rx: 0, ry: 13, rz: 0, type: BlockType.LANTERN });
}

export function buildLighthouse(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addLighthouseBase(b);
  addLighthouseTower(b);
  addLighthouseTop(b);
  return b;
}
