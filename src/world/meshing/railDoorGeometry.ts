import { BlockFace } from '../block/blockFace';
import type { FaceDef } from './customBlockGeometry';

// ─── Rail: flat quad just above ground ───────────────────────────────────────

const RAY1 = 0.01,
  RAY2 = 0.02;
/* prettier-ignore */
export const RAIL_FACES: FaceDef[] = [
  [BlockFace.TOP, [[0, RAY1, 0], [1, RAY1, 0], [1, RAY2, 1], [0, RAY2, 1]]],
];

// ─── Trapdoor: thin slab (Y 0→0.1875) when closed ───────────────────────────

const TPH = 0.1875;
/* prettier-ignore */
export const TRAPDOOR_FACES: FaceDef[] = [
  [BlockFace.TOP,    [[0, TPH, 1], [1, TPH, 1], [1, TPH, 0], [0, TPH, 0]]],
  [BlockFace.BOTTOM, [[0, 0, 0],   [1, 0, 0],   [1, 0, 1],   [0, 0, 1]]],
  [BlockFace.FRONT,  [[0, 0, 1],   [1, 0, 1],   [1, TPH, 1], [0, TPH, 1]]],
  [BlockFace.BACK,   [[1, 0, 0],   [0, 0, 0],   [0, TPH, 0], [1, TPH, 0]]],
  [BlockFace.LEFT,   [[0, 0, 0],   [0, 0, 1],   [0, TPH, 1], [0, TPH, 0]]],
  [BlockFace.RIGHT,  [[1, 0, 1],   [1, 0, 0],   [1, TPH, 0], [1, TPH, 1]]],
];

// ─── Trapdoor open: vertical panel on south face ─────────────────────────────

/* prettier-ignore */
export const TRAPDOOR_OPEN_FACES: FaceDef[] = [
  [BlockFace.TOP,    [[0, 1, 1],    [1, 1, 1],    [1, 1, 1-TPH],    [0, 1, 1-TPH]]],
  [BlockFace.BOTTOM, [[0, 0, 1-TPH],[1, 0, 1-TPH],[1, 0, 1],        [0, 0, 1]]],
  [BlockFace.FRONT,  [[0, 0, 1],    [1, 0, 1],    [1, 1, 1],        [0, 1, 1]]],
  [BlockFace.BACK,   [[1, 0, 1-TPH],[0, 0, 1-TPH],[0, 1, 1-TPH],    [1, 1, 1-TPH]]],
  [BlockFace.LEFT,   [[0, 0, 1-TPH],[0, 0, 1],    [0, 1, 1],        [0, 1, 1-TPH]]],
  [BlockFace.RIGHT,  [[1, 0, 1],    [1, 0, 1-TPH],[1, 1, 1-TPH],    [1, 1, 1]]],
];

// ─── Fence Gate (closed): two narrow posts + crossbar gap ───────────────────

const FGS = 0.375,
  FGE = 0.625;
const FGL = 0.0,
  FGR = 0.1875; // left post X range
const FGRL = 0.8125,
  FGRR = 1.0; // right post X range
const FGY1 = 0.3125,
  FGY2 = 1.0; // rail height range
