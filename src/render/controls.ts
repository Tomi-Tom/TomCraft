import * as THREE from 'three';
import type { World } from '../engine/world';
import type { Camera } from './camera';

// ─── Player constants ─────────────────────────────────────────────────────────
const HALF_W     = 0.3;   // AABB half-width  (total = 0.6)
const PLAYER_H   = 1.8;   // AABB full height
const EYE_HEIGHT = 1.6;   // camera Y offset from feet
const WALK_SPEED = 5.0;   // m/s
const GRAVITY    = 22.0;  // m/s²
const JUMP_V     = 7.5;   // m/s
const MOUSE_SENS = 0.002; // radians per pixel (default, 100%)

export class Controls {
  /** Player feet position in world space. */
  readonly position = new THREE.Vector3(0, 50, 0);

  sensitivity = MOUSE_SENS; // can be updated from settings

  private vel      = new THREE.Vector3();
  private yaw      = 0;
  private pitch    = 0;
  private grounded = false;
  private keys     = new Set<string>();

  isLocked = false;

  constructor(private readonly cam: Camera, private readonly world: World) {
    document.addEventListener('keydown',  e => { this.keys.add(e.code);    if (e.code === 'Space') e.preventDefault(); });
    document.addEventListener('keyup',    e => this.keys.delete(e.code));
    document.addEventListener('mousemove', this.onMouse);
    document.addEventListener('pointerlockchange', () => {
      this.isLocked = document.pointerLockElement !== null;
    });
  }

  lock():   void { document.body.requestPointerLock(); }
  unlock(): void { document.exitPointerLock(); }

  private onMouse = (e: MouseEvent): void => {
    if (!this.isLocked) return;
    this.yaw   -= e.movementX * this.sensitivity;
    this.pitch -= e.movementY * this.sensitivity;
    this.pitch  = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
  };

  update(dt: number): void {
    // ── Horizontal input ──────────────────────────────────────────────────────
    const fwd   = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3( Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish  = new THREE.Vector3();

    if (this.keys.has('KeyW')) wish.addScaledVector(fwd,   1);
    if (this.keys.has('KeyS')) wish.addScaledVector(fwd,  -1);
    if (this.keys.has('KeyA')) wish.addScaledVector(right, -1);
    if (this.keys.has('KeyD')) wish.addScaledVector(right,  1);

    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(WALK_SPEED);

    this.vel.x = wish.x;
    this.vel.z = wish.z;

    // ── Gravity + jump ────────────────────────────────────────────────────────
    this.vel.y -= GRAVITY * dt;
    if (this.keys.has('Space') && this.grounded) {
      this.vel.y   = JUMP_V;
      this.grounded = false;
    }

    // ── Sweep AABB along each axis independently ───────────────────────────
    this.grounded = false;
    this.sweepAxis(0, this.vel.x * dt);
    this.sweepAxis(1, this.vel.y * dt);
    this.sweepAxis(2, this.vel.z * dt);

    // ── Sync camera ───────────────────────────────────────────────────────────
    const eyePos = this.position.clone();
    eyePos.y += EYE_HEIGHT;
    this.cam.setTransform(eyePos, this.yaw, this.pitch);
  }

  /** Try to move along a single axis; stop and record grounded on collision. */
  private sweepAxis(axis: 0 | 1 | 2, delta: number): void {
    const next = this.position.clone();
    next.setComponent(axis, next.getComponent(axis) + delta);

    if (this.overlapsWorld(next)) {
      if (axis === 1 && delta < 0) this.grounded = true;
      this.vel.setComponent(axis, 0);
    } else {
      this.position.copy(next);
    }
  }

  /** True when the player AABB at `pos` overlaps any solid block. */
  private overlapsWorld(pos: THREE.Vector3): boolean {
    const x0 = Math.floor(pos.x - HALF_W);
    const x1 = Math.floor(pos.x + HALF_W - 0.001);
    const y0 = Math.floor(pos.y);
    const y1 = Math.floor(pos.y + PLAYER_H - 0.001);
    const z0 = Math.floor(pos.z - HALF_W);
    const z1 = Math.floor(pos.z + HALF_W - 0.001);

    for (let bx = x0; bx <= x1; bx++)
      for (let by = y0; by <= y1; by++)
        for (let bz = z0; bz <= z1; bz++)
          if (this.world.isSolid(bx, by, bz)) return true;

    return false;
  }

  /** Normalised view direction for raycasting. */
  getLookDir(): THREE.Vector3 {
    return new THREE.Vector3(
      Math.cos(this.pitch) * -Math.sin(this.yaw),
      Math.sin(this.pitch),
      Math.cos(this.pitch) * -Math.cos(this.yaw),
    ).normalize();
  }
}
