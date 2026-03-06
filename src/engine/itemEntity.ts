import * as THREE from 'three';
import { BlockType, BLOCK_SOLID } from './chunk';
import type { World } from './world';

// ─── Constants ────────────────────────────────────────────────────────────────

const GRAVITY       = 18.0;
const PICKUP_DELAY  = 0.5;   // seconds before item can be picked up
const ATTRACT_DIST  = 2.5;   // blocks — start flying toward player
const PICKUP_DIST   = 0.7;   // blocks — actually collected
const ATTRACT_SPEED = 8.0;
const DESPAWN_TIME  = 300.0; // 5 minutes
const BOB_SPEED     = Math.PI;
const BOB_HEIGHT    = 0.08;
const ROTATE_SPEED  = 1.8;
const ITEM_SIZE     = 0.25;

// Shared geometry for all item entities (never disposed)
const GEO = new THREE.BoxGeometry(ITEM_SIZE, ITEM_SIZE, ITEM_SIZE);

// ─── ItemEntityManager ────────────────────────────────────────────────────────

interface Item {
  mesh:     THREE.Mesh;
  vel:      THREE.Vector3;
  type:     BlockType;
  age:      number;
  landed:   boolean;
  landY:    number;
  bobPhase: number;
}

export class ItemEntityManager {
  private items: Item[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  // ── Public API ──────────────────────────────────────────────────────────────

  spawn(wx: number, wy: number, wz: number, type: BlockType, color: string): void {
    const mat  = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
    const mesh = new THREE.Mesh(GEO, mat);
    mesh.position.set(wx + 0.5, wy + 0.5, wz + 0.5);
    mesh.rotation.x = Math.PI / 6;

    // Random horizontal kick
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.0 + Math.random() * 2.0;
    const vel   = new THREE.Vector3(
      Math.cos(angle) * speed,
      4.0 + Math.random() * 2.0,
      Math.sin(angle) * speed,
    );

    this.scene.add(mesh);
    this.items.push({
      mesh,
      vel,
      type,
      age:      0,
      landed:   false,
      landY:    0,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  /**
   * Advance physics, bobbing, rotation, and pickup detection.
   * `onPickup` returns true if the item was successfully added to inventory
   * (false = inventory full, item stays).
   */
  update(
    dt:        number,
    playerPos: THREE.Vector3,
    world:     World,
    onPickup:  (type: BlockType) => boolean,
  ): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.age += dt;

      if (item.age > DESPAWN_TIME) { this.removeItem(i); continue; }

      const pos = item.mesh.position;

      // ── Physics / bobbing ────────────────────────────────────────────────
      if (!item.landed) {
        item.vel.y -= GRAVITY * dt;

        const nx = pos.x + item.vel.x * dt;
        const ny = pos.y + item.vel.y * dt;
        const nz = pos.z + item.vel.z * dt;

        // Simple ground check: block below item centre
        const bx = Math.floor(nx);
        const by = Math.floor(ny - ITEM_SIZE / 2);
        const bz = Math.floor(nz);

        if (item.vel.y < 0 && BLOCK_SOLID[world.getBlock(bx, by, bz)]) {
          item.landed   = true;
          item.landY    = (by + 1) + ITEM_SIZE / 2;
          item.vel.set(0, 0, 0);
          pos.set(nx, item.landY, nz);
        } else {
          pos.set(nx, ny, nz);
        }
      } else {
        // Bob up and down
        item.bobPhase += BOB_SPEED * dt;
        pos.y = item.landY + Math.sin(item.bobPhase) * BOB_HEIGHT;
      }

      // Rotate on Y axis
      item.mesh.rotation.y += ROTATE_SPEED * dt;

      // ── Pickup detection ────────────────────────────────────────────────
      if (item.age < PICKUP_DELAY) continue;

      const dx = playerPos.x - pos.x;
      const dy = playerPos.y + 0.9 - pos.y; // aim toward player torso
      const dz = playerPos.z - pos.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq < PICKUP_DIST * PICKUP_DIST) {
        if (onPickup(item.type)) { this.removeItem(i); }
        continue;
      }

      if (distSq < ATTRACT_DIST * ATTRACT_DIST) {
        const dist  = Math.sqrt(distSq);
        const spd   = ATTRACT_SPEED * (1.0 - dist / ATTRACT_DIST) + 5.0;
        pos.x      += (dx / dist) * spd * dt;
        pos.y      += (dy / dist) * spd * dt;
        pos.z      += (dz / dist) * spd * dt;
        item.landed = false; // lift off ground while attracted
      }
    }
  }

  clear(): void {
    for (const item of this.items) {
      this.scene.remove(item.mesh);
      (item.mesh.material as THREE.Material).dispose();
    }
    this.items = [];
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private removeItem(i: number): void {
    const item = this.items[i];
    this.scene.remove(item.mesh);
    (item.mesh.material as THREE.Material).dispose();
    this.items.splice(i, 1);
  }
}
