import { NoiseGenerator } from '../../core/math/noise';
import { SEA_LEVEL } from '../../core/utils/constants';

export interface RiverData {
  isRiver: boolean;
  isBank: boolean;
  carveFactor: number;
}

export function sampleRiver(
  wx: number,
  wz: number,
  surfaceY: number,
  riverNoise: NoiseGenerator,
  riverWidthNoise: NoiseGenerator,
): RiverData {
  const riverValue = Math.abs(riverNoise.fbm2D(wx / 900, wz / 900, 3, 0.5));
  const widthMod = riverWidthNoise.raw2D(wx / 200, wz / 200) * 0.5 + 0.5;
  const threshold = 0.012 + widthMod * 0.012;

  // Only carve rivers on terrain above sea level+3, fade out near mountains (Y>38)
  const lowFade = Math.max(0, Math.min(1, (surfaceY - SEA_LEVEL - 3) / 3));
  const highFade = Math.max(0, Math.min(1, (38 - surfaceY) / 5));
  const carveFactor = lowFade * highFade;

  const isRiver = riverValue < threshold && carveFactor > 0.1;
  const isBank = !isRiver && riverValue < threshold * 1.6 && carveFactor > 0.1;

  return { isRiver, isBank, carveFactor };
}

/** River bed is 3 blocks below surface (shallow rivers). */
export function getRiverBedY(surfaceY: number): number {
  return Math.max(surfaceY - 3, SEA_LEVEL - 1);
}
