/**
 * @file structureTemplatesDesert.ts
 * @description Desert and mesa builds: giant cactus, two temple variants, oasis, ruin and abandoned mine
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { type StructureBlock, box, floor, walls, pillar } from './structureBlueprints';

export function buildGiantCactus(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const h = 4 + (hash & 0x3);
  pillar(b, 0, 1, h, 0, BlockType.CACTUS);
  if (h > 4) {
    b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.CACTUS });
    b.push({ rx: -1, ry: 4, rz: 0, type: BlockType.CACTUS });
  }
  b.push({ rx: 1, ry: h - 1, rz: 0, type: BlockType.CACTUS });
  return b;
}

export function buildDesertTemple(hash: number): StructureBlock[] {
  if (hash % 2 === 0) {
    return buildPyramidTemple();
  } else {
    return buildColonnadeTemple();
  }
}

// ─── Variant A: Classic Pyramid ─────────────────────────

function buildPyramidTemple(): StructureBlock[] {
  const b: StructureBlock[] = [];
  addPyramidShell(b);
  addPyramidStairway(b);
  addPyramidChamber(b);
  addPyramidTntTrap(b);
  return b;
}

/** Sandstone shell: 10x10 base (-5 to 4), 4 layers stepping inward */
function addPyramidShell(b: StructureBlock[]): void {
  for (let layer = 0; layer < 4; layer++) {
    const min = -5 + layer;
    const max = 4 - layer;
    floor(b, min, layer, min, max, max, BlockType.SANDSTONE);
  }
  // Cap top
  floor(b, -2, 4, -2, 1, 1, BlockType.SANDSTONE);
}

/** Stairway from ground level (ry=0) down to chamber (ry=-4), 2-wide */
function addPyramidStairway(b: StructureBlock[]): void {
  // Entrance on the north side (z = -5), stairs go down inside
  // Clear entrance opening at ground level
  for (let y = 0; y <= 2; y++) {
    b.push({ rx: 0, ry: y, rz: -5, type: BlockType.AIR });
    b.push({ rx: -1, ry: y, rz: -5, type: BlockType.AIR });
  }
  // Descending stairway: each step goes 1 block south and 1 block down
  for (let step = 0; step < 4; step++) {
    const ry = -step;
    const rz = -4 + step;
    // Place stair blocks (2 wide)
    b.push({ rx: 0, ry, rz, type: BlockType.STAIRS_STONE });
    b.push({ rx: -1, ry, rz, type: BlockType.STAIRS_STONE });
    // Clear air above stairs (2 blocks headroom)
    for (let ay = 1; ay <= 2; ay++) {
      b.push({ rx: 0, ry: ry + ay, rz, type: BlockType.AIR });
      b.push({ rx: -1, ry: ry + ay, rz, type: BlockType.AIR });
    }
  }
}

/** Underground treasure chamber at ry=-4: 8x8 hollow room */
function addPyramidChamber(b: StructureBlock[]): void {
  // Chamber floor at ry=-5 (sandstone)
  floor(b, -4, -5, -4, 3, 3, BlockType.SANDSTONE);
  // Chamber walls (cobblestone) from ry=-4 to ry=-2
  walls(b, -4, -4, -4, 3, -2, 3, BlockType.COBBLESTONE);
  // Chamber ceiling at ry=-1
  floor(b, -4, -1, -4, 3, 3, BlockType.COBBLESTONE);
  // Hollow out interior air
  box(b, -3, -4, -3, 2, -2, 2, BlockType.AIR);

  // 4 chests in corners
  for (const [x, z] of [
    [-3, -3],
    [2, -3],
    [-3, 2],
    [2, 2],
  ]) {
    b.push({ rx: x, ry: -4, rz: z, type: BlockType.CHEST });
  }

  // Torches on walls
  for (const [x, z] of [
    [-4, 0],
    [3, 0],
    [0, -4],
    [0, 3],
  ]) {
    b.push({ rx: x, ry: -3, rz: z, type: BlockType.TORCH });
  }

  // Spawner block at chamber center
  b.push({ rx: 0, ry: -4, rz: 0, type: BlockType.SPAWNER });
}

/** TNT layer at ry=-6 under the chamber center (3x3) */
function addPyramidTntTrap(b: StructureBlock[]): void {
  for (let x = -1; x <= 1; x++) {
    for (let z = -1; z <= 1; z++) {
      b.push({ rx: x, ry: -6, rz: z, type: BlockType.TNT });
    }
  }
}

// ─── Variant B: Open Colonnade Temple ───────────────────

function buildColonnadeTemple(): StructureBlock[] {
  const b: StructureBlock[] = [];
  addColonnadeFloor(b);
  addColonnadeColumns(b);
  addColonnadeRoof(b);
  addColonnadeAltar(b);
  addColonnadeCrypt(b);
  return b;
}

/** Sandstone floor platform (8x8) */
function addColonnadeFloor(b: StructureBlock[]): void {
  floor(b, -4, 0, -4, 3, 3, BlockType.SANDSTONE);
}

