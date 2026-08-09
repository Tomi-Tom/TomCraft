/**
 * @file customBlockGeometry3.ts
 * @description Face vertex definitions for slab, stair and sign (panel plus post) block shapes
 * @author Tomi-Tom
 */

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

// ─── Sign: thin front panel (Y 0.3→0.9) + small post (Y 0→0.3) ────────────

const SD = 0.05; // sign depth (half each side of center)
const SB = 0.3; // sign bottom
const ST = 0.9; // sign top
const PS = 0.4375; // post start
const PE = 0.5625; // post end

/* prettier-ignore */
const SIGN_PANEL: FaceDef[] = [
  [BlockFace.TOP,    [[0,ST,0.5+SD],[1,ST,0.5+SD],[1,ST,0.5-SD],[0,ST,0.5-SD]]],
  [BlockFace.BOTTOM, [[0,SB,0.5-SD],[1,SB,0.5-SD],[1,SB,0.5+SD],[0,SB,0.5+SD]]],
  [BlockFace.FRONT,  [[0,SB,0.5+SD],[1,SB,0.5+SD],[1,ST,0.5+SD],[0,ST,0.5+SD]]],
  [BlockFace.BACK,   [[1,SB,0.5-SD],[0,SB,0.5-SD],[0,ST,0.5-SD],[1,ST,0.5-SD]]],
  [BlockFace.LEFT,   [[0,SB,0.5-SD],[0,SB,0.5+SD],[0,ST,0.5+SD],[0,ST,0.5-SD]]],
  [BlockFace.RIGHT,  [[1,SB,0.5+SD],[1,SB,0.5-SD],[1,ST,0.5-SD],[1,ST,0.5+SD]]],
];

/* prettier-ignore */
const SIGN_POST: FaceDef[] = [
  [BlockFace.FRONT,  [[PS,0,PE],[PE,0,PE],[PE,SB,PE],[PS,SB,PE]]],
  [BlockFace.BACK,   [[PE,0,PS],[PS,0,PS],[PS,SB,PS],[PE,SB,PS]]],
  [BlockFace.LEFT,   [[PS,0,PS],[PS,0,PE],[PS,SB,PE],[PS,SB,PS]]],
  [BlockFace.RIGHT,  [[PE,0,PE],[PE,0,PS],[PE,SB,PS],[PE,SB,PE]]],
];

export const SIGN_FACES: FaceDef[] = [...SIGN_PANEL, ...SIGN_POST];
