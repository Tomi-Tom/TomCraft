/**
 * @file blockFace.ts
 * @description BlockFace enum with per-face normals and fixed directional light multipliers
 * @author Tomi-Tom
 */

export enum BlockFace {
  TOP = 0,
  BOTTOM = 1,
  FRONT = 2,
  BACK = 3,
  LEFT = 4,
  RIGHT = 5,
}

export const FACE_NORMALS: Record<BlockFace, [number, number, number]> = {
  [BlockFace.TOP]: [0, 1, 0],
  [BlockFace.BOTTOM]: [0, -1, 0],
  [BlockFace.FRONT]: [0, 0, 1],
  [BlockFace.BACK]: [0, 0, -1],
  [BlockFace.LEFT]: [-1, 0, 0],
  [BlockFace.RIGHT]: [1, 0, 0],
};

export const FACE_LIGHT: Record<BlockFace, number> = {
  [BlockFace.TOP]: 1.0,
  [BlockFace.BOTTOM]: 0.5,
  [BlockFace.FRONT]: 0.75,
  [BlockFace.BACK]: 0.6,
  [BlockFace.LEFT]: 0.7,
  [BlockFace.RIGHT]: 0.85,
};
