/**
 * @file customBlockGeometry.ts
 * @description Inset cactus face vertex definitions plus the shared FaceDef tuple type
 * @author Tomi-Tom
 */

import { BlockFace } from '../block/blockFace';

export type FaceDef = [BlockFace, number[][]];
const I = 0.125;

/* prettier-ignore */
export const CACTUS_FACES: FaceDef[] = [
  [BlockFace.TOP,[[I,1,1-I],[1-I,1,1-I],[1-I,1,I],[I,1,I]]],
  [BlockFace.BOTTOM,[[I,0,I],[1-I,0,I],[1-I,0,1-I],[I,0,1-I]]],
  [BlockFace.FRONT,[[I,0,1-I],[1-I,0,1-I],[1-I,1,1-I],[I,1,1-I]]],
  [BlockFace.BACK,[[1-I,0,I],[I,0,I],[I,1,I],[1-I,1,I]]],
  [BlockFace.LEFT,[[I,0,I],[I,0,1-I],[I,1,1-I],[I,1,I]]],
  [BlockFace.RIGHT,[[1-I,0,1-I],[1-I,0,I],[1-I,1,I],[1-I,1,1-I]]],
];
