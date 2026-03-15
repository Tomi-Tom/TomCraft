import { BlockFace } from '../block/blockFace';
import type { FaceDef } from './customBlockGeometry';

// ─── Slab: half-height block (Y 0→0.5) ─────────────────────────────────────

/* prettier-ignore */
export const SLAB_FACES: FaceDef[] = [
  [BlockFace.TOP,    [[0,0.5,1],[1,0.5,1],[1,0.5,0],[0,0.5,0]]],
  [BlockFace.BOTTOM, [[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
  [BlockFace.FRONT,  [[0,0,1],[1,0,1],[1,0.5,1],[0,0.5,1]]],
  [BlockFace.BACK,   [[1,0,0],[0,0,0],[0,0.5,0],[1,0.5,0]]],
  [BlockFace.LEFT,   [[0,0,0],[0,0,1],[0,0.5,1],[0,0.5,0]]],
  [BlockFace.RIGHT,  [[1,0,1],[1,0,0],[1,0.5,0],[1,0.5,1]]],
];

// ─── Stairs: bottom slab (full) + top step (front half Z 0.5→1) ────────────
// Layer 1: full-width bottom half (Y 0→0.5)
// Layer 2: front-half top step (Z 0.5→1, Y 0.5→1)

/* prettier-ignore */
const STAIR_BOTTOM: FaceDef[] = [
  [BlockFace.BOTTOM, [[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
  [BlockFace.FRONT,  [[0,0,1],[1,0,1],[1,0.5,1],[0,0.5,1]]],
  [BlockFace.BACK,   [[1,0,0],[0,0,0],[0,0.5,0],[1,0.5,0]]],
  [BlockFace.LEFT,   [[0,0,0],[0,0,1],[0,0.5,1],[0,0.5,0]]],
  [BlockFace.RIGHT,  [[1,0,1],[1,0,0],[1,0.5,0],[1,0.5,1]]],
  // top of back half (exposed, Z 0→0.5)
  [BlockFace.TOP,    [[0,0.5,0.5],[1,0.5,0.5],[1,0.5,0],[0,0.5,0]]],
];

/* prettier-ignore */
const STAIR_TOP_STEP: FaceDef[] = [
  [BlockFace.TOP,    [[0,1,1],[1,1,1],[1,1,0.5],[0,1,0.5]]],
  [BlockFace.FRONT,  [[0,0.5,1],[1,0.5,1],[1,1,1],[0,1,1]]],
  // back of step (Z=0.5 face)
  [BlockFace.BACK,   [[1,0.5,0.5],[0,0.5,0.5],[0,1,0.5],[1,1,0.5]]],
  [BlockFace.LEFT,   [[0,0.5,0.5],[0,0.5,1],[0,1,1],[0,1,0.5]]],
  [BlockFace.RIGHT,  [[1,0.5,1],[1,0.5,0.5],[1,1,0.5],[1,1,1]]],
];

export const STAIR_FACES: FaceDef[] = [...STAIR_BOTTOM, ...STAIR_TOP_STEP];
