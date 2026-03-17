import { BlockType } from './blockType';

// Redstone block definitions: [id, solid, transparent, crossSprite, hardness, atlasIndex, lightLevel]
// Atlas indices assigned starting at 64 (after sign at 63)
type BlockDef = [BlockType, boolean, boolean, boolean, number, number, number?];

export const REDSTONE_BLOCK_DEFS: BlockDef[] = [
  // Redstone components
  [BlockType.REDSTONE_DUST, false, true, true, 0, 64],
  [BlockType.REDSTONE_TORCH, false, true, false, 0, 65, 7],
  [BlockType.REDSTONE_TORCH_OFF, false, true, false, 0, 66],
  [BlockType.LEVER, false, true, false, 0.5, 67],
  [BlockType.BUTTON_STONE, false, true, false, 0.5, 68],
  [BlockType.BUTTON_WOOD, false, true, false, 0.5, 69],
  [BlockType.PRESSURE_PLATE_STONE, false, true, false, 0.5, 70],
  [BlockType.PRESSURE_PLATE_WOOD, false, true, false, 0.5, 71],
  [BlockType.REPEATER, false, true, false, 0, 72],
  [BlockType.REPEATER_ON, false, true, false, 0, 73],
  [BlockType.COMPARATOR, false, true, false, 0, 74],
  [BlockType.COMPARATOR_ON, false, true, false, 0, 75],
  [BlockType.REDSTONE_LAMP, true, false, false, 0.3, 76],
  [BlockType.REDSTONE_LAMP_ON, true, false, false, 0.3, 77, 15],
  [BlockType.PISTON, true, false, false, 0.5, 78],
  [BlockType.STICKY_PISTON, true, false, false, 0.5, 79],
  [BlockType.PISTON_HEAD, true, true, false, 0.5, 80],
  [BlockType.DISPENSER, true, false, false, 3.5, 81],
  [BlockType.DROPPER, true, false, false, 3.5, 82],
  // Rails
  [BlockType.RAIL, false, true, false, 0.7, 83],
  [BlockType.POWERED_RAIL, false, true, false, 0.7, 84],
  [BlockType.POWERED_RAIL_ON, false, true, false, 0.7, 85],
  // Doors/gates
  [BlockType.IRON_DOOR, false, true, false, 5, 86],
  [BlockType.IRON_DOOR_OPEN, false, true, false, 5, 87],
  [BlockType.TRAPDOOR_OAK, false, true, false, 3, 88],
  [BlockType.TRAPDOOR_OAK_OPEN, false, true, false, 3, 89],
  [BlockType.FENCE_GATE_OAK, false, true, false, 2, 90],
  [BlockType.FENCE_GATE_OAK_OPEN, false, true, false, 2, 91],
];
