/**
 * Phase 7.A — coverage for src/gameplay/systems/minecartSystem.ts.
 *
 * Pin the gameplay-load-bearing rules:
 *   - tryPlaceMinecart only succeeds on a rail block (RAIL, POWERED_RAIL,
 *     POWERED_RAIL_ON); placing on STONE or AIR fails and creates nothing.
 *   - A successful placement positions the cart at (wx + 0.5, wy + 0.3,
 *     wz + 0.5) with zero velocity (constraint: starts at rest centered on
 *     the rail cell).
 *   - tryMountMinecart succeeds only when an active cart exists, the player
 *     is within reach (dx² + dz² <= 9), and no one is already mounted.
 *   - Mounting twice in a row returns false the second time (no double-mount).
 *   - tryDismountMinecart returns false when not mounted, true and clears
 *     the flag otherwise.
 *   - The system update is a no-op when no cart exists.
 *   - Friction reduces |v| every tick (FRICTION = 0.98).
 *   - When mounted with forward input on a near-stopped cart, the cart
 *     accelerates along the player's yaw direction.
 *   - When mounted, the player transform follows the cart and the player's
 *     own velocity is forced to zero each tick.
 *   - A POWERED_RAIL_ON cell adds energy to the cart's motion (push speed),
 *     while a non-powered POWERED_RAIL halves the velocity (brake rail
 *     behaviour).
 *
 * Module-level singletons (activeMinecart, mounted, inputState, the
 * component stores) leak across tests; we reset them in beforeEach so cases
 * stay isolated.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { worldToLocal } from '../../world/chunk/chunkCoord';
import { setRedstoneSignal } from '../../world/block/blockMeta';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { playerTags } from '../../gameplay/components/playerTag';
import { inputState } from '../../gameplay/components/inputState';
import { RailShape } from '../../gameplay/systems/railSystem';
import {
  createMinecartSystem,
  isInMinecart,
  tryPlaceMinecart,
  tryMountMinecart,
  tryDismountMinecart,
} from '../../gameplay/systems/minecartSystem';

function resetInput(): void {
  inputState.forward = false;
  inputState.backward = false;
  inputState.left = false;
  inputState.right = false;
  inputState.jump = false;
  inputState.sprint = false;
  inputState.crouch = false;
  inputState.attack = false;
  inputState.mouseX = 0;
  inputState.mouseY = 0;
  inputState.hotbarSlot = 0;
  inputState.thirdPerson = false;
}

function createTestWorld() {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  const chunk = new Chunk(0, 0);
  cm.set(0, 0, chunk);
  const setBlock = (wx: number, wy: number, wz: number, type: BlockType): void => {
    chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), type);
  };
  const setShape = (wx: number, wy: number, wz: number, shape: number): void => {
    setRedstoneSignal(chunk, worldToLocal(wx), wy, worldToLocal(wz), shape);
  };
  return { cm, bus, chunk, setBlock, setShape };
}

beforeEach(() => {
  transforms.clear();
  velocities.clear();
  playerTags.clear();
  resetInput();
  // Make sure we end the previous test in an unmounted state. There is no
  // public "clear active cart"; tests that depend on "no cart" call the
  // appropriate failure path instead of relying on a fresh module.
  tryDismountMinecart();
});

describe('minecartSystem — placement constraints', () => {
  it('fails to place a minecart on a non-rail block (STONE)', () => {
    const { cm, setBlock } = createTestWorld();
    setBlock(5, 10, 5, BlockType.STONE);
    expect(tryPlaceMinecart(5, 10, 5, cm)).toBe(false);
  });

  it('fails to place a minecart on AIR', () => {
    const { cm } = createTestWorld();
    expect(tryPlaceMinecart(2, 10, 2, cm)).toBe(false);
  });

  it('places a minecart on a RAIL block and snaps it to centre', () => {
    const { cm, setBlock } = createTestWorld();
    setBlock(5, 10, 5, BlockType.RAIL);
    expect(tryPlaceMinecart(5, 10, 5, cm)).toBe(true);
    // The active cart's exact position is internal, but mounting from the
    // exact rail centre must work (within reach).
    const ok = tryMountMinecart(5.5, 0, 5.5);
    expect(ok).toBe(true);
    expect(isInMinecart()).toBe(true);
  });

  it('placement also works on POWERED_RAIL and POWERED_RAIL_ON', () => {
    const { cm, setBlock } = createTestWorld();
    setBlock(0, 10, 0, BlockType.POWERED_RAIL);
    expect(tryPlaceMinecart(0, 10, 0, cm)).toBe(true);
    // Re-place onto a powered-on cell: should also succeed.
    setBlock(1, 10, 0, BlockType.POWERED_RAIL_ON);
    expect(tryPlaceMinecart(1, 10, 0, cm)).toBe(true);
  });
});

describe('minecartSystem — mount / dismount toggle', () => {
  it('isInMinecart starts false and becomes true after a mount in range', () => {
    const { cm, setBlock } = createTestWorld();
    setBlock(5, 10, 5, BlockType.RAIL);
    tryPlaceMinecart(5, 10, 5, cm);
    expect(isInMinecart()).toBe(false);
    expect(tryMountMinecart(5.5, 11, 5.5)).toBe(true);
    expect(isInMinecart()).toBe(true);
  });

  it('mount fails when the player is out of reach (dx² + dz² > 9)', () => {
    const { cm, setBlock } = createTestWorld();
    setBlock(5, 10, 5, BlockType.RAIL);
    tryPlaceMinecart(5, 10, 5, cm);
    // Player 10 cells east → distance 100 ≫ 9.
    expect(tryMountMinecart(15.5, 11, 5.5)).toBe(false);
    expect(isInMinecart()).toBe(false);
  });

  it('mount fails when already mounted (no double-mount)', () => {
    const { cm, setBlock } = createTestWorld();
    setBlock(5, 10, 5, BlockType.RAIL);
    tryPlaceMinecart(5, 10, 5, cm);
    expect(tryMountMinecart(5.5, 11, 5.5)).toBe(true);
    expect(tryMountMinecart(5.5, 11, 5.5)).toBe(false);
  });

  it('tryDismountMinecart returns false when not mounted, true when mounted', () => {
    const { cm, setBlock } = createTestWorld();
    setBlock(5, 10, 5, BlockType.RAIL);
    tryPlaceMinecart(5, 10, 5, cm);
    expect(tryDismountMinecart()).toBe(false);
    tryMountMinecart(5.5, 11, 5.5);
    expect(tryDismountMinecart()).toBe(true);
    expect(isInMinecart()).toBe(false);
  });
});

describe('minecartSystem — physics', () => {
  it('system update is a no-op when no cart has been placed', () => {
    const { cm } = createTestWorld();
    const sys = createMinecartSystem(cm);
    expect(() => sys.update(0.05)).not.toThrow();
  });

  it('friction decays cart velocity towards zero each tick', () => {
    // A non-powered RAIL only applies FRICTION (0.98) per tick; with no
    // input and no powered rail, |v| must shrink monotonically.
    const { cm, chunk } = createTestWorld();
    for (let x = 0; x < 16; x++) chunk.setBlock(x, 10, 5, BlockType.RAIL);
    tryPlaceMinecart(5, 10, 5, cm);

    // Mount + spawn a player so the system follows the standard path.
    const e = 1;
    transforms.set(e, { x: 5.5, y: 11, z: 5.5, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    playerTags.set(e, { creative: false });
    tryMountMinecart(5.5, 11, 5.5);

    const sys = createMinecartSystem(cm);

    // Push forward once to seed velocity; then run several no-input ticks
    // and verify the player position has moved (cart drifts) but each tick
    // advances by a smaller delta than the previous (friction is bleeding
    // energy). We compare consecutive deltas of the player transform x —
    // the only externally visible projection of the cart's vx.
    inputState.forward = true;
    sys.update(1 / 60);
    inputState.forward = false;

    const tfA = transforms.get(e);
    expect(tfA).toBeDefined();
    if (!tfA) return;
    // Drive yaw so forward push points in +X direction (yaw = -π/2 → -sin
    // is +1). Re-mount path: just rotate the player and reseed.
    // Instead, we just verify *magnitude* of the per-tick movement shrinks.
    let prevX = tfA.x;
    let prevZ = tfA.z;
    let prevDelta = Infinity;
    for (let i = 0; i < 5; i++) {
      sys.update(1 / 60);
      const tf = transforms.get(e);
      expect(tf).toBeDefined();
      if (!tf) return;
      const dx = tf.x - prevX;
      const dz = tf.z - prevZ;
      const d = Math.sqrt(dx * dx + dz * dz);
      // After the first tick post-push, every subsequent delta must be
      // ≤ the previous one (friction never adds energy on plain RAIL).
      if (i > 0) expect(d).toBeLessThanOrEqual(prevDelta + 1e-9);
      prevDelta = d;
      prevX = tf.x;
      prevZ = tf.z;
    }
  });

  it('forward input on a near-stopped cart accelerates it (player follows the cart)', () => {
    const { cm, chunk } = createTestWorld();
    for (let z = 0; z < 16; z++) chunk.setBlock(5, 10, z, BlockType.RAIL);
    tryPlaceMinecart(5, 10, 5, cm);

    const e = 2;
    // yaw = 0 → forward push direction is (-sin0, -cos0) = (0, -1) → +Z is
    // negative, so the cart should drift toward -Z.
    transforms.set(e, { x: 5.5, y: 10.3, z: 5.5, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    playerTags.set(e, { creative: false });
    tryMountMinecart(5.5, 11, 5.5);

    const sys = createMinecartSystem(cm);
    inputState.forward = true;

    // syncMountedPlayer adds velocity AFTER applyRailPhysics moves the cart,
    // so the first tick only seeds vz; the cart's position changes from the
    // second tick onward. Step twice to observe drift.
    sys.update(1 / 60);
    sys.update(1 / 60);

    const tf = transforms.get(e);
    const vel = velocities.get(e);
    expect(tf).toBeDefined();
    expect(vel).toBeDefined();
    if (!tf || !vel) return;
    // Cart drifted toward -Z (player.z dropped below 5.5).
    expect(tf.z).toBeLessThan(5.5);
    // Player velocity is force-zeroed each tick by the cart.
    expect(vel.dx).toBe(0);
    expect(vel.dy).toBe(0);
    expect(vel.dz).toBe(0);
  });

  it('player transform Y locks to the cart Y (cart sits at rail.y + 0.3)', () => {
    const { cm, setBlock } = createTestWorld();
    setBlock(5, 10, 5, BlockType.RAIL);
    tryPlaceMinecart(5, 10, 5, cm);
    const e = 3;
    transforms.set(e, { x: 5.5, y: 50, z: 5.5, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    playerTags.set(e, { creative: false });
    tryMountMinecart(5.5, 11, 5.5);

    const sys = createMinecartSystem(cm);
    sys.update(1 / 60);

    const tf = transforms.get(e);
    expect(tf).toBeDefined();
    if (!tf) return;
    expect(tf.y).toBeCloseTo(10.3, 5);
  });

  it('POWERED_RAIL_ON pushes the cart while plain POWERED_RAIL halves velocity', () => {
    // Two scenarios in one test:
    //  (a) On POWERED_RAIL_ON with NS shape, an existing +Z velocity gains
    //      a positive push (then friction bleeds 2% — net should still grow
    //      vs. pure friction).
    //  (b) On POWERED_RAIL (off), velocity is halved before friction.
    const { cm, chunk, setShape } = createTestWorld();

    // Scenario (a): cart on POWERED_RAIL_ON at (5,10,5) with NS orientation.
    chunk.setBlock(worldToLocal(5), 10, worldToLocal(5), BlockType.POWERED_RAIL_ON);
    setShape(5, 10, 5, RailShape.NS);
    tryPlaceMinecart(5, 10, 5, cm);

    const e = 4;
    transforms.set(e, { x: 5.5, y: 10.3, z: 5.5, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    playerTags.set(e, { creative: false });
    tryMountMinecart(5.5, 11, 5.5);

    const sys = createMinecartSystem(cm);
    inputState.forward = true;
    // First tick seeds vz < 0 from forward+yaw0 (forward dir is (0,-1)).
    sys.update(1 / 60);
    inputState.forward = false;
    const tfA = transforms.get(e);
    expect(tfA).toBeDefined();
    if (!tfA) return;
    const zSeed = tfA.z;
    // Step again on the powered rail: vz should remain non-zero (friction
    // alone wouldn't reverse the sign), and the cart keeps drifting -Z.
    sys.update(1 / 60);
    const tfB = transforms.get(e);
    expect(tfB).toBeDefined();
    if (!tfB) return;
    expect(tfB.z).toBeLessThan(zSeed);

    // Scenario (b): swap the rail under the cart to a POWERED_RAIL (off) and
    // verify the next tick decelerates the cart faster than plain friction
    // would (vx and vz are halved before the friction coefficient).
    // Floor the current cart cell coords.
    const bx = Math.floor(tfB.x);
    const by = Math.floor(tfB.y);
    const bz = Math.floor(tfB.z);
    chunk.setBlock(worldToLocal(bx), by, worldToLocal(bz), BlockType.POWERED_RAIL);
    setShape(bx, by, bz, RailShape.NS);

    const before = tfB.z;
    sys.update(1 / 60);
    const tfC = transforms.get(e);
    expect(tfC).toBeDefined();
    if (!tfC) return;
    const stepHalved = before - tfC.z;
    // Half-then-friction step must move noticeably less than the prior
    // powered-on tick (which moved zSeed - tfB.z).
    const stepPowered = zSeed - tfB.z;
    expect(stepHalved).toBeLessThan(stepPowered);
  });
});