/** 6 sandstone pillar columns, 6 blocks tall, 2 rows of 3 */
function addColonnadeColumns(b: StructureBlock[]): void {
  const positions: [number, number][] = [
    [-3, -3],
    [0, -3],
    [2, -3],
    [-3, 2],
    [0, 2],
    [2, 2],
  ];
  for (const [x, z] of positions) {
    pillar(b, x, 1, 6, z, BlockType.SANDSTONE);
    // Torches on columns at mid-height
    b.push({ rx: x, ry: 4, rz: z, type: BlockType.TORCH });
  }
}

/** Sandstone slab roof on top of columns */
function addColonnadeRoof(b: StructureBlock[]): void {
  floor(b, -4, 7, -4, 3, 3, BlockType.SLAB_STONE);
}

/** Central altar: sandstone block + wool on top */
function addColonnadeAltar(b: StructureBlock[]): void {
  b.push({ rx: 0, ry: 1, rz: 0, type: BlockType.SANDSTONE });
  b.push({ rx: 0, ry: 2, rz: 0, type: BlockType.WOOL });
}

/** Underground crypt: 6x6 room at ry=-3, stairs down, 2 chests */
function addColonnadeCrypt(b: StructureBlock[]): void {
  // Stairs down from ground level on the north side
  for (let step = 0; step < 3; step++) {
    const ry = -step;
    const rz = -4 + step;
    b.push({ rx: 0, ry, rz, type: BlockType.STAIRS_STONE });
    b.push({ rx: -1, ry, rz, type: BlockType.STAIRS_STONE });
    // Air above stairs
    for (let ay = 1; ay <= 2; ay++) {
      b.push({ rx: 0, ry: ry + ay, rz, type: BlockType.AIR });
      b.push({ rx: -1, ry: ry + ay, rz, type: BlockType.AIR });
    }
  }

  // Crypt room: floor at ry=-4, walls from ry=-3 to ry=-1
  floor(b, -3, -4, -3, 2, 2, BlockType.SANDSTONE);
  walls(b, -3, -3, -3, 2, -1, 2, BlockType.COBBLESTONE);
  // Hollow out interior
  box(b, -2, -3, -2, 1, -1, 1, BlockType.AIR);

  // 2 chests
  b.push({ rx: -2, ry: -3, rz: -2, type: BlockType.CHEST });
  b.push({ rx: 1, ry: -3, rz: 1, type: BlockType.CHEST });

  // Torches in crypt
  b.push({ rx: -3, ry: -2, rz: 0, type: BlockType.TORCH });
  b.push({ rx: 2, ry: -2, rz: 0, type: BlockType.TORCH });
}

function addOasisTerrain(b: StructureBlock[]): void {
  for (let dx = -5; dx <= 5; dx++)
    for (let dz = -5; dz <= 5; dz++) {
      const d = dx * dx + dz * dz;
      if (d <= 10) b.push({ rx: dx, ry: 0, rz: dz, type: BlockType.WATER });
      else if (d <= 25) b.push({ rx: dx, ry: 0, rz: dz, type: BlockType.SAND });
    }
}

function addOasisPalms(b: StructureBlock[]): void {
  for (const [px, pz] of [
    [5, 0],
    [-5, 3],
    [0, -6],
  ]) {
    pillar(b, px, 1, 5, pz, BlockType.WOOD_OAK);
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        if (Math.abs(dx) + Math.abs(dz) <= 2)
          b.push({ rx: px + dx, ry: 6, rz: pz + dz, type: BlockType.LEAVES_OAK });
  }
}

export function buildOasis(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  addOasisTerrain(b);
  addOasisPalms(b);
  for (let dx = 7; dx <= 10; dx++) {
    for (let dz = -2; dz <= 2; dz++) b.push({ rx: dx, ry: 1, rz: dz, type: BlockType.FENCE });
    b.push({ rx: dx, ry: 2, rz: 0, type: BlockType.WOOL });
  }
  floor(b, 7, 3, -2, 10, 2, BlockType.WOOL);
  return b;
}

export function buildRuin(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let x = -2; x <= 2; x++)
    pillar(b, x, 1, 1 + (((hash + x) >>> 0) & 1), -2, BlockType.RED_SANDSTONE);
  for (let z = -1; z <= 2; z++)
    pillar(b, -2, 1, 1 + (((hash + z) >>> 0) & 1), z, BlockType.RED_SANDSTONE);
  return b;
}

export function buildAbandonedMine(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  pillar(b, -1, 1, 3, 0, BlockType.WOOD_OAK);
  pillar(b, 1, 1, 3, 0, BlockType.WOOD_OAK);
  b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  b.push({ rx: 0, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  b.push({ rx: 1, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  for (let dz = 1; dz <= 4; dz++) {
    b.push({ rx: 0, ry: 1, rz: dz, type: BlockType.AIR });
    b.push({ rx: 0, ry: 2, rz: dz, type: BlockType.AIR });
    if (dz % 2 === 0) {
      pillar(b, -1, 1, 3, dz, BlockType.WOOD_OAK);
      pillar(b, 1, 1, 3, dz, BlockType.WOOD_OAK);
      b.push({ rx: 0, ry: 3, rz: dz, type: BlockType.PLANKS_OAK });
    }
  }
  return b;
}
