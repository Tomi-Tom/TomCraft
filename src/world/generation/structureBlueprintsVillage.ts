/**
 * @file structureBlueprintsVillage.ts
 * @description Well, farm and village blueprints with gravel paths, market stall and tracked bed positions
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { type StructureBlock, floor, walls, pillar } from './structureBlueprints';
import { assembleModularStructure } from './moduleBuilder';

export function buildWell(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE_BRICKS);
  walls(b, -2, 1, -2, 2, 1, 2, BlockType.COBBLESTONE);
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ])
    pillar(b, x, 1, 3, z, BlockType.COBBLESTONE);
  floor(b, -2, 3, -2, 2, 2, BlockType.PLANKS_OAK);
  floor(b, -1, 0, -1, 1, 1, BlockType.WATER);
  return b;
}

export function buildFarm(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let x = -4; x <= 4; x++) {
    b.push({ rx: x, ry: 1, rz: -4, type: BlockType.FENCE });
    b.push({ rx: x, ry: 1, rz: 4, type: BlockType.FENCE });
  }
  for (let z = -3; z <= 3; z++) {
    b.push({ rx: -4, ry: 1, rz: z, type: BlockType.FENCE });
    b.push({ rx: 4, ry: 1, rz: z, type: BlockType.FENCE });
  }
  for (let z = -3; z <= 3; z += 2)
    for (let x = -3; x <= 3; x++) b.push({ rx: x, ry: 0, rz: z, type: BlockType.FARMLAND });
  for (let x = -3; x <= 3; x++) b.push({ rx: x, ry: 0, rz: 0, type: BlockType.WATER });
  return b;
}

/** Trace a 2-block-wide gravel path from (x1,z1) to (x2,z2) at ry=0. */
function addGravelPath(b: StructureBlock[], x1: number, z1: number, x2: number, z2: number): void {
  const dist = Math.sqrt((x2 - x1) ** 2 + (z2 - z1) ** 2);
  const steps = Math.ceil(dist);
  if (steps === 0) return;
  const dx = (x2 - x1) / steps;
  const dz = (z2 - z1) / steps;
  // Perpendicular direction for 2-block width
  const perpX = -dz / dist;
  const perpZ = dx / dist;
  const placed = new Set<string>();
  for (let i = 0; i <= steps; i++) {
    for (let w = 0; w < 2; w++) {
      const px = Math.round(x1 + dx * i + perpX * w);
      const pz = Math.round(z1 + dz * i + perpZ * w);
      const key = `${px},${pz}`;
      if (!placed.has(key)) {
        placed.add(key);
        b.push({ rx: px, ry: 0, rz: pz, type: BlockType.GRAVEL });
      }
    }
  }
}

/** Build a market stall: 4 fence-post corners, slab roof, crafting table inside. */
function buildMarketStall(b: StructureBlock[], ox: number, oz: number): void {
  for (const [dx, dz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    pillar(b, ox + dx, 1, 3, oz + dz, BlockType.FENCE);
  floor(b, ox - 1, 4, oz - 1, ox + 1, oz + 1, BlockType.SLAB_OAK);
  b.push({ rx: ox, ry: 1, rz: oz, type: BlockType.CRAFTING_TABLE });
}

/** Build a 5x5 fenced crop field with farmland inside. */
function buildCropField(b: StructureBlock[], ox: number, oz: number): void {
  // 5x5 fence perimeter
  for (let x = ox - 2; x <= ox + 2; x++) {
    b.push({ rx: x, ry: 1, rz: oz - 2, type: BlockType.FENCE });
    b.push({ rx: x, ry: 1, rz: oz + 2, type: BlockType.FENCE });
  }
  for (let z = oz - 1; z <= oz + 1; z++) {
    b.push({ rx: ox - 2, ry: 1, rz: z, type: BlockType.FENCE });
    b.push({ rx: ox + 2, ry: 1, rz: z, type: BlockType.FENCE });
  }
  // Farmland inside
  for (let x = ox - 1; x <= ox + 1; x++)
    for (let z = oz - 1; z <= oz + 1; z++)
      b.push({ rx: x, ry: 0, rz: z, type: BlockType.FARMLAND });
}

const MAX_VILLAGERS = 3;

let lastVillageBedPositions: { rx: number; rz: number }[] = [];

export function getLastVillageBedPositions(): { rx: number; rz: number }[] {
  return lastVillageBedPositions;
}

export function buildVillage(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const beds: { rx: number; rz: number }[] = [];

  // Central well at (0, 0)
  b.push(...buildWell(hash));

  // Building count: 4-7 buildings
  const count = 4 + (hash & 3);
  const radius = 12;

  // Place modular buildings in a ring around center
  const buildingPositions: { bx: number; bz: number }[] = [];
  for (let i = 0; i < count; i++) {
    const angle = i * ((2 * Math.PI) / count);
    const bx = Math.round(Math.cos(angle) * radius);
    const bz = Math.round(Math.sin(angle) * radius);
    buildingPositions.push({ bx, bz });

    // Assemble modular house and offset all blocks by building position
    const houseBlocks = assembleModularStructure('village_house', hash + i);
    for (const block of houseBlocks) {
      b.push({ rx: block.rx + bx, ry: block.ry, rz: block.rz + bz, type: block.type });
      // Track bed positions from modular buildings
      if (block.type === BlockType.BED_HEAD && beds.length < MAX_VILLAGERS) {
        beds.push({ rx: block.rx + bx, rz: block.rz + bz });
      }
    }

    // Gravel path from well (0,0) to building entrance
    addGravelPath(b, 0, 0, bx, bz);
  }

  // Market stall near well at offset (4, 0, 4)
  buildMarketStall(b, 4, 4);

  // Fenced crop field at offset (-8, 0, -8)
  buildCropField(b, -8, -8);

  lastVillageBedPositions = beds;
  return b;
}
