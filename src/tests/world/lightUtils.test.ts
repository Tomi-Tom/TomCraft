/**
 * Phase 7.A — coverage for src/world/lighting/lightUtils.ts.
 * Pure block-type lookups feeding the BFS propagation tested in
 * lighting.test.ts. Verifies emission values stay in [0, 15] and
 * the published "what counts as a light source" set is stable.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { getLightEmission, isLightBlocker } from '../../world/lighting/lightUtils';
import { BlockType } from '../../world/block/blockType';

describe('getLightEmission', () => {
  it('lantern emits at the maximum (15)', () => {
    expect(getLightEmission(BlockType.LANTERN)).toBe(15);
  });

  it('both lava forms emit at maximum', () => {
    expect(getLightEmission(BlockType.LAVA)).toBe(15);
    expect(getLightEmission(BlockType.FLOWING_LAVA)).toBe(15);
  });

  it('REDSTONE_LAMP_ON emits at maximum', () => {
    expect(getLightEmission(BlockType.REDSTONE_LAMP_ON)).toBe(15);
  });

  it('torch emits 14', () => {
    expect(getLightEmission(BlockType.TORCH)).toBe(14);
  });

  it('redstone torch emits half (7)', () => {
    expect(getLightEmission(BlockType.REDSTONE_TORCH)).toBe(7);
  });

  it('lit furnace emits 13', () => {
    expect(getLightEmission(BlockType.FURNACE_LIT)).toBe(13);
  });

  it('non-emitting blocks return 0', () => {
    expect(getLightEmission(BlockType.AIR)).toBe(0);
    expect(getLightEmission(BlockType.STONE)).toBe(0);
    expect(getLightEmission(BlockType.WOOD_OAK)).toBe(0);
    expect(getLightEmission(BlockType.WATER)).toBe(0);
  });

  it('every emission stays within [0, 15]', () => {
    for (const bt of [
      BlockType.LANTERN,
      BlockType.LAVA,
      BlockType.FLOWING_LAVA,
      BlockType.REDSTONE_LAMP_ON,
      BlockType.TORCH,
      BlockType.REDSTONE_TORCH,
      BlockType.FURNACE_LIT,
    ]) {
      const e = getLightEmission(bt);
      expect(e).toBeGreaterThanOrEqual(0);
      expect(e).toBeLessThanOrEqual(15);
    }
  });
});

describe('isLightBlocker', () => {
  it('AIR does not block light', () => {
    expect(isLightBlocker(BlockType.AIR)).toBe(false);
  });

  it('opaque solid blocks the light', () => {
    expect(isLightBlocker(BlockType.STONE)).toBe(true);
    expect(isLightBlocker(BlockType.DIRT)).toBe(true);
  });

  it('transparent solids (glass, leaves) do not block light', () => {
    expect(isLightBlocker(BlockType.GLASS)).toBe(false);
    // Leaves are typically transparent in Minecraft-likes
    expect(isLightBlocker(BlockType.LEAVES_OAK)).toBe(false);
  });

  it('water does not block light (it is fluid, not opaque)', () => {
    expect(isLightBlocker(BlockType.WATER)).toBe(false);
  });
});
