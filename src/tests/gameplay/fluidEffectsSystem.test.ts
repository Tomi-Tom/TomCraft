/**
 * Phase 7.A — coverage for src/gameplay/systems/fluidEffectsSystem.ts.
 *
 * Pin the gameplay invariants:
 *   - water (FluidDef damagePerSecond=0) deals NO damage no matter how
 *     long the entity is submerged
 *   - water applies the FluidDef movementModifier (0.4) to dx/dz, and
 *     clamps dy to the -3 terminal velocity floor
 *   - lava (damagePerSecond=4) ticks damage at 0.5 s intervals: each tick
 *     subtracts damagePerSecond * 0.5 = 2 hp; HP is clamped to >= 0
 *   - drowning starts only AFTER MAX_AIR (10 s) under water; then 1 hp
 *     per real second beyond that, draining the air timer first
 *   - leaving the water resets the air timer back to MAX_AIR (no
 *     leftover drown debt)
 *   - creative players are exempt: no movement modifier, no damage, and
 *     inFluidMap reports null even when standing in lava
 *   - inFluidMap reflects the current fluid id for the entity ('water',
 *     'lava', or null when out)
 *   - WaterSplash is emitted on the rising edge of entering water, NOT
 *     on subsequent ticks while still submerged
 *
 * Module-level Maps (dmgTimers / airTimers / drownTimers / wasInWater /
 * inFluidMap) and the per-store ECS state make module reset essential —
 * each test uses vi.resetModules + dynamic re-import to start clean.
 *
 * Builds a real ChunkManager + Chunk like cropSystem.test / fluid-
 * Interactions.test; no three.js import.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';

let cm: ChunkManager;
let bus: EventBus;

beforeEach(async () => {
  vi.resetModules();
  bus = new EventBus();
  cm = new ChunkManager(bus);
  // All test entities live at (8, ?, 8) — chunk (0, 0), interior cell.
  cm.set(0, 0, new Chunk(0, 0));
  // Reset ECS component stores that survive across modules (they are
  // imported as singletons — vi.resetModules does NOT reset them because
  // we re-import them fresh in load(), but the previous test's module
  // graph holds references to the SAME instances. We therefore wipe them
  // explicitly via a fresh dynamic import.)
  const { transforms } = await import('../../gameplay/components/transform');
  const { velocities } = await import('../../gameplay/components/velocity');
  const { playerTags } = await import('../../gameplay/components/playerTag');
  const { healths } = await import('../../gameplay/components/health');
  transforms.clear();
  velocities.clear();
  playerTags.clear();
  healths.clear();
});

function setBlockAt(x: number, y: number, z: number, b: BlockType): void {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing');
  chunk.setBlock(x, y, z, b);
}

async function load() {
  // Re-import all modules together so the fluidEffectsSystem and the
  // component stores it captures by closure are the SAME instances we
  // populate from the test.
  const sys = await import('../../gameplay/systems/fluidEffectsSystem');
  const { transforms } = await import('../../gameplay/components/transform');
  const { velocities } = await import('../../gameplay/components/velocity');
  const { playerTags } = await import('../../gameplay/components/playerTag');
  const { healths } = await import('../../gameplay/components/health');
  return { ...sys, transforms, velocities, playerTags, healths };
}

interface SpawnOpts {
  x?: number;
  y?: number;
  z?: number;
  hp?: number;
  creative?: boolean;
}

async function spawnPlayer(entity: number, opts: SpawnOpts = {}) {
  const mods = await load();
  const x = opts.x ?? 8;
  const y = opts.y ?? 5;
  const z = opts.z ?? 8;
  mods.transforms.set(entity, { x, y, z, rx: 0, ry: 0, rz: 0 });
  mods.velocities.set(entity, { dx: 0, dy: 0, dz: 0 });
  mods.playerTags.set(entity, { creative: opts.creative ?? false });
  mods.healths.set(entity, { current: opts.hp ?? 20, max: 20 });
  return mods;
}

describe('water: no damage, slow movement', () => {
  it('water (damagePerSecond=0) never reduces HP even after long submersion', async () => {
    const mods = await spawnPlayer(1, { hp: 20 });
    setBlockAt(8, 5, 8, BlockType.WATER);

    const sys = mods.createFluidEffectsSystem(cm, bus);
    // Run 5 short ticks below MAX_AIR (10 s) to isolate "fluid damage"
    // from the drowning code path.
    for (let i = 0; i < 5; i++) sys.update(0.5);

    const hp = mods.healths.get(1);
    expect(hp?.current).toBe(20);
  });

  it('water applies movementModifier (0.4) to horizontal velocity', async () => {
    const mods = await spawnPlayer(1);
    setBlockAt(8, 5, 8, BlockType.WATER);
    const vel = mods.velocities.get(1);
    if (!vel) throw new Error('velocity missing');
    vel.dx = 5;
    vel.dz = -5;
    vel.dy = 0;

    const sys = mods.createFluidEffectsSystem(cm, bus);
    sys.update(0.016);

    expect(vel.dx).toBeCloseTo(5 * 0.4, 5);
    expect(vel.dz).toBeCloseTo(-5 * 0.4, 5);
  });

  it('water clamps downward dy to the -3 terminal velocity floor', async () => {
    const mods = await spawnPlayer(1);
    setBlockAt(8, 5, 8, BlockType.WATER);
    const vel = mods.velocities.get(1);
    if (!vel) throw new Error('velocity missing');
    vel.dy = -10;

    const sys = mods.createFluidEffectsSystem(cm, bus);
    sys.update(0.016);

    expect(vel.dy).toBe(-3);
  });
});

describe('lava: damage per second', () => {
  it('lava ticks 2 hp every 0.5 s (damagePerSecond=4)', async () => {
    const mods = await spawnPlayer(1, { hp: 20 });
    setBlockAt(8, 5, 8, BlockType.LAVA);

    const sys = mods.createFluidEffectsSystem(cm, bus);
    sys.update(0.5);
    expect(mods.healths.get(1)?.current).toBe(18);

    sys.update(0.5);
    expect(mods.healths.get(1)?.current).toBe(16);
  });

  it('lava damage clamps HP at 0 (never negative)', async () => {
    const mods = await spawnPlayer(1, { hp: 1 });
    setBlockAt(8, 5, 8, BlockType.LAVA);

    const sys = mods.createFluidEffectsSystem(cm, bus);
    // 10 half-second ticks would deal 20 dmg; HP must clamp at 0.
    for (let i = 0; i < 10; i++) sys.update(0.5);

    expect(mods.healths.get(1)?.current).toBe(0);
  });
});

describe('drowning: air supply runs out after MAX_AIR seconds', () => {
  it('no drown damage while air > 0 (under MAX_AIR=10 s submerged)', async () => {
    const mods = await spawnPlayer(1, { hp: 20 });
    setBlockAt(8, 5, 8, BlockType.WATER);

    const sys = mods.createFluidEffectsSystem(cm, bus);
    // 9 seconds of submersion: air drops to ~1, no damage yet.
    for (let i = 0; i < 18; i++) sys.update(0.5);

    expect(mods.healths.get(1)?.current).toBe(20);
    expect(mods.getAirSupply(1)).toBeGreaterThan(0);
  });

  it('drown damage begins once air hits 0 and ticks 1 hp per call past the 1 s threshold', async () => {
    // Drain air without crossing the drown threshold (the system only
    // subtracts ONE second of drown debt per update call, so we feed
    // small dt's to drain air, then count damaging ticks one-by-one).
    const mods = await spawnPlayer(1, { hp: 20 });
    setBlockAt(8, 5, 8, BlockType.WATER);

    const sys = mods.createFluidEffectsSystem(cm, bus);
    // 20 ticks of 0.5 s = 10 s submersion → air drained to 0, no drown
    // damage yet (each tick the per-call drown-debt accumulator only
    // hits +0.5, under the 1 s threshold).
    for (let i = 0; i < 20; i++) sys.update(0.5);
    expect(mods.getAirSupply(1)).toBe(0);
    expect(mods.healths.get(1)?.current).toBe(20);

    // Now each 1 s tick spends one drown second and deals 1 hp.
    sys.update(1);
    sys.update(1);
    sys.update(1);
    expect(mods.healths.get(1)?.current).toBe(17);
  });

  it('leaving water restores air to MAX_AIR (no leftover drown debt)', async () => {
    const mods = await spawnPlayer(1, { hp: 20 });
    setBlockAt(8, 5, 8, BlockType.WATER);

    const sys = mods.createFluidEffectsSystem(cm, bus);
    sys.update(5); // air drops to 5

    // Leave the water.
    setBlockAt(8, 5, 8, BlockType.AIR);
    sys.update(0.016);

    expect(mods.getAirSupply(1)).toBe(10);
  });
});

describe('inFluidMap & creative exemption', () => {
  it('inFluidMap reflects the current fluid id', async () => {
    const mods = await spawnPlayer(1);
    setBlockAt(8, 5, 8, BlockType.LAVA);

    const sys = mods.createFluidEffectsSystem(cm, bus);
    sys.update(0.016);
    expect(mods.inFluidMap.get(1)).toBe('lava');

    setBlockAt(8, 5, 8, BlockType.WATER);
    sys.update(0.016);
    expect(mods.inFluidMap.get(1)).toBe('water');

    setBlockAt(8, 5, 8, BlockType.AIR);
    sys.update(0.016);
    expect(mods.inFluidMap.get(1)).toBe(null);
  });

  it('creative players take no damage and bypass movementModifier', async () => {
    const mods = await spawnPlayer(1, { hp: 20, creative: true });
    setBlockAt(8, 5, 8, BlockType.LAVA);
    const vel = mods.velocities.get(1);
    if (!vel) throw new Error('velocity missing');
    vel.dx = 5;
    vel.dz = 5;

    const sys = mods.createFluidEffectsSystem(cm, bus);
    for (let i = 0; i < 4; i++) sys.update(0.5);

    expect(mods.healths.get(1)?.current).toBe(20);
    // Creative bails before applyFluidMovement, so dx/dz are untouched.
    expect(vel.dx).toBe(5);
    expect(vel.dz).toBe(5);
    expect(mods.inFluidMap.get(1)).toBe(null);
  });
});

describe('WaterSplash event', () => {
  it('emits WaterSplash on the rising edge into water, not on subsequent ticks', async () => {
    const mods = await spawnPlayer(1);
    setBlockAt(8, 5, 8, BlockType.AIR);

    const splashes: Array<{ x: number; y: number; z: number }> = [];
    bus.on<{ x: number; y: number; z: number }>('WaterSplash', (e) => {
      splashes.push(e);
    });

    const sys = mods.createFluidEffectsSystem(cm, bus);
    sys.update(0.016);
    expect(splashes).toHaveLength(0);

    // Now enter water.
    setBlockAt(8, 5, 8, BlockType.WATER);
    sys.update(0.016);
    expect(splashes).toHaveLength(1);

    // Stay submerged: no further splashes.
    sys.update(0.016);
    sys.update(0.016);
    expect(splashes).toHaveLength(1);
  });
});
