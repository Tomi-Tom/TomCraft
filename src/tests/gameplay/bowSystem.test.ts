/**
 * Phase 7.A — coverage for src/gameplay/systems/bowSystem.ts.
 *
 * The bow system maintains a module-level "charging" + "chargeTime" state.
 * On release it spawns an arrow projectile via `shootArrow`, with damage
 * scaled by charge, and consumes one ARROW from the player's inventory
 * (unless the player is in creative mode).
 *
 * Tests pin:
 *   - charge accumulates with `updateBow(dt)` up to MAX_CHARGE (1.5s)
 *   - `getBowCharge()` returns 0 when not charging, ratio in [0, 1] when charging
 *   - `releaseBow()` requires power >= 0.1 (early release is cancelled)
 *   - damage is proportional to charge (Math.round(power * 6), clamped 1..9)
 *   - releasing consumes exactly one ARROW from the player's inventory
 *   - creative players are not charged any arrow but still spawn a projectile
 *   - releasing without an arrow refuses to spawn (no projectile entity)
 *   - releasing without a player is a no-op
 *   - canUseBow() requires the BOW in the right hotbar slot AND an arrow
 *   - createBowSystem() exposes the expected name and ticks updateBow()
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  startBowCharge,
  releaseBow,
  cancelBow,
  updateBow,
  isBowCharging,
  getBowCharge,
  canUseBow,
  createBowSystem,
} from '../../gameplay/systems/bowSystem';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { playerTags } from '../../gameplay/components/playerTag';
import {
  inventories,
  type Inventory,
  type InventorySlot,
} from '../../gameplay/components/inventory';
import { projectiles } from '../../gameplay/components/projectile';
import { colliders } from '../../gameplay/components/collider';
import { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';

const HOTBAR_OFFSET = 27;
const INV_SIZE = 36;

function emptyInventory(): Inventory {
  const slots: Array<InventorySlot | null> = new Array(INV_SIZE).fill(null);
  return { slots, size: INV_SIZE };
}

function withBowAndArrows(arrows: number, hotbarSlot = 0): Inventory {
  const inv = emptyInventory();
  inv.slots[HOTBAR_OFFSET + hotbarSlot] = { type: BlockType.BOW, count: 1 };
  if (arrows > 0) {
    // Place arrows in a non-hotbar slot to keep the bow in hotbar.
    inv.slots[0] = { type: BlockType.ARROW, count: arrows };
  }
  return inv;
}

function spawnPlayer(world: EcsWorld, opts?: { creative?: boolean; inv?: Inventory }) {
  const e = world.spawn();
  transforms.set(e, { x: 0, y: 64, z: 0, rx: 0, ry: 0, rz: 0 });
  playerTags.set(e, { creative: opts?.creative ?? false });
  if (opts?.inv) inventories.set(e, opts.inv);
  return e;
}

function clearAll(): void {
  transforms.clear();
  velocities.clear();
  playerTags.clear();
  inventories.clear();
  projectiles.clear();
  colliders.clear();
}

describe('bowSystem', () => {
  let world: EcsWorld;

  beforeEach(() => {
    clearAll();
    cancelBow();
    world = new EcsWorld();
  });

  describe('charge state machine', () => {
    it('startBowCharge() flips isBowCharging() to true and resets charge to 0', () => {
      expect(isBowCharging()).toBe(false);
      expect(getBowCharge()).toBe(0);

      startBowCharge();

      expect(isBowCharging()).toBe(true);
      expect(getBowCharge()).toBe(0);
    });

    it('updateBow(dt) accumulates charge while charging, clamped to 1', () => {
      startBowCharge();
      updateBow(0.5);
      // 0.5s out of 1.5s MAX_CHARGE = 1/3
      expect(getBowCharge()).toBeCloseTo(1 / 3, 5);

      // Push way past MAX_CHARGE — must clamp to 1.
      updateBow(10);
      expect(getBowCharge()).toBe(1);
    });

    it('updateBow() is a no-op when not charging', () => {
      updateBow(1);
      expect(getBowCharge()).toBe(0);
      expect(isBowCharging()).toBe(false);
    });

    it('cancelBow() resets charge state without firing', () => {
      const player = spawnPlayer(world, { inv: withBowAndArrows(5) });
      startBowCharge();
      updateBow(1.5);
      cancelBow();

      expect(isBowCharging()).toBe(false);
      expect(getBowCharge()).toBe(0);

      // No projectile spawned, arrow count untouched.
      expect(projectiles.size).toBe(0);
      const arrowSlot = inventories.get(player)?.slots[0];
      expect(arrowSlot?.count).toBe(5);
    });
  });

  describe('releaseBow() — projectile spawn & damage', () => {
    it('refuses to fire on a too-short charge (power < 0.1)', () => {
      spawnPlayer(world, { inv: withBowAndArrows(3) });
      startBowCharge();
      // 0.1s / 1.5s = 0.066... < 0.1
      updateBow(0.1);
      releaseBow(world);

      expect(projectiles.size).toBe(0);
      expect(isBowCharging()).toBe(false);
    });

    it('spawns one projectile and consumes exactly one arrow at full draw', () => {
      const player = spawnPlayer(world, { inv: withBowAndArrows(3) });
      startBowCharge();
      updateBow(1.5);
      releaseBow(world);

      const projs = Array.from(projectiles.entries());
      expect(projs.length).toBe(1);

      const [, proj] = projs[0];
      // Full charge: round(1 * 6) = 6 damage, shooter is the player.
      expect(proj.damage).toBe(6);
      expect(proj.shooter).toBe(player);
      expect(proj.lifetime).toBe(0);

      // Arrow consumed: 3 -> 2.
      const arrowSlot = inventories.get(player)?.slots[0];
      expect(arrowSlot?.type).toBe(BlockType.ARROW);
      expect(arrowSlot?.count).toBe(2);

      // Charge state reset.
      expect(isBowCharging()).toBe(false);
      expect(getBowCharge()).toBe(0);
    });

    it('damage scales with charge time (mid-draw < full-draw)', () => {
      // First shot: half charge (0.75s of 1.5s -> power = 0.5 -> round(3) = 3)
      spawnPlayer(world, { inv: withBowAndArrows(2) });
      startBowCharge();
      updateBow(0.75);
      releaseBow(world);

      const midProjs = Array.from(projectiles.entries());
      expect(midProjs.length).toBe(1);
      const midDamage = midProjs[0][1].damage;
      expect(midDamage).toBe(3);

      // Reset world for a second shot at full charge.
      clearAll();
      const world2 = new EcsWorld();
      spawnPlayer(world2, { inv: withBowAndArrows(2) });
      startBowCharge();
      updateBow(1.5);
      releaseBow(world2);

      const fullProjs = Array.from(projectiles.entries());
      expect(fullProjs.length).toBe(1);
      const fullDamage = fullProjs[0][1].damage;
      expect(fullDamage).toBe(6);
      expect(fullDamage).toBeGreaterThan(midDamage);
    });

    it('removes empty arrow stacks (slot -> null) when last arrow is fired', () => {
      const player = spawnPlayer(world, { inv: withBowAndArrows(1) });
      startBowCharge();
      updateBow(1.5);
      releaseBow(world);

      expect(projectiles.size).toBe(1);
      expect(inventories.get(player)?.slots[0]).toBeNull();
    });

    it('refuses to fire when player has no arrow (and consumes nothing)', () => {
      const player = spawnPlayer(world, { inv: withBowAndArrows(0) });
      startBowCharge();
      updateBow(1.5);
      releaseBow(world);

      expect(projectiles.size).toBe(0);
      // Bow slot still intact, no arrow appears from nowhere.
      const bowSlot = inventories.get(player)?.slots[HOTBAR_OFFSET];
      expect(bowSlot?.type).toBe(BlockType.BOW);
      expect(inventories.get(player)?.slots[0]).toBeNull();
      // State reset by cancelBow() inside releaseBow().
      expect(isBowCharging()).toBe(false);
    });

    it('creative player fires without consuming an arrow', () => {
      const player = spawnPlayer(world, { creative: true, inv: withBowAndArrows(0) });
      startBowCharge();
      updateBow(1.5);
      releaseBow(world);

      expect(projectiles.size).toBe(1);
      // Inventory still has zero arrows — no underflow, no synthesis.
      expect(inventories.get(player)?.slots[0]).toBeNull();
    });

    it('is a no-op when no player exists in the world', () => {
      // No player spawned at all.
      startBowCharge();
      updateBow(1.5);
      expect(() => releaseBow(world)).not.toThrow();

      expect(projectiles.size).toBe(0);
      expect(isBowCharging()).toBe(false);
    });

    it('is a no-op when called without an active charge', () => {
      spawnPlayer(world, { inv: withBowAndArrows(3) });
      // Never called startBowCharge().
      releaseBow(world);

      expect(projectiles.size).toBe(0);
    });
  });

  describe('canUseBow()', () => {
    it('returns false when the slot does not hold a bow', () => {
      const player = spawnPlayer(world, { inv: withBowAndArrows(3, /*hotbarSlot*/ 0) });
      // hotbar slot 1 is empty — different from where the bow lives.
      expect(canUseBow(player, 1)).toBe(false);
    });

    it('returns false when the player has the bow but no arrow', () => {
      const player = spawnPlayer(world, { inv: withBowAndArrows(0, 0) });
      expect(canUseBow(player, 0)).toBe(false);
    });

    it('returns true when the bow is in the requested hotbar slot and an arrow is present', () => {
      const player = spawnPlayer(world, { inv: withBowAndArrows(1, 0) });
      expect(canUseBow(player, 0)).toBe(true);
    });

    it('returns true for creative players holding a bow even with zero arrows', () => {
      const player = spawnPlayer(world, { creative: true, inv: withBowAndArrows(0, 0) });
      expect(canUseBow(player, 0)).toBe(true);
    });

    it('returns false when the entity has no inventory at all', () => {
      const e = world.spawn();
      expect(canUseBow(e, 0)).toBe(false);
    });
  });

  describe('createBowSystem()', () => {
    it('exposes the expected name and ticks updateBow() through update()', () => {
      const system = createBowSystem(world);
      expect(system.name).toBe('bow');

      startBowCharge();
      system.update(0.75);
      expect(getBowCharge()).toBeCloseTo(0.5, 5);

      system.update(10);
      expect(getBowCharge()).toBe(1);
    });
  });
});
