import { NoiseGenerator } from '../../core/math/noise';
import { BlockType } from '../block/blockType';

interface OreConfig {
  block: BlockType;
  maxY: number;
  noiseOffset: number;
  threshold: number;
  scale: number;
}

const ORE_CONFIGS: readonly OreConfig[] = [
  { block: BlockType.COAL_ORE, maxY: 32, noiseOffset: 50, threshold: 0.76, scale: 5 },
  { block: BlockType.IRON_ORE, maxY: 20, noiseOffset: 100, threshold: 0.82, scale: 4 },
  { block: BlockType.GOLD_ORE, maxY: 14, noiseOffset: 150, threshold: 0.88, scale: 4 },
  { block: BlockType.DIAMOND_ORE, maxY: 8, noiseOffset: 200, threshold: 0.93, scale: 4 },
];

/**
 * Test whether an ore should be placed at the given world position.
 * Returns the ore BlockType, or null if no ore.
 */
export function testOre(
  wx: number, y: number, wz: number, noise: NoiseGenerator,
): BlockType | null {
  for (const cfg of ORE_CONFIGS) {
    if (y >= cfg.maxY) continue;
    const v = noise.raw3D(
      wx / cfg.scale,
      y / cfg.scale + cfg.noiseOffset,
      wz / cfg.scale,
    );
    if (v > cfg.threshold) return cfg.block;
  }
  return null;
}
