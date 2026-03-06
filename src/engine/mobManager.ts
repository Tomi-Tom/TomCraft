import * as THREE from 'three';
import type { World } from './world';
import { type Mob } from './mob';
import { Zombie } from './zombie';

// ─── Config ───────────────────────────────────────────────────────────────────

const MAX_MOBS         = 10;
const DESPAWN_RADIUS   = 64;    // blocks from player
const SPAWN_INTERVAL   = 25;    // seconds between natural spawns
const SPAWN_RADIUS_MIN = 10;    // minimum spawn distance from player
const SPAWN_RADIUS_MAX = 24;    // maximum spawn distance
const SPAWN_MIN_LIGHT_Y = 40;   // only spawn below this Y (caves + surface at night)

// ─── MobManager ───────────────────────────────────────────────────────────────

/**
 * Owns all active mob instances.
 *
 * Responsibilities:
 *  • Per-frame update (AI + physics for every mob)
 *  • Natural spawning near the player
 *  • Distance-based despawning
 *  • Forwarding mob attack damage to the player via `onPlayerDamage`
 *
 * Wire-up after construction:
 *   mobManager.onPlayerDamage = (amount) => { ... };
 */
export class MobManager {
  private readonly mobs: Mob[] = [];
  private spawnTimer = 5; // first spawn after 5 s so the world has time to load

  /** Called whenever a mob lands a hit on the player. */
  onPlayerDamage: ((amount: number) => void) | null = null;

  constructor(private readonly scene: THREE.Scene) {
    // Add standard Three.js lights so MeshLambertMaterial on mobs is visible.
    // The chunk ShaderMaterial handles its own lighting and ignores these lights.
    const ambient = new THREE.AmbientLight(0xffffff, 0.60);
    const sun     = new THREE.DirectionalLight(0xffffff, 0.85);
    sun.position.set(0.6, 1, 0.8).normalize();
    scene.add(ambient, sun);
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  get count(): number { return this.mobs.length; }

  /**
   * Main per-frame update. Call once per game loop frame.
   */
  update(dt: number, world: World, playerPos: THREE.Vector3): void {
    // Update every mob and remove dead / out-of-range ones
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob  = this.mobs[i];
      mob.update(dt, world, playerPos);

      const dist = mob.position.distanceTo(playerPos);
      if (mob.isDead || dist > DESPAWN_RADIUS) {
        mob.dispose(this.scene);
        this.mobs.splice(i, 1);
      }
    }

    // Natural spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = SPAWN_INTERVAL;
      if (this.mobs.length < MAX_MOBS) {
        this.tryNaturalSpawn(playerPos, world);
      }
    }
  }

  /**
   * Spawn a zombie at the given world-space feet position.
   */
  spawnZombie(x: number, y: number, z: number): void {
    const zombie   = new Zombie(x, y, z, this.scene);
    zombie.onAttack = (dmg) => this.onPlayerDamage?.(dmg);
    this.mobs.push(zombie);
  }

  /**
   * Remove all mobs and free resources (call on game quit / reset).
   */
  clear(): void {
    for (const mob of this.mobs) mob.dispose(this.scene);
    this.mobs.length = 0;
  }

  // ── Natural spawning ────────────────────────────────────────────────────────

  /**
   * Try up to 8 random positions around the player and spawn a zombie on the
   * first valid surface found.
   */
  private tryNaturalSpawn(playerPos: THREE.Vector3, world: World): void {
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle  = Math.random() * Math.PI * 2;
      const radius = SPAWN_RADIUS_MIN + Math.random() * (SPAWN_RADIUS_MAX - SPAWN_RADIUS_MIN);
      const sx     = Math.floor(playerPos.x + Math.cos(angle) * radius);
      const sz     = Math.floor(playerPos.z + Math.sin(angle) * radius);

      const sy = this.findSurface(sx, sz, world);
      if (sy === null) continue;
      if (sy > SPAWN_MIN_LIGHT_Y) continue; // skip well-lit surface (simple day-gate)

      this.spawnZombie(sx + 0.5, sy, sz + 0.5);
      return;
    }
  }

  /**
   * Scan downward from y=128 to find the first column where:
   *   block(x, y, z)   is solid  (ground)
   *   block(x, y+1, z) is air    (feet clear)
   *   block(x, y+2, z) is air    (head clear)
   *
   * Returns the feet Y (= ground Y + 1), or null if nothing found.
   */
  private findSurface(x: number, z: number, world: World): number | null {
    for (let y = 128; y >= 1; y--) {
      if ( world.isSolid(x, y,     z) &&
          !world.isSolid(x, y + 1, z) &&
          !world.isSolid(x, y + 2, z)) {
        return y + 1;
      }
    }
    return null;
  }
}
