import * as THREE from 'three';
import type { World } from './world';
import { type Mob } from './mob';
import type { SoundEngine } from '../audio/soundEngine';
import { Zombie }   from './zombie';
import { Creeper }  from './creeper';
import { Skeleton } from './skeleton';
import { Cow }      from './cow';
import { Pig }      from './pig';
import { Sheep }    from './sheep';
import { Chicken }  from './chicken';

// ─── Config ───────────────────────────────────────────────────────────────────

const MAX_MOBS           = 24;
const DESPAWN_RADIUS     = 72;
const SPAWN_INTERVAL     = 18;   // seconds between natural spawns
const SPAWN_RADIUS_MIN   = 10;
const SPAWN_RADIUS_MAX   = 26;
const HOSTILE_MAX_Y      = 40;   // hostile mobs only spawn below this Y

type MobCtor = new (x: number, y: number, z: number, scene: THREE.Scene) => Mob;

const HOSTILE_POOL: MobCtor[] = [Zombie, Zombie, Creeper, Skeleton]; // Zombie weighted
const PASSIVE_POOL: MobCtor[] = [Cow, Pig, Sheep, Sheep, Chicken];   // Sheep weighted

// ─── MobManager ───────────────────────────────────────────────────────────────

/**
 * Owns and updates all active mob instances.
 *
 * Wire-up:
 *   mobManager.onPlayerDamage = (amount) => { ... };
 */
export class MobManager {
  private readonly mobs: Mob[] = [];
  private spawnTimer = 5;

  /** Called whenever a mob lands a hit on the player. */
  onPlayerDamage: ((amount: number) => void) | null = null;

  /** Plug in the SoundEngine to hear mob vocalisations, hits, deaths. */
  sound: SoundEngine | null = null;

  constructor(private readonly scene: THREE.Scene) {
    // Lights are owned by the Renderer (which calls updateSky each frame).
    // MobManager only manages mob instances.
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  get count(): number { return this.mobs.length; }

  update(dt: number, world: World, playerPos: THREE.Vector3, isNight = false): void {
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob = this.mobs[i];
      mob.update(dt, world, playerPos);
      if (mob.isDead || mob.position.distanceTo(playerPos) > DESPAWN_RADIUS) {
        mob.dispose(this.scene);
        this.mobs.splice(i, 1);
      }
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = SPAWN_INTERVAL;
      if (this.mobs.length < MAX_MOBS) this.tryNaturalSpawn(playerPos, world, isNight);
    }
  }

  /** Spawn a specific mob type at world-space feet position. */
  spawn(Ctor: MobCtor, x: number, y: number, z: number): void {
    const mob = new Ctor(x, y, z, this.scene);
    mob.onAttack     = (dmg)        => this.onPlayerDamage?.(dmg);
    mob.onSoundEvent = (kind, evt)  => this.sound?.playMob(kind, evt);
    this.mobs.push(mob);
  }

  /** Convenience – spawn a zombie. */
  spawnZombie(x: number, y: number, z: number): void {
    this.spawn(Zombie, x, y, z);
  }

  clear(): void {
    for (const mob of this.mobs) mob.dispose(this.scene);
    this.mobs.length = 0;
  }

  // ── Natural spawning ────────────────────────────────────────────────────────

  private tryNaturalSpawn(playerPos: THREE.Vector3, world: World, isNight: boolean): void {
    // At night, spawn more hostiles; during the day, mostly passive.
    const hostileChance = isNight ? 0.70 : 0.25;
    const spawnPassive  = Math.random() > hostileChance;

    for (let attempt = 0; attempt < 10; attempt++) {
      const angle  = Math.random() * Math.PI * 2;
      const radius = SPAWN_RADIUS_MIN + Math.random() * (SPAWN_RADIUS_MAX - SPAWN_RADIUS_MIN);
      const sx     = Math.floor(playerPos.x + Math.cos(angle) * radius);
      const sz     = Math.floor(playerPos.z + Math.sin(angle) * radius);

      const sy = this.findSurface(sx, sz, world);
      if (sy === null) continue;

      if (spawnPassive) {
        // Animals spawn anywhere on the surface
        const Ctor = PASSIVE_POOL[Math.floor(Math.random() * PASSIVE_POOL.length)];
        this.spawn(Ctor, sx + 0.5, sy, sz + 0.5);
        return;
      } else {
        // Hostile: underground anytime; surface only at night
        if (!isNight && sy > HOSTILE_MAX_Y) continue;
        const Ctor = HOSTILE_POOL[Math.floor(Math.random() * HOSTILE_POOL.length)];
        this.spawn(Ctor, sx + 0.5, sy, sz + 0.5);
        return;
      }
    }
  }

  /**
   * Scan downward from y=128 to find the highest column where:
   *   block(x, y,   z) is solid
   *   block(x, y+1, z) is air  (feet)
   *   block(x, y+2, z) is air  (head)
   * Returns the feet Y (= ground+1), or null.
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
