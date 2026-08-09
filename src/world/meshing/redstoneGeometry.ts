/**
 * @file redstoneGeometry.ts
 * @description Face definitions for redstone dust, torch, lever, button, pressure plate and repeater
 * @author Tomi-Tom
 */

import { BlockFace } from '../block/blockFace';
import type { FaceDef } from './customBlockGeometry';

// ─── Redstone Dust: flat X cross just above ground (Y=0.01) ─────────────────

const RY = 0.01;
/* prettier-ignore */
export const REDSTONE_DUST_FACES: FaceDef[] = [
  // Quad 1: runs along Z axis (full X width)
  [BlockFace.TOP, [[0, RY, 0.375], [1, RY, 0.375], [1, RY, 0.625], [0, RY, 0.625]]],
  // Quad 2: runs along X axis (full Z width)
  [BlockFace.TOP, [[0.375, RY, 0], [0.625, RY, 0], [0.625, RY, 1], [0.375, RY, 1]]],
];

// ─── Redstone Torch: same shape as regular torch ────────────────────────────

const TS = 0.375,
  TE = 0.625,
  TH = 0.625;
/* prettier-ignore */
export const REDSTONE_TORCH_FACES: FaceDef[] = [
  [BlockFace.TOP,    [[TS, TH, TE], [TE, TH, TE], [TE, TH, TS], [TS, TH, TS]]],
  [BlockFace.BOTTOM, [[TS, 0, TS],  [TE, 0, TS],  [TE, 0, TE],  [TS, 0, TE]]],
  [BlockFace.FRONT,  [[TS, 0, TE],  [TE, 0, TE],  [TE, TH, TE], [TS, TH, TE]]],
  [BlockFace.BACK,   [[TE, 0, TS],  [TS, 0, TS],  [TS, TH, TS], [TE, TH, TS]]],
  [BlockFace.LEFT,   [[TS, 0, TS],  [TS, 0, TE],  [TS, TH, TE], [TS, TH, TS]]],
  [BlockFace.RIGHT,  [[TE, 0, TE],  [TE, 0, TS],  [TE, TH, TS], [TE, TH, TE]]],
];

// ─── Lever: flat base + small post ──────────────────────────────────────────

const LBS = 0.25,
  LBE = 0.75,
  LBH = 0.1875;
const LPS = 0.4375,
  LPE = 0.5625,
  LPH = 0.625;
/* prettier-ignore */
export const LEVER_FACES: FaceDef[] = [
  // Base
  [BlockFace.TOP,    [[LBS, LBH, LBE], [LBE, LBH, LBE], [LBE, LBH, LBS], [LBS, LBH, LBS]]],
  [BlockFace.BOTTOM, [[LBS, 0, LBS],   [LBE, 0, LBS],   [LBE, 0, LBE],   [LBS, 0, LBE]]],
  [BlockFace.FRONT,  [[LBS, 0, LBE],   [LBE, 0, LBE],   [LBE, LBH, LBE], [LBS, LBH, LBE]]],
  [BlockFace.BACK,   [[LBE, 0, LBS],   [LBS, 0, LBS],   [LBS, LBH, LBS], [LBE, LBH, LBS]]],
  [BlockFace.LEFT,   [[LBS, 0, LBS],   [LBS, 0, LBE],   [LBS, LBH, LBE], [LBS, LBH, LBS]]],
  [BlockFace.RIGHT,  [[LBE, 0, LBE],   [LBE, 0, LBS],   [LBE, LBH, LBS], [LBE, LBH, LBE]]],
  // Post
  [BlockFace.TOP,    [[LPS, LPH, LPE], [LPE, LPH, LPE], [LPE, LPH, LPS], [LPS, LPH, LPS]]],
  [BlockFace.FRONT,  [[LPS, LBH, LPE], [LPE, LBH, LPE], [LPE, LPH, LPE], [LPS, LPH, LPE]]],
  [BlockFace.BACK,   [[LPE, LBH, LPS], [LPS, LBH, LPS], [LPS, LPH, LPS], [LPE, LPH, LPS]]],
  [BlockFace.LEFT,   [[LPS, LBH, LPS], [LPS, LBH, LPE], [LPS, LPH, LPE], [LPS, LPH, LPS]]],
  [BlockFace.RIGHT,  [[LPE, LBH, LPE], [LPE, LBH, LPS], [LPE, LPH, LPS], [LPE, LPH, LPE]]],
];

