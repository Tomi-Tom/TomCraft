import { BlockFace } from '../block/blockFace';

export type FaceDef = [BlockFace, number[][]];
const T = 0.15;
const I = 0.125;

/* prettier-ignore */
export const DOOR_CLOSED: FaceDef[] = [
  [BlockFace.TOP,[[0,1,T],[1,1,T],[1,1,0],[0,1,0]]],[BlockFace.BOTTOM,[[0,0,0],[1,0,0],[1,0,T],[0,0,T]]],
  [BlockFace.FRONT,[[0,0,T],[1,0,T],[1,1,T],[0,1,T]]],[BlockFace.BACK,[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]],
  [BlockFace.LEFT,[[0,0,0],[0,0,T],[0,1,T],[0,1,0]]],[BlockFace.RIGHT,[[1,0,T],[1,0,0],[1,1,0],[1,1,T]]],
];
/* prettier-ignore */
export const DOOR_OPEN: FaceDef[] = [
  [BlockFace.TOP,[[0,1,1],[T,1,1],[T,1,0],[0,1,0]]],[BlockFace.BOTTOM,[[0,0,0],[T,0,0],[T,0,1],[0,0,1]]],
  [BlockFace.FRONT,[[0,0,1],[T,0,1],[T,1,1],[0,1,1]]],[BlockFace.BACK,[[T,0,0],[0,0,0],[0,1,0],[T,1,0]]],
  [BlockFace.LEFT,[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]],[BlockFace.RIGHT,[[T,0,1],[T,0,0],[T,1,0],[T,1,1]]],
];
/* prettier-ignore */
export const CACTUS_FACES: FaceDef[] = [
  [BlockFace.TOP,[[I,1,1-I],[1-I,1,1-I],[1-I,1,I],[I,1,I]]],
  [BlockFace.BOTTOM,[[I,0,I],[1-I,0,I],[1-I,0,1-I],[I,0,1-I]]],
  [BlockFace.FRONT,[[I,0,1-I],[1-I,0,1-I],[1-I,1,1-I],[I,1,1-I]]],
  [BlockFace.BACK,[[1-I,0,I],[I,0,I],[I,1,I],[1-I,1,I]]],
  [BlockFace.LEFT,[[I,0,I],[I,0,1-I],[I,1,1-I],[I,1,I]]],
  [BlockFace.RIGHT,[[1-I,0,1-I],[1-I,0,I],[1-I,1,I],[1-I,1,1-I]]],
];
