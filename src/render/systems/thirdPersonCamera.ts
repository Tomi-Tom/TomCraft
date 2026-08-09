/**
 * @file thirdPersonCamera.ts
 * @description Third-person camera placement with stepwise distance clamping against solid blocks
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { Transform } from '../../gameplay/components/transform';
import { readBlock } from '../../gameplay/systems/blockRaycast';
import { isSolid } from '../../world/block/blockRegistry';

const TP_DIST = 4.5;
const TP_HEIGHT = 1.5;
const TP_RIGHT_OFFSET = 0.6;
const TP_MIN_DIST = 1.0;
const TP_STEP = 0.25;

export function computeThirdPersonCam(
  t: Transform,
  eye: number,
  cm?: ChunkManager,
): [number, number, number] {
  const headY = t.y + eye;
  const sinY = Math.sin(t.ry),
    cosY = Math.cos(t.ry);
  const rightX = -cosY,
    rightZ = sinY;
  let dist = TP_DIST;
  if (cm) dist = clampCameraDist(t.x, headY, t.z, sinY, cosY, rightX, rightZ, cm);
  const camX = t.x + sinY * dist + rightX * TP_RIGHT_OFFSET;
  const camZ = t.z + cosY * dist + rightZ * TP_RIGHT_OFFSET;
  return [camX, headY + TP_HEIGHT, camZ];
}

function clampCameraDist(
  px: number,
  py: number,
  pz: number,
  sinY: number,
  cosY: number,
  rx: number,
  rz: number,
  cm: ChunkManager,
): number {
  for (let d = TP_DIST; d > TP_MIN_DIST; d -= TP_STEP) {
    const cx = px + sinY * d + rx * TP_RIGHT_OFFSET;
    const cz = pz + cosY * d + rz * TP_RIGHT_OFFSET;
    const cy = py + TP_HEIGHT;
    if (!isSolid(readBlock(Math.floor(cx), Math.floor(cy), Math.floor(cz), cm))) return d;
  }
  return TP_MIN_DIST;
}