/* prettier-ignore */
export const FENCE_GATE_FACES: FaceDef[] = [
  // Left post
  [BlockFace.FRONT,  [[FGL,  0,    FGE], [FGR,  0,    FGE], [FGR,  1,    FGE], [FGL,  1,    FGE]]],
  [BlockFace.BACK,   [[FGR,  0,    FGS], [FGL,  0,    FGS], [FGL,  1,    FGS], [FGR,  1,    FGS]]],
  [BlockFace.LEFT,   [[FGL,  0,    FGS], [FGL,  0,    FGE], [FGL,  1,    FGE], [FGL,  1,    FGS]]],
  [BlockFace.RIGHT,  [[FGR,  0,    FGE], [FGR,  0,    FGS], [FGR,  1,    FGS], [FGR,  1,    FGE]]],
  // Right post
  [BlockFace.FRONT,  [[FGRL, 0,    FGE], [FGRR, 0,    FGE], [FGRR, 1,    FGE], [FGRL, 1,    FGE]]],
  [BlockFace.BACK,   [[FGRR, 0,    FGS], [FGRL, 0,    FGS], [FGRL, 1,    FGS], [FGRR, 1,    FGS]]],
  [BlockFace.LEFT,   [[FGRL, 0,    FGS], [FGRL, 0,    FGE], [FGRL, 1,    FGE], [FGRL, 1,    FGS]]],
  [BlockFace.RIGHT,  [[FGRR, 0,    FGE], [FGRR, 0,    FGS], [FGRR, 1,    FGS], [FGRR, 1,    FGE]]],
  // Top rail (spans gap)
  [BlockFace.TOP,    [[0,    FGY2, FGE], [1,    FGY2, FGE], [1,    FGY2, FGS], [0,    FGY2, FGS]]],
  [BlockFace.FRONT,  [[0,    FGY1, FGE], [1,    FGY1, FGE], [1,    FGY2, FGE], [0,    FGY2, FGE]]],
  [BlockFace.BACK,   [[1,    FGY1, FGS], [0,    FGY1, FGS], [0,    FGY2, FGS], [1,    FGY2, FGS]]],
  // Bottom rail
  [BlockFace.TOP,    [[0,    FGY1, FGE], [1,    FGY1, FGE], [1,    FGY1, FGS], [0,    FGY1, FGS]]],
  [BlockFace.FRONT,  [[0,    0,    FGE], [1,    0,    FGE], [1,    FGY1, FGE], [0,    FGY1, FGE]]],
  [BlockFace.BACK,   [[1,    0,    FGS], [0,    0,    FGS], [0,    FGY1, FGS], [1,    FGY1, FGS]]],
];

// ─── Fence Gate open: posts splayed to the sides ─────────────────────────────

/* prettier-ignore */
export const FENCE_GATE_OPEN_FACES: FaceDef[] = [
  // Left post (extends forward along Z)
  [BlockFace.TOP,    [[FGL,  1,    0],   [FGR,  1,    0],   [FGR,  1,    FGS], [FGL,  1,    FGS]]],
  [BlockFace.BOTTOM, [[FGL,  0,    FGS], [FGR,  0,    FGS], [FGR,  0,    0],   [FGL,  0,    0]]],
  [BlockFace.FRONT,  [[FGL,  0,    FGS], [FGR,  0,    FGS], [FGR,  1,    FGS], [FGL,  1,    FGS]]],
  [BlockFace.BACK,   [[FGR,  0,    0],   [FGL,  0,    0],   [FGL,  1,    0],   [FGR,  1,    0]]],
  [BlockFace.LEFT,   [[FGL,  0,    0],   [FGL,  0,    FGS], [FGL,  1,    FGS], [FGL,  1,    0]]],
  [BlockFace.RIGHT,  [[FGR,  0,    FGS], [FGR,  0,    0],   [FGR,  1,    0],   [FGR,  1,    FGS]]],
  // Right post (extends backward)
  [BlockFace.TOP,    [[FGRL, 1,    FGE], [FGRR, 1,    FGE], [FGRR, 1,    1],   [FGRL, 1,    1]]],
  [BlockFace.BOTTOM, [[FGRL, 0,    1],   [FGRR, 0,    1],   [FGRR, 0,    FGE], [FGRL, 0,    FGE]]],
  [BlockFace.FRONT,  [[FGRL, 0,    1],   [FGRR, 0,    1],   [FGRR, 1,    1],   [FGRL, 1,    1]]],
  [BlockFace.BACK,   [[FGRR, 0,    FGE], [FGRL, 0,    FGE], [FGRL, 1,    FGE], [FGRR, 1,    FGE]]],
  [BlockFace.LEFT,   [[FGRL, 0,    FGE], [FGRL, 0,    1],   [FGRL, 1,    1],   [FGRL, 1,    FGE]]],
  [BlockFace.RIGHT,  [[FGRR, 0,    1],   [FGRR, 0,    FGE], [FGRR, 1,    FGE], [FGRR, 1,    1]]],
];
