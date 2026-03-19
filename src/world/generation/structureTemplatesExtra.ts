import { BlockType } from '../block/blockType';
import { type StructureBlock, hollowBox, box, floor, walls, pillar } from './structureBlueprints';

export function buildPueblo(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let tier = 0; tier < 3; tier++) {
    const size = 8 - tier * 2,
      ox = tier * 2,
      oy = tier * 3;
    const hs = Math.floor(size / 2);
    floor(b, ox - hs, oy, -hs, ox + hs, hs, BlockType.RED_SANDSTONE);
    walls(b, ox - hs, oy + 1, -hs, ox + hs, oy + 2, hs, BlockType.RED_SANDSTONE);
    b.push({ rx: ox, ry: oy + 1, rz: -hs, type: BlockType.AIR });
    b.push({ rx: ox, ry: oy + 2, rz: -hs, type: BlockType.AIR });
  }
  pillar(b, 3, 1, 8, 0, BlockType.LADDER);
  return b;
}

export function buildCairn(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let dy = 0; dy < 4; dy++) {
    const r = 2 - dy;
    if (r < 0) {
      b.push({ rx: 0, ry: dy + 1, rz: 0, type: BlockType.COBBLESTONE });
      continue;
    }
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++)
        b.push({ rx: dx, ry: dy + 1, rz: dz, type: BlockType.COBBLESTONE });
  }
  return b;
}

export function buildRefuge(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE);
  walls(b, -2, 1, -2, 2, 3, 2, BlockType.STONE);
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -2, type: BlockType.AIR });
  floor(b, -3, 4, -3, 3, 3, BlockType.COBBLESTONE);
  pillar(b, 2, 1, 5, 2, BlockType.COBBLESTONE);
  return b;
}

export function buildMonastery(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  walls(b, -10, 1, -10, 10, 4, 10, BlockType.STONE_BRICKS);
  b.push({ rx: 0, ry: 1, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 3, rz: -10, type: BlockType.AIR });
  floor(b, -5, 0, 2, 5, 8, BlockType.STONE_BRICKS);
  walls(b, -5, 1, 2, 5, 5, 8, BlockType.STONE_BRICKS);
  floor(b, -5, 6, 2, 5, 8, BlockType.STONE_BRICKS);
  walls(b, -2, 1, -8, 2, 8, -4, BlockType.STONE_BRICKS);
  floor(b, -2, 9, -8, 2, -4, BlockType.STONE_BRICKS);
  for (let y = 3; y <= 7; y += 2) {
    b.push({ rx: 2, ry: y, rz: -6, type: BlockType.GLASS });
    b.push({ rx: -2, ry: y, rz: -6, type: BlockType.GLASS });
  }
  return b;
}

export function buildDungeon(hash: number, baseY: number): StructureBlock[] {
  const variant = ((hash >>> 0) % 3) as 0 | 1 | 2;
  switch (variant) {
    case 0:
      return buildDungeonA(baseY);
    case 1:
      return buildDungeonB(baseY);
    case 2:
      return buildDungeonC(baseY);
  }
}

