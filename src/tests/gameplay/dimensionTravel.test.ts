/**
 * P0b — coverage for dimension travel (src/gameplay/systems/dimensionTravel.ts).
 *
 * Tests the pure coordinate remapping (1:8 Nether scaling) and the travel
 * orchestration using a lightweight in-memory ECS setup (real ChunkManager +
 * ChunkLoaderState + a stub scene). The render-mesh side of travel is not
 * covered here — see src/tests/render/renderReset.test.ts, which exercises
 * clearAllChunkMeshes directly.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { createChunkLoader, type ChunkLoaderState } from '../../world/chunkLoader';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { playerTags } from '../../gameplay/components/playerTag';
import { DimensionId } from '../../world/dimension/dimensionId';
import { remapXZ, travelToDimension } from '../../gameplay/systems/dimensionTravel';

describe('remapXZ', () => {
  it('Overworld→Nether divides by 8 (floor)', () => {
    expect(remapXZ(DimensionId.OVERWORLD, DimensionId.NETHER, 80, -16)).toEqual({
      x: 10,
      z: -2,
    });
  });

  it('Nether→Overworld multiplies by 8', () => {
    expect(remapXZ(DimensionId.NETHER, DimensionId.OVERWORLD, 10, -2)).toEqual({
      x: 80,
      z: -16,
    });
  });

  it('is identity for same dimension', () => {
    expect(remapXZ(DimensionId.OVERWORLD, DimensionId.OVERWORLD, 123, 456)).toEqual({
      x: 123,
      z: 456,
    });
  });

  it('round-trips Overworld→Nether→Overworld with the rounding loss of the floor', () => {
    // 80 → 10 → 80 (exact). 81 → 10 (floor) → 80 (loss of 1). Check the exact case.
    const nether = remapXZ(DimensionId.OVERWORLD, DimensionId.NETHER, 80, 80);
    const back = remapXZ(DimensionId.NETHER, DimensionId.OVERWORLD, nether.x, nether.z);
    expect(back).toEqual({ x: 80, z: 80 });
  });

  it('Overworld→End snaps to the central-island spawn (0,0), no scaling', () => {
    expect(remapXZ(DimensionId.OVERWORLD, DimensionId.END, 123, -456)).toEqual({
      x: 0,
      z: 0,
    });
  });

  it('End→Overworld returns to origin (0,0) for MVP', () => {
    expect(remapXZ(DimensionId.END, DimensionId.OVERWORLD, 42, 7)).toEqual({
      x: 0,
      z: 0,
    });
  });
});

function makeCtx(playerEntity: number): {
  ctx: Parameters<typeof travelToDimension>[0];
  loader: ChunkLoaderState;
  cm: ChunkManager;
} {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  const loader = createChunkLoader();
  loader.seed = 1;
  return {
    loader,
    cm,
    ctx: { chunkManager: cm, loader, playerEntity },
  };
}

describe('travelToDimension', () => {
  it('is a no-op (returns false) when already in the target dimension', () => {
    const e = 1001;
    transforms.set(e, { x: 10, y: 64, z: 20, rx: 0, ry: 0, rz: 0 });
    playerTags.set(e, { creative: true, dimension: DimensionId.OVERWORLD });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    const { ctx } = makeCtx(e);
    expect(travelToDimension(ctx, DimensionId.OVERWORLD)).toBe(false);
  });

  it('flips player dimension and remaps position Overworld→Nether', () => {
    const e = 1002;
    transforms.set(e, { x: 80, y: 64, z: 16, rx: 0, ry: 0, rz: 0 });
    playerTags.set(e, { creative: true, dimension: DimensionId.OVERWORLD });
    velocities.set(e, { dx: 5, dy: 5, dz: 5 });
    const { ctx, loader } = makeCtx(e);
    expect(travelToDimension(ctx, DimensionId.NETHER)).toBe(true);
    const tf = transforms.get(e);
    const pt = playerTags.get(e);
    expect(tf).toBeDefined();
    expect(pt).toBeDefined();
    expect(pt?.dimension).toBe(DimensionId.NETHER);
    expect(loader.currentDimension).toBe(DimensionId.NETHER);
    // 80/8 = 10, 16/8 = 2, +0.5 offset
    expect(tf?.x).toBe(10.5);
    expect(tf?.z).toBe(2.5);
    // Nether safe Y
    expect(tf?.y).toBe(32);
    // velocity zeroed
    const v = velocities.get(e);
    expect(v?.dx).toBe(0);
    expect(v?.dy).toBe(0);
    expect(v?.dz).toBe(0);
  });

  it('unloads the old dimension chunks from the ChunkManager', () => {
    const e = 1003;
    transforms.set(e, { x: 0, y: 64, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(e, { creative: true, dimension: DimensionId.OVERWORLD });
    const { ctx, cm } = makeCtx(e);
    cm.set(0, 0, new Chunk(0, 0));
    cm.set(1, 0, new Chunk(1, 0));
    expect(cm.size).toBe(2);
    travelToDimension(ctx, DimensionId.NETHER);
    expect(cm.size).toBe(0);
  });

  it('clears the loader pending set on travel', () => {
    const e = 1004;
    transforms.set(e, { x: 0, y: 64, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(e, { creative: true, dimension: DimensionId.OVERWORLD });
    const { ctx, loader } = makeCtx(e);
    loader.pending.add('0,0,0');
    loader.pending.add('0,1,0');
    travelToDimension(ctx, DimensionId.NETHER);
    expect(loader.pending.size).toBe(0);
  });

  it('clamps Y inside world bounds', () => {
    const e = 1005;
    // Use the End as a target whose targetY is OVERWORLD_SPAWN_Y (64) — fine.
    transforms.set(e, { x: 0, y: 64, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(e, { creative: true, dimension: DimensionId.OVERWORLD });
    const { ctx } = makeCtx(e);
    expect(travelToDimension(ctx, DimensionId.END)).toBe(true);
    const tf = transforms.get(e);
    expect(tf).toBeDefined();
    expect(tf?.y).toBeGreaterThanOrEqual(1);
    expect(tf?.y).toBeLessThan(64);
  });
});
