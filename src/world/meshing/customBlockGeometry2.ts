/**
 * @file customBlockGeometry2.ts
 * @description Face vertex definitions for ladder, lantern, torch, bed and fence block shapes
 * @author Tomi-Tom
 */

import { BlockFace } from '../block/blockFace';
import type { FaceDef } from './customBlockGeometry';

const LT = 0.1;

/* prettier-ignore */
export const LADDER_FACES: FaceDef[] = [
  [BlockFace.TOP,[[0,1,LT],[1,1,LT],[1,1,0],[0,1,0]]],
  [BlockFace.BOTTOM,[[0,0,0],[1,0,0],[1,0,LT],[0,0,LT]]],
  [BlockFace.FRONT,[[0,0,LT],[1,0,LT],[1,1,LT],[0,1,LT]]],
  [BlockFace.BACK,[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]],
  [BlockFace.LEFT,[[0,0,0],[0,0,LT],[0,1,LT],[0,1,0]]],
  [BlockFace.RIGHT,[[1,0,LT],[1,0,0],[1,1,0],[1,1,LT]]],
];

const LS = 0.25,
  LE = 0.75,
  LH = 0.6;
/* prettier-ignore */
export const LANTERN_FACES: FaceDef[] = [
  [BlockFace.TOP,[[LS,LH,LE],[LE,LH,LE],[LE,LH,LS],[LS,LH,LS]]],
  [BlockFace.BOTTOM,[[LS,0,LS],[LE,0,LS],[LE,0,LE],[LS,0,LE]]],
  [BlockFace.FRONT,[[LS,0,LE],[LE,0,LE],[LE,LH,LE],[LS,LH,LE]]],
  [BlockFace.BACK,[[LE,0,LS],[LS,0,LS],[LS,LH,LS],[LE,LH,LS]]],
  [BlockFace.LEFT,[[LS,0,LS],[LS,0,LE],[LS,LH,LE],[LS,LH,LS]]],
  [BlockFace.RIGHT,[[LE,0,LE],[LE,0,LS],[LE,LH,LS],[LE,LH,LE]]],
];

const TS = 0.4375,
  TE = 0.5625,
  TH = 0.625;
/* prettier-ignore */
export const TORCH_FACES: FaceDef[] = [
  [BlockFace.TOP,[[TS,TH,TE],[TE,TH,TE],[TE,TH,TS],[TS,TH,TS]]],
  [BlockFace.BOTTOM,[[TS,0,TS],[TE,0,TS],[TE,0,TE],[TS,0,TE]]],
  [BlockFace.FRONT,[[TS,0,TE],[TE,0,TE],[TE,TH,TE],[TS,TH,TE]]],
  [BlockFace.BACK,[[TE,0,TS],[TS,0,TS],[TS,TH,TS],[TE,TH,TS]]],
  [BlockFace.LEFT,[[TS,0,TS],[TS,0,TE],[TS,TH,TE],[TS,TH,TS]]],
  [BlockFace.RIGHT,[[TE,0,TE],[TE,0,TS],[TE,TH,TS],[TE,TH,TE]]],
];

const BH = 0.5;
/* prettier-ignore */
export const BED_FACES: FaceDef[] = [
  [BlockFace.TOP,[[0,BH,1],[1,BH,1],[1,BH,0],[0,BH,0]]],
  [BlockFace.BOTTOM,[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
  [BlockFace.FRONT,[[0,0,1],[1,0,1],[1,BH,1],[0,BH,1]]],
  [BlockFace.BACK,[[1,0,0],[0,0,0],[0,BH,0],[1,BH,0]]],
  [BlockFace.LEFT,[[0,0,0],[0,0,1],[0,BH,1],[0,BH,0]]],
  [BlockFace.RIGHT,[[1,0,1],[1,0,0],[1,BH,0],[1,BH,1]]],
];

const FS = 0.375,
  FE = 0.625;
/* prettier-ignore */
export const FENCE_FACES: FaceDef[] = [
  [BlockFace.TOP,[[FS,1,FE],[FE,1,FE],[FE,1,FS],[FS,1,FS]]],
  [BlockFace.BOTTOM,[[FS,0,FS],[FE,0,FS],[FE,0,FE],[FS,0,FE]]],
  [BlockFace.FRONT,[[FS,0,FE],[FE,0,FE],[FE,1,FE],[FS,1,FE]]],
  [BlockFace.BACK,[[FE,0,FS],[FS,0,FS],[FS,1,FS],[FE,1,FS]]],
  [BlockFace.LEFT,[[FS,0,FS],[FS,0,FE],[FS,1,FE],[FS,1,FS]]],
  [BlockFace.RIGHT,[[FE,0,FE],[FE,0,FS],[FE,1,FS],[FE,1,FE]]],
];