/** Variant A: 2-room dungeon — main 7×5 + connected 5×5, 1 spawner, 2 chests */
function buildDungeonA(baseY: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const y0 = baseY;
  const y1 = baseY + 4;

  // Main room: 7 wide (x=-3..3) × 5 deep (z=-2..2), 4 tall
  hollowBox(b, -3, y0, -2, 3, y1, 2, BlockType.COBBLESTONE);
  box(b, -2, y0 + 1, -1, 2, y0 + 3, 1, BlockType.AIR);

  // Connected room: 5 wide (x=6-2..6+2 => 4..8) × 5 deep (z=-2..2)
  hollowBox(b, 4, y0, -2, 8, y1, 2, BlockType.COBBLESTONE);
  box(b, 5, y0 + 1, -1, 7, y0 + 3, 1, BlockType.AIR);

  // 2-wide opening connecting rooms (x=3..4, z=-1..0)
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: 3, ry: y0 + dy, rz: 0, type: BlockType.AIR });
    b.push({ rx: 4, ry: y0 + dy, rz: 0, type: BlockType.AIR });
    b.push({ rx: 3, ry: y0 + dy, rz: -1, type: BlockType.AIR });
    b.push({ rx: 4, ry: y0 + dy, rz: -1, type: BlockType.AIR });
  }

  // Mossy stone bricks on corners and edges
  for (const [cx, cz] of [
    [-3, -2],
    [-3, 2],
    [3, -2],
    [3, 2],
  ])
    for (let dy = 0; dy <= y1 - y0; dy++)
      b.push({ rx: cx, ry: y0 + dy, rz: cz, type: BlockType.MOSSY_STONE_BRICKS });
  for (const [cx, cz] of [
    [4, -2],
    [4, 2],
    [8, -2],
    [8, 2],
  ])
    for (let dy = 0; dy <= y1 - y0; dy++)
      b.push({ rx: cx, ry: y0 + dy, rz: cz, type: BlockType.MOSSY_STONE_BRICKS });

  // Torches on walls
  b.push({ rx: -2, ry: y0 + 2, rz: -2, type: BlockType.TORCH });
  b.push({ rx: 2, ry: y0 + 2, rz: -2, type: BlockType.TORCH });
  b.push({ rx: 5, ry: y0 + 2, rz: -2, type: BlockType.TORCH });
  b.push({ rx: 7, ry: y0 + 2, rz: -2, type: BlockType.TORCH });

  // Spawner in main room center
  b.push({ rx: 0, ry: y0 + 1, rz: 0, type: BlockType.SPAWNER });

  // Chest in main room
  b.push({ rx: -2, ry: y0 + 1, rz: 1, type: BlockType.CHEST });
  // Chest in connected room
  b.push({ rx: 7, ry: y0 + 1, rz: 1, type: BlockType.CHEST });

  return b;
}

/** Variant B: L-shaped — 7×3 corridor + 5×5 room, 2 spawners, hidden chest */
function buildDungeonB(baseY: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const y0 = baseY;
  const y1 = baseY + 4;

  // Corridor: 7 long (z=-3..3) × 3 wide (x=-1..1), 4 tall
  hollowBox(b, -1, y0, -3, 1, y1, 3, BlockType.COBBLESTONE);
  box(b, 0, y0 + 1, -2, 0, y0 + 3, 2, BlockType.AIR);

  // Room: 5×5 at end of corridor, perpendicular (x=1..5, z=1..5)
  hollowBox(b, 1, y0, 1, 5, y1, 5, BlockType.COBBLESTONE);
  box(b, 2, y0 + 1, 2, 4, y0 + 3, 4, BlockType.AIR);

  // 2-wide opening connecting corridor to room (x=1, z=2..3)
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: 1, ry: y0 + dy, rz: 2, type: BlockType.AIR });
    b.push({ rx: 1, ry: y0 + dy, rz: 3, type: BlockType.AIR });
  }

  // Mossy stone bricks on corridor corners
  for (const [cx, cz] of [
    [-1, -3],
    [-1, 3],
    [1, -3],
  ])
    for (let dy = 0; dy <= y1 - y0; dy++)
      b.push({ rx: cx, ry: y0 + dy, rz: cz, type: BlockType.MOSSY_STONE_BRICKS });
  // Mossy stone bricks on room corners
  for (const [cx, cz] of [
    [5, 1],
    [5, 5],
    [1, 5],
  ])
    for (let dy = 0; dy <= y1 - y0; dy++)
      b.push({ rx: cx, ry: y0 + dy, rz: cz, type: BlockType.MOSSY_STONE_BRICKS });

  // Torches
  b.push({ rx: 0, ry: y0 + 2, rz: -3, type: BlockType.TORCH });
  b.push({ rx: 3, ry: y0 + 2, rz: 1, type: BlockType.TORCH });

  // Spawner in corridor
  b.push({ rx: 0, ry: y0 + 1, rz: 0, type: BlockType.SPAWNER });
  // Spawner in room
  b.push({ rx: 3, ry: y0 + 1, rz: 3, type: BlockType.SPAWNER });

  // Hidden chest behind 1-block-thick wall in room corner
  // Place chest at x=6, z=3 — just outside the room wall at x=5
  b.push({ rx: 6, ry: y0 + 1, rz: 3, type: BlockType.CHEST });

  return b;
}