// ─── Button: small protruding box on south face ──────────────────────────────

const BTS = 0.3125,
  BTE = 0.6875,
  BTYS = 0.375,
  BTYE = 0.625;
/* prettier-ignore */
export const BUTTON_FACES: FaceDef[] = [
  [BlockFace.TOP,    [[BTS, BTYE, 1],    [BTE, BTYE, 1],    [BTE, BTYE, 0.875], [BTS, BTYE, 0.875]]],
  [BlockFace.BOTTOM, [[BTS, BTYS, 0.875],[BTE, BTYS, 0.875],[BTE, BTYS, 1],     [BTS, BTYS, 1]]],
  [BlockFace.FRONT,  [[BTS, BTYS, 1],    [BTE, BTYS, 1],    [BTE, BTYE, 1],     [BTS, BTYE, 1]]],
  [BlockFace.BACK,   [[BTE, BTYS, 0.875],[BTS, BTYS, 0.875],[BTS, BTYE, 0.875], [BTE, BTYE, 0.875]]],
  [BlockFace.LEFT,   [[BTS, BTYS, 0.875],[BTS, BTYS, 1],    [BTS, BTYE, 1],     [BTS, BTYE, 0.875]]],
  [BlockFace.RIGHT,  [[BTE, BTYS, 1],    [BTE, BTYS, 0.875],[BTE, BTYE, 0.875], [BTE, BTYE, 1]]],
];

// ─── Pressure Plate: flat slab on ground ─────────────────────────────────────

const PPS = 0.0625,
  PPE = 0.9375,
  PPH = 0.0625;
/* prettier-ignore */
export const PRESSURE_PLATE_FACES: FaceDef[] = [
  [BlockFace.TOP,    [[PPS, PPH, PPE], [PPE, PPH, PPE], [PPE, PPH, PPS], [PPS, PPH, PPS]]],
  [BlockFace.BOTTOM, [[PPS, 0, PPS],   [PPE, 0, PPS],   [PPE, 0, PPE],   [PPS, 0, PPE]]],
  [BlockFace.FRONT,  [[PPS, 0, PPE],   [PPE, 0, PPE],   [PPE, PPH, PPE], [PPS, PPH, PPE]]],
  [BlockFace.BACK,   [[PPE, 0, PPS],   [PPS, 0, PPS],   [PPS, PPH, PPS], [PPE, PPH, PPS]]],
  [BlockFace.LEFT,   [[PPS, 0, PPS],   [PPS, 0, PPE],   [PPS, PPH, PPE], [PPS, PPH, PPS]]],
  [BlockFace.RIGHT,  [[PPE, 0, PPE],   [PPE, 0, PPS],   [PPE, PPH, PPS], [PPE, PPH, PPE]]],
];

// ─── Repeater: thin slab (Y 0→0.125) ─────────────────────────────────────────

const RPH = 0.125;
/* prettier-ignore */
export const REPEATER_FACES: FaceDef[] = [
  [BlockFace.TOP,    [[0, RPH, 1], [1, RPH, 1], [1, RPH, 0], [0, RPH, 0]]],
  [BlockFace.BOTTOM, [[0, 0, 0],   [1, 0, 0],   [1, 0, 1],   [0, 0, 1]]],
  [BlockFace.FRONT,  [[0, 0, 1],   [1, 0, 1],   [1, RPH, 1], [0, RPH, 1]]],
  [BlockFace.BACK,   [[1, 0, 0],   [0, 0, 0],   [0, RPH, 0], [1, RPH, 0]]],
  [BlockFace.LEFT,   [[0, 0, 0],   [0, 0, 1],   [0, RPH, 1], [0, RPH, 0]]],
  [BlockFace.RIGHT,  [[1, 0, 1],   [1, 0, 0],   [1, RPH, 0], [1, RPH, 1]]],
];
