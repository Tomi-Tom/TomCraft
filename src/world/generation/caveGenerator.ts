import { NoiseGenerator } from '../../core/math/noise';
import { SEA_LEVEL } from '../../core/utils/constants';

/**
 * Test whether a voxel should be carved out as a cave.
 * Uses worm-cave technique: two 3D noise samples A,B;
 * where A^2 + B^2 < threshold => tunnel.
 *
 * Three systems: wide worms, noodle passages, room zones.
 */
export function isCave(
  wx: number, y: number, wz: number, surf: number,
  caveNoise: NoiseGenerator,
): boolean {
  if (y >= surf - 4) return false;
  if (y <= 1) return false;

  const depthFade = Math.min(1.0, (y - 2) / 10.0);

  if (isWormCave(wx, y, wz, depthFade, caveNoise)) return true;
  if (isNoodleCave(wx, y, wz, depthFade, caveNoise)) return true;
  return false;
}

function isWormCave(
  wx: number, y: number, wz: number, depthFade: number,
  noise: NoiseGenerator,
): boolean {
  const sc = 1 / 22;
  const a = noise.raw3D(wx * sc, y * sc * 0.75, wz * sc);
  const b = noise.raw3D(wx * sc + 531.7, y * sc * 0.75 + 243, wz * sc + 761.9);
  const worm = a * a + b * b;

  const roomBoost = getRoomBoost(wx, y, wz, noise);
  return worm < (0.048 * depthFade + roomBoost);
}

function isNoodleCave(
  wx: number, y: number, wz: number, depthFade: number,
  noise: NoiseGenerator,
): boolean {
  const sc = 1 / 12;
  const a = noise.raw3D(wx * sc + 1000, y * sc * 0.65 + 500, wz * sc + 1000);
  const b = noise.raw3D(wx * sc + 1300, y * sc * 0.65 + 750, wz * sc + 1300);
  const noodle = a * a + b * b;
  return noodle < 0.007 * depthFade;
}

function getRoomBoost(
  wx: number, y: number, wz: number, noise: NoiseGenerator,
): number {
  const sc = 1 / 52;
  const room = noise.raw3D(wx * sc + 300, y * sc * 0.6 + 300, wz * sc + 300);
  return room > 0.58 ? 0.048 : 0.0;
}

/** Test for ravine carving. Returns [bottom, top] or null. */
export function ravineRange(
  wx: number, wz: number, surf: number, noise: NoiseGenerator,
): [number, number] | null {
  const sc = 1 / 80;
  const rA = noise.raw2D(wx * sc + 800, wz * sc + 800);
  const rB = noise.raw2D(wx * sc + 920, wz * sc + 920);
  const halfW = 0.028 + (rB * 0.5 + 0.5) * 0.018;
  if (Math.abs(rA) > halfW) return null;

  const bottom = Math.max(3, Math.floor(
    SEA_LEVEL - 8 + noise.raw2D(wx / 40 + 700, wz / 40 + 700) * 6,
  ));
  const top = surf - 3;
  if (top <= bottom + 3) return null;
  return [bottom, top];
}
