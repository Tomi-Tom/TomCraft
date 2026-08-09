/**
 * @file railDoorGeometry.ts
 * @description Rail face definition: a single flat top quad sitting just above the ground
 * @author Tomi-Tom
 */

import { BlockFace } from '../block/blockFace';
import type { FaceDef } from './customBlockGeometry';

// ─── Rail: flat quad just above ground ───────────────────────────────────────

const RAY1 = 0.01,
  RAY2 = 0.02;
/* prettier-ignore */
export const RAIL_FACES: FaceDef[] = [
  [BlockFace.TOP, [[0, RAY1, 0], [1, RAY1, 0], [1, RAY2, 1], [0, RAY2, 1]]],
];
