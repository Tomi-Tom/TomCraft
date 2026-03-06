import * as THREE from 'three';
import type { World } from './world';

// ─── Types ─────────────────────────────────────────────────────────────────────

export type MobState = 'idle' | 'wander' | 'chase' | 'attack';

export interface MobStats {
  maxHp:         number;
  walkSpeed:     number;
  detectRange:   number;  // blocks — player triggers chase
  forgetRange:   number;  // blocks — mob gives up chase
  attackRange:   number;  // blocks — mob deals damage
  attackDamage:  number;
  attackCooldown: number; // seconds between attacks
}

// ─── Physics constants ────────────────────────────────────────────────────────

const HALF_W  = 0.3;   // AABB half-width
const MOB_H   = 1.8;   // AABB full height
const GRAVITY = 22.0;
const JUMP_V  = 6.5;   // used to un-stick from walls

// ─── Abstract Mob ─────────────────────────────────────────────────────────────

/**
 * Base class for all mobs.
 *
 * Subclasses MUST implement:
 *   stats()       → readonly config (maxHp, speeds, ranges…)
 *   buildMesh()   → returns a THREE.Group positioned with feet at (0,0,0)
 *
 * Subclasses MAY override:
 *   onAttackHit() → called once per attack swing that lands
 *
 * Assign `onAttack` to wire up player-damage callbacks from MobManager.
 */
export abstract class Mob {
  // World-space feet position
  readonly position = new THREE.Vector3();

  // Three.js scene graph node
  readonly group: THREE.Group;

  // Physics
  protected readonly vel      = new THREE.Vector3();
  protected grounded           = false;

  // Health
  readonly maxHp:  number;
  protected hp:    number;

  // AI
  protected state:       MobState = 'idle';
  protected stateTimer   = 0;     // counts down; drives idle↔wander transitions
  protected wanderDir    = new THREE.Vector3(1, 0, 0);
  protected facingYaw    = 0;     // radians, applied to group.rotation.y each frame
  protected attackTimer  = 0;     // cooldown between attacks

  // Stuck-detection (forces a jump if horizontal progress stalls)
  private readonly prevPos  = new THREE.Vector3();
  private stuckTimer        = 0;

  // Animation
  protected walkPhase   = 0;

  // Limb references (set by subclass in buildMesh for automatic walk anim)
  protected legLPivot:  THREE.Object3D | null = null;
  protected legRPivot:  THREE.Object3D | null = null;
  protected armLPivot:  THREE.Object3D | null = null;
  protected armRPivot:  THREE.Object3D | null = null;

  // Base X rotation for arms (zombie raises them forward, others rest at 0)
  protected armBaseRotX = 0;

  /** Called when this mob lands an attack. Wire up via MobManager. */
  onAttack: ((damage: number) => void) | null = null;

  // ── Abstract interface ──────────────────────────────────────────────────────

  /** Return readonly config. Called once in constructor — keep it a pure literal. */
  abstract stats(): MobStats;

  /**
   * Build the Three.js group representing this mob.
   * The group's local origin is at the mob's feet.
   * Called from the base constructor — do NOT access subclass instance fields here.
   */
  protected abstract buildMesh(): THREE.Group;

  // ── Constructor ─────────────────────────────────────────────────────────────

