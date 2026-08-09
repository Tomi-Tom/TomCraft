/**
 * @file oreGenerator.ts
 * @description Noise-threshold ore placement for coal, iron, gold and diamond within per-ore depth bands
 * @author Tomi-Tom
 */

import { NoiseGenerator } from '../../core/math/noise';
import { BlockType } from '../block/blockType';

interface OreConfig {
  block: BlockType;
  minY: number;
  maxY: number;
  noiseOffset: number;
  threshold: number;
  scale: number;
}

const ORE_CONFIGS: readonly OreConfig[] = [
  { block: BlockType.COAL_ORE, minY: 0, maxY: 48, noiseOffset: 50, threshold: 0.72, scale: 6 },
  { block: BlockType.IRON_ORE, minY: 5, maxY: 40, noiseOffset: 100, threshold: 0.8, scale: 5 },
  { block: BlockType.GOLD_ORE, minY: 5, maxY: 30, noiseOffset: 150, threshold: 0.87, scale: 4 },
  { block: BlockType.DIAMOND_ORE, minY: 0, maxY: 16, noiseOffset: 200, threshold: 0.91, scale: 5 },
];

/**
 * Test whether an ore should be placed at the given world position.
 * Returns the ore BlockType, or null if no ore.
 *
 * Enhanced distribution:
 * - Coal: common at all levels (Y 0-48), larger veins
 * - Iron: concentrated at Y 5-40
 * - Gold: at Y 5-30
 * - Diamond: only Y 0-16, clusters of 3-8 via larger scale
 */
export function testOre(
  wx: number,
  y: number,
  wz: number,
  noise: NoiseGenerator,
): BlockType | null {
  for (const cfg of ORE_CONFIGS) {
    if (y < cfg.minY || y >= cfg.maxY) continue;
    const v = noise.raw3D(wx / cfg.scale, y / cfg.scale + cfg.noiseOffset, wz / cfg.scale);
    if (v > cfg.threshold) return cfg.block;
  }
  return null;
}
