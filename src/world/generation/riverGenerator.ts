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
  const riverValue = Math.abs(riverNoise.fbm2D(wx / 800, wz / 800, 3, 0.5));
  const widthMod = riverWidthNoise.raw2D(wx / 200, wz / 200) * 0.5 + 0.5;
  const threshold = 0.015 + widthMod * 0.015;

  // Mountain fade-out: smooth from Y=35 to Y=40
  const carveFactor = Math.max(0, Math.min(1, (40 - surfaceY) / 5));

  const isRiver = riverValue < threshold && carveFactor > 0;
  const isBank = !isRiver && riverValue < threshold * 1.8 && carveFactor > 0;

  return { isRiver, isBank, carveFactor };
}

export function getRiverBedY(carveFactor: number): number {
  return Math.floor(SEA_LEVEL - 2 * carveFactor);
}
