/**
 * Phase 7.A — coverage for src/world/fluid/fluidType.ts.
 *
 * Pure registry of fluid defs. The module auto-registers water + lava
 * at import time, so every test starts with those two entries already
 * in the registry.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  getFluidDef,
  getFluidForBlock,
  isSourceBlock,
  isFlowingBlock,
  allFluids,
  registerFluid,
} from '../../world/fluid/fluidType';
import { BlockType } from '../../world/block/blockType';

describe('built-in fluids registered at module load', () => {
  it('water is registered with the expected shape', () => {
    const water = getFluidDef('water');
    expect(water).toBeDefined();
    if (!water) return;
    expect(water.sourceBlock).toBe(BlockType.WATER);
    expect(water.flowingBlock).toBe(BlockType.FLOWING_WATER);
    expect(water.maxDistance).toBe(7);
    expect(water.lightEmission).toBe(0);
    expect(water.damagePerSecond).toBe(0);
  });

  it('lava is registered, slower than water, deals damage, emits light', () => {
    const lava = getFluidDef('lava');
    const water = getFluidDef('water');
    expect(lava).toBeDefined();
    if (!lava || !water) return;
    expect(lava.sourceBlock).toBe(BlockType.LAVA);
    expect(lava.flowingBlock).toBe(BlockType.FLOWING_LAVA);
    expect(lava.spreadDelay).toBeGreaterThan(water.spreadDelay);
    expect(lava.damagePerSecond).toBeGreaterThan(0);
    expect(lava.lightEmission).toBe(15);
    expect(lava.maxDistance).toBeLessThan(water.maxDistance);
  });

  it('getFluidDef returns undefined for unknown ids', () => {
    expect(getFluidDef('nope')).toBeUndefined();
  });
});

describe('block → fluid lookup', () => {
  it('source and flowing variants both map back to the same def', () => {
    const fromSource = getFluidForBlock(BlockType.WATER);
    const fromFlowing = getFluidForBlock(BlockType.FLOWING_WATER);
    expect(fromSource).toBeDefined();
    expect(fromSource).toBe(fromFlowing);
  });

  it('lava source and flowing both map to the lava def', () => {
    const fromSource = getFluidForBlock(BlockType.LAVA);
    const fromFlowing = getFluidForBlock(BlockType.FLOWING_LAVA);
    expect(fromSource?.id).toBe('lava');
    expect(fromFlowing?.id).toBe('lava');
  });

  it('non-fluid blocks return undefined', () => {
    expect(getFluidForBlock(BlockType.STONE)).toBeUndefined();
    expect(getFluidForBlock(BlockType.AIR)).toBeUndefined();
    expect(getFluidForBlock(BlockType.DIRT)).toBeUndefined();
  });
});

describe('isSourceBlock / isFlowingBlock', () => {
  it('water and lava source blocks are sources, not flowing', () => {
    expect(isSourceBlock(BlockType.WATER)).toBe(true);
    expect(isSourceBlock(BlockType.LAVA)).toBe(true);
    expect(isFlowingBlock(BlockType.WATER)).toBe(false);
    expect(isFlowingBlock(BlockType.LAVA)).toBe(false);
  });

  it('flowing variants are flowing, not sources', () => {
    expect(isFlowingBlock(BlockType.FLOWING_WATER)).toBe(true);
    expect(isFlowingBlock(BlockType.FLOWING_LAVA)).toBe(true);
    expect(isSourceBlock(BlockType.FLOWING_WATER)).toBe(false);
    expect(isSourceBlock(BlockType.FLOWING_LAVA)).toBe(false);
  });

  it('non-fluid blocks are neither', () => {
    expect(isSourceBlock(BlockType.STONE)).toBe(false);
    expect(isFlowingBlock(BlockType.STONE)).toBe(false);
  });
});

describe('allFluids and registerFluid', () => {
  it('allFluids includes the built-ins', () => {
    const ids = allFluids().map((f) => f.id);
    expect(ids).toContain('water');
    expect(ids).toContain('lava');
  });

  it('registerFluid adds to the registry and to the block lookup', () => {
    // Re-register the same ids — exercises the upsert path without
    // polluting the registry with bogus blocks.
    const before = allFluids().length;
    registerFluid({
      id: 'water',
      sourceBlock: BlockType.WATER,
      flowingBlock: BlockType.FLOWING_WATER,
      maxDistance: 7,
      spreadDelay: 8,
      damagePerSecond: 0,
      movementModifier: 0.4,
      lightEmission: 0,
      flowsDownFirst: true,
    });
    expect(allFluids().length).toBe(before);
    expect(getFluidForBlock(BlockType.WATER)?.id).toBe('water');
  });
});
