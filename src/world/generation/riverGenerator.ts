/**
 * @file riverGenerator.ts
 * @description Samples meandering river presence, banks, depth and edge falloff from layered noise
 * @author Tomi-Tom
 */

import { NoiseGenerator } from '../../core/math/noise';
import { SEA_LEVEL } from '../../core/utils/constants';

export interface RiverData {
  isRiver: boolean;
  isBank: boolean;
  carveFactor: number;
  /** Depth of river in blocks (4-8). */
  riverDepth: number;
  /** 0 at river edge, 1 at center – used for fluid level falloff. */
  edgeFactor: number;
}

/**
 * Sample river presence at a world-space column.
 * Uses a secondary noise layer to meander the path and vary depth.
 */
export function sampleRiver(
  wx: number,
  wz: number,
  surfaceY: number,
  riverNoise: NoiseGenerator,
  riverWidthNoise: NoiseGenerator,
): RiverData {
  // Meander offset: shift sample coords by secondary noise
  const meanderX = riverWidthNoise.raw2D(wx / 400 + 100, wz / 400 + 100) * 12;
  const meanderZ = riverWidthNoise.raw2D(wx / 400 + 200, wz / 400 + 200) * 12;

  const riverValue = Math.abs(
    riverNoise.fbm2D((wx + meanderX) / 900, (wz + meanderZ) / 900, 3, 0.5),
  );
  const widthMod = riverWidthNoise.raw2D(wx / 200, wz / 200) * 0.5 + 0.5;
  const threshold = 0.018 + widthMod * 0.017;

  // Fade rivers based on elevation
  const lowFade = Math.max(0, Math.min(1, (surfaceY - SEA_LEVEL - 3) / 3));
  const highFade = Math.max(0, Math.min(1, (38 - surfaceY) / 5));
  const carveFactor = lowFade * highFade;

  const isRiver = riverValue < threshold && carveFactor > 0.1;
  const bankThreshold = threshold * 2.0;
  const isBank = !isRiver && riverValue < bankThreshold && carveFactor > 0.1;

  // Edge factor: 1 at center, 0 at edge of river
  const edgeFactor = isRiver ? 1 - riverValue / threshold : 0;

  // Depth varies 4-8 blocks via noise
  const depthNoise = riverWidthNoise.raw2D(wx / 150 + 300, wz / 150 + 300);
  const riverDepth = Math.round(6 + depthNoise * 2);

  return { isRiver, isBank, carveFactor, riverDepth, edgeFactor };
}

/** River bed Y position with variable depth. */
export function getRiverBedY(surfaceY: number, depth: number): number {
  return Math.max(surfaceY - depth, SEA_LEVEL - 6);
}
