/**
 * Phase 7.A — coverage for src/gameplay/systems/furnaceSystem.ts.
 *
 * Pin the gameplay invariants:
 *   - smelting recipes (RAW_BEEF -> COOKED_BEEF, IRON_ORE -> IRON_INGOT, etc.)
 *     produce the exact output type and count after recipe.cookTime seconds
 *   - one fuel item is consumed when fuelTime drops to 0; fuelTime/maxFuelTime
 *     are then set to the fuel's burn duration (COAL = 80s)
 *   - furnace refuses to cook (cookTime stays at 0) when:
 *       - no input is present
 *       - input is non-smeltable (e.g. DIRT)
 *       - no fuel is present and the burn timer is already empty
 *   - output stacks with an existing same-type stack; rejected if it would
 *     overflow 64 or if the existing output is a different type
 *   - non-furnace tiles in the active set are silently dropped
 *
 * Both furnaceSystem (activeFurnaces Set) and tileEntity (store Map) own
 * module-level state. We dynamic-import BOTH after vi.resetModules() so
 * the system and the tile store always share the same module instance.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BlockType } from '../../world/block/blockType';
import type { FurnaceData } from '../../world/block/tileEntity';

beforeEach(() => {
  vi.resetModules();
});

async function loadModules() {
  const tile = await import('../../world/block/tileEntity');
  const sys = await import('../../gameplay/systems/furnaceSystem');
  return { ...tile, ...sys };
}

function placeFurnace(
  set: (x: number, y: number, z: number, data: FurnaceData) => void,
  create: () => FurnaceData,
  x: number,
  y: number,
  z: number,
  init?: Partial<FurnaceData>,
): FurnaceData {
  const f = create();
  if (init) Object.assign(f, init);
  set(x, y, z, f);
  return f;
}

function expectFurnace(t: ReturnType<typeof getTileSafe>): FurnaceData {
  if (!t || t.kind !== 'furnace') throw new Error('expected furnace tile');
  return t;
}

// Local typing helper (kept loose so we can avoid importing the union type
// in every callsite).
function getTileSafe(
  get: (x: number, y: number, z: number) => unknown,
  x: number,
  y: number,
  z: number,
): FurnaceData | undefined {
  const t = get(x, y, z) as { kind: string } | undefined;
  if (!t) return undefined;
  if (t.kind !== 'furnace') return undefined;
  return t as FurnaceData;
}

describe('smelting recipes produce the correct output', () => {
  it('RAW_BEEF + COAL -> COOKED_BEEF after cookTime seconds', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 0, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
    });
    m.trackFurnace(0, 64, 0);

    // cookTime for RAW_BEEF is 10s — tick exactly that.
    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 0, 64, 0));
    expect(f.output).toEqual({ type: BlockType.COOKED_BEEF, count: 1 });
    expect(f.input).toBeNull();
  });

  it('IRON_ORE + COAL -> IRON_INGOT after cookTime seconds', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 1, 64, 0, {
      input: { type: BlockType.IRON_ORE, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
    });
    m.trackFurnace(1, 64, 0);

    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 1, 64, 0));
    expect(f.output).toEqual({ type: BlockType.IRON_INGOT, count: 1 });
  });

  it('does not produce output before cookTime is reached', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 2, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
    });
    m.trackFurnace(2, 64, 0);

    // Less than the 10s cookTime.
    m.tickAllFurnaces(5);

    const f = expectFurnace(getTileSafe(m.getTile, 2, 64, 0));
    expect(f.output).toBeNull();
    expect(f.input).toEqual({ type: BlockType.RAW_BEEF, count: 1 });
    expect(f.cookTime).toBeGreaterThan(0);
  });
});

describe('fuel consumption', () => {
  it('consumes one fuel unit and sets fuelTime to the burn duration', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 3, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: { type: BlockType.COAL, count: 2 },
    });
    m.trackFurnace(3, 64, 0);

    // Tiny dt so fuel is consumed but cookTime barely advances. The
    // first call subtracts dt from the freshly-set fuelTime (80 - 0.01).
    m.tickAllFurnaces(0.01);

    const f = expectFurnace(getTileSafe(m.getTile, 3, 64, 0));
    expect(f.fuel).toEqual({ type: BlockType.COAL, count: 1 });
    expect(f.maxFuelTime).toBe(80); // COAL burn duration
    expect(f.fuelTime).toBeCloseTo(80 - 0.01, 5);
  });

  it('clears the fuel slot when the last unit is consumed', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 4, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
    });
    m.trackFurnace(4, 64, 0);

    m.tickAllFurnaces(0.01);

    const f = expectFurnace(getTileSafe(m.getTile, 4, 64, 0));
    expect(f.fuel).toBeNull();
  });
});

describe('refusal conditions', () => {
  it('does not cook when there is no input', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 5, 64, 0, {
      input: null,
      fuel: { type: BlockType.COAL, count: 1 },
    });
    m.trackFurnace(5, 64, 0);

    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 5, 64, 0));
    expect(f.cookTime).toBe(0);
    // No fuel is consumed when there is nothing to smelt.
    expect(f.fuel).toEqual({ type: BlockType.COAL, count: 1 });
    expect(f.fuelTime).toBe(0);
  });

  it('does not cook when input has no smelting recipe (DIRT)', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 6, 64, 0, {
      input: { type: BlockType.DIRT, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
    });
    m.trackFurnace(6, 64, 0);

    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 6, 64, 0));
    expect(f.cookTime).toBe(0);
    expect(f.output).toBeNull();
    expect(f.input).toEqual({ type: BlockType.DIRT, count: 1 });
  });

  it('does not cook when there is no fuel and burn timer is empty', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 7, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: null,
      fuelTime: 0,
    });
    m.trackFurnace(7, 64, 0);

    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 7, 64, 0));
    expect(f.cookTime).toBe(0);
    expect(f.output).toBeNull();
    expect(f.input).toEqual({ type: BlockType.RAW_BEEF, count: 1 });
  });
});

describe('output stacking rules', () => {
  it('stacks onto an existing same-type output', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 8, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
      output: { type: BlockType.COOKED_BEEF, count: 5 },
    });
    m.trackFurnace(8, 64, 0);

    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 8, 64, 0));
    expect(f.output).toEqual({ type: BlockType.COOKED_BEEF, count: 6 });
  });

  it('refuses to produce when output slot holds a different item type', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 9, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
      output: { type: BlockType.IRON_INGOT, count: 1 },
    });
    m.trackFurnace(9, 64, 0);

    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 9, 64, 0));
    // Output untouched, input untouched, cookTime reset to 0.
    expect(f.output).toEqual({ type: BlockType.IRON_INGOT, count: 1 });
    expect(f.input).toEqual({ type: BlockType.RAW_BEEF, count: 1 });
    expect(f.cookTime).toBe(0);
  });

  it('refuses to overflow stack size of 64', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 10, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
      output: { type: BlockType.COOKED_BEEF, count: 64 },
    });
    m.trackFurnace(10, 64, 0);

    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 10, 64, 0));
    expect(f.output).toEqual({ type: BlockType.COOKED_BEEF, count: 64 });
    expect(f.input).toEqual({ type: BlockType.RAW_BEEF, count: 1 });
  });
});

describe('registry hygiene', () => {
  it('silently drops non-furnace tiles from the active set', async () => {
    const m = await loadModules();
    // Track a coordinate where the tile is a chest, not a furnace.
    m.setTile(11, 64, 0, m.createChest());
    m.trackFurnace(11, 64, 0);

    expect(() => m.tickAllFurnaces(1)).not.toThrow();
    // Chest is unaffected.
    expect(m.getTile(11, 64, 0)?.kind).toBe('chest');
  });

  it('untrackFurnace prevents subsequent ticking', async () => {
    const m = await loadModules();
    placeFurnace(m.setTile, m.createFurnace, 12, 64, 0, {
      input: { type: BlockType.RAW_BEEF, count: 1 },
      fuel: { type: BlockType.COAL, count: 1 },
    });
    m.trackFurnace(12, 64, 0);
    m.untrackFurnace(12, 64, 0);

    m.tickAllFurnaces(10);

    const f = expectFurnace(getTileSafe(m.getTile, 12, 64, 0));
    expect(f.output).toBeNull();
    expect(f.input).toEqual({ type: BlockType.RAW_BEEF, count: 1 });
    expect(f.cookTime).toBe(0);
  });
});