  constructor(x: number, y: number, z: number, scene: THREE.Scene) {
    const s     = this.stats();
    this.maxHp  = s.maxHp;
    this.hp     = s.maxHp;

    this.position.set(x, y, z);
    this.prevPos.copy(this.position);

    // buildMesh() is safe here because subclass prototypes are set up
    this.group = this.buildMesh();
    this.group.position.copy(this.position);
    scene.add(this.group);

    // Randomise initial state timer so mobs don't all act in sync
    this.stateTimer = Math.random() * 3;
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  get isDead():    boolean { return this.hp <= 0; }
  get healthFrac(): number { return this.hp / this.maxHp; }

  /** Apply damage; returns true if the mob dies from this hit. */
  damage(amount: number): boolean {
    if (this.isDead) return false;
    this.hp = Math.max(0, this.hp - amount);
    return this.isDead;
  }

  /** Main per-frame update — call from MobManager. */
  update(dt: number, world: World, playerPos: THREE.Vector3): void {
    if (this.isDead) return;
    this.updatePhysics(dt, world);
    this.updateAI(dt, playerPos);
    this.updateAnimation(dt);
    // Sync scene node
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facingYaw;
  }

  /** Remove from scene and free GPU resources. */
  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.group.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
      else obj.material.dispose();
    });
  }

  // ── Physics ─────────────────────────────────────────────────────────────────

  private updatePhysics(dt: number, world: World): void {
    this.vel.y  -= GRAVITY * dt;
    this.grounded = false;
    this.sweepAxis(0, this.vel.x * dt, world);
    this.sweepAxis(1, this.vel.y * dt, world);
    this.sweepAxis(2, this.vel.z * dt, world);
  }

  private sweepAxis(axis: 0 | 1 | 2, delta: number, world: World): void {
    const next = this.position.clone();
    next.setComponent(axis, next.getComponent(axis) + delta);
    if (this.overlapsWorld(next, world)) {
      if (axis === 1 && delta < 0) this.grounded = true;
      this.vel.setComponent(axis, 0);
    } else {
      this.position.copy(next);
    }
  }

  private overlapsWorld(pos: THREE.Vector3, world: World): boolean {
    const x0 = Math.floor(pos.x - HALF_W);
    const x1 = Math.floor(pos.x + HALF_W - 0.001);
    const y0 = Math.floor(pos.y);
    const y1 = Math.floor(pos.y + MOB_H  - 0.001);
    const z0 = Math.floor(pos.z - HALF_W);
    const z1 = Math.floor(pos.z + HALF_W - 0.001);

    for (let bx = x0; bx <= x1; bx++)
      for (let by = y0; by <= y1; by++)
        for (let bz = z0; bz <= z1; bz++)
          if (world.isSolid(bx, by, bz)) return true;
    return false;
  }

  // ── AI state machine ─────────────────────────────────────────────────────────

  private updateAI(dt: number, playerPos: THREE.Vector3): void {
    const s  = this.stats();
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const distXZ = Math.sqrt(dx * dx + dz * dz);

    this.stateTimer  = Math.max(0, this.stateTimer  - dt);
    this.attackTimer = Math.max(0, this.attackTimer - dt);

    // ── State transitions (priority order) ────────────────────────────────────
    if (distXZ <= s.attackRange) {
      if (this.state !== 'attack') {
        this.state = 'attack';
        this.vel.x = this.vel.z = 0;
      }
    } else if (distXZ <= s.detectRange) {
      if (this.state !== 'chase') this.state = 'chase';
    } else if (this.state === 'chase' && distXZ > s.forgetRange) {
      this.enterIdle();
    }

    // ── Stuck detection (only while actively moving) ───────────────────────────
    if (this.state === 'chase' || this.state === 'wander') {
      const moved = this.position.distanceTo(this.prevPos);
      if (moved < dt * 0.3) {
        this.stuckTimer += dt;
        if (this.stuckTimer > 0.5 && this.grounded) {
          this.vel.y   = JUMP_V;
          this.stuckTimer = 0;
        }
      } else {
        this.stuckTimer = 0;
      }
    }
    this.prevPos.copy(this.position);

    // ── Per-state behaviour ────────────────────────────────────────────────────
    switch (this.state) {

      case 'idle':
        this.vel.x = this.vel.z = 0;
        if (this.stateTimer <= 0) {
          const angle = Math.random() * Math.PI * 2;
          this.wanderDir.set(Math.cos(angle), 0, Math.sin(angle));
          this.state      = 'wander';
          this.stateTimer = 2 + Math.random() * 4;
        }
        break;

      case 'wander':
        this.vel.x = this.wanderDir.x * s.walkSpeed * 0.45;
        this.vel.z = this.wanderDir.z * s.walkSpeed * 0.45;
        this.facingYaw = Math.atan2(-this.wanderDir.x, -this.wanderDir.z);
        if (this.stateTimer <= 0) this.enterIdle();
        break;

      case 'chase':
        if (distXZ > 0.001) {
          this.vel.x     = (dx / distXZ) * s.walkSpeed;
          this.vel.z     = (dz / distXZ) * s.walkSpeed;
          this.facingYaw = Math.atan2(-dx, -dz);
        }
        break;

      case 'attack':
        this.vel.x = this.vel.z = 0;
        if (distXZ > 0.001) this.facingYaw = Math.atan2(-dx, -dz);
        if (this.attackTimer <= 0) {
          this.onAttack?.(s.attackDamage);
          this.attackTimer = s.attackCooldown;
        }
        break;
    }
  }

  private enterIdle(): void {
    this.state      = 'idle';
    this.stateTimer = 1 + Math.random() * 3;
    this.vel.x      = this.vel.z = 0;
  }

  // ── Animation ────────────────────────────────────────────────────────────────

  private updateAnimation(dt: number): void {
    const moving = this.state === 'chase' || this.state === 'wander';
    this.walkPhase += (moving ? 5.5 : 0) * dt;
    const swing = Math.sin(this.walkPhase) * (moving ? 0.55 : 0);

    if (this.legLPivot) this.legLPivot.rotation.x  =  swing;
    if (this.legRPivot) this.legRPivot.rotation.x  = -swing;
    if (this.armLPivot) this.armLPivot.rotation.x  = this.armBaseRotX - swing;
    if (this.armRPivot) this.armRPivot.rotation.x  = this.armBaseRotX + swing;
  }
}