/** Variant C: Circular chamber — 7×7 central room, 3 cells (N/E/W), central spawner, 3 chests */
function buildDungeonC(baseY: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const y0 = baseY;
  const y1 = baseY + 4;

  // Central room: 7×7 (x=-3..3, z=-3..3), 4 tall
  hollowBox(b, -3, y0, -3, 3, y1, 3, BlockType.COBBLESTONE);
  box(b, -2, y0 + 1, -2, 2, y0 + 3, 2, BlockType.AIR);

  // Mossy stone bricks on central room corners
  for (const [cx, cz] of [
    [-3, -3],
    [-3, 3],
    [3, -3],
    [3, 3],
  ])
    for (let dy = 0; dy <= y1 - y0; dy++)
      b.push({ rx: cx, ry: y0 + dy, rz: cz, type: BlockType.MOSSY_STONE_BRICKS });

  // North cell: 3×3 (x=-1..1, z=-6..-4)
  hollowBox(b, -1, y0, -6, 1, y1, -4, BlockType.COBBLESTONE);
  box(b, 0, y0 + 1, -5, 0, y0 + 3, -5, BlockType.AIR);
  // 2-wide opening connecting to central room (x=-1..0, z=-3)
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: 0, ry: y0 + dy, rz: -3, type: BlockType.AIR });
    b.push({ rx: -1, ry: y0 + dy, rz: -3, type: BlockType.AIR });
  }

  // East cell: 3×3 (x=4..6, z=-1..1)
  hollowBox(b, 4, y0, -1, 6, y1, 1, BlockType.COBBLESTONE);
  box(b, 5, y0 + 1, 0, 5, y0 + 3, 0, BlockType.AIR);
  // 2-wide opening (x=3, z=-1..0)
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: 3, ry: y0 + dy, rz: 0, type: BlockType.AIR });
    b.push({ rx: 3, ry: y0 + dy, rz: -1, type: BlockType.AIR });
  }
  // Also clear x=4 wall at opening
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: 4, ry: y0 + dy, rz: 0, type: BlockType.AIR });
    b.push({ rx: 4, ry: y0 + dy, rz: -1, type: BlockType.AIR });
  }

  // West cell: 3×3 (x=-6..-4, z=-1..1)
  hollowBox(b, -6, y0, -1, -4, y1, 1, BlockType.COBBLESTONE);
  box(b, -5, y0 + 1, 0, -5, y0 + 3, 0, BlockType.AIR);
  // 2-wide opening (x=-3, z=-1..0)
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: -3, ry: y0 + dy, rz: 0, type: BlockType.AIR });
    b.push({ rx: -3, ry: y0 + dy, rz: -1, type: BlockType.AIR });
  }
  // Also clear x=-4 wall at opening
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: -4, ry: y0 + dy, rz: 0, type: BlockType.AIR });
    b.push({ rx: -4, ry: y0 + dy, rz: -1, type: BlockType.AIR });
  }

  // Torches in central room
  b.push({ rx: -2, ry: y0 + 2, rz: -3, type: BlockType.TORCH });
  b.push({ rx: 2, ry: y0 + 2, rz: -3, type: BlockType.TORCH });
  b.push({ rx: -2, ry: y0 + 2, rz: 3, type: BlockType.TORCH });
  b.push({ rx: 2, ry: y0 + 2, rz: 3, type: BlockType.TORCH });

  // Central spawner
  b.push({ rx: 0, ry: y0 + 1, rz: 0, type: BlockType.SPAWNER });

  // Chest in each cell
  b.push({ rx: 0, ry: y0 + 1, rz: -5, type: BlockType.CHEST }); // North cell
  b.push({ rx: 5, ry: y0 + 1, rz: 0, type: BlockType.CHEST }); // East cell
  b.push({ rx: -5, ry: y0 + 1, rz: 0, type: BlockType.CHEST }); // West cell

  return b;
}
