import * as THREE from 'three';
import type { World } from '../engine/world';
import type { Camera } from './camera';
import { type SoundEngine, blockToFootstep } from '../audio/soundEngine';
import { BlockType } from '../engine/chunk';

// ─── Player constants ─────────────────────────────────────────────────────────
const HALF_W      = 0.3;   // AABB half-width  (total = 0.6)
const PLAYER_H    = 1.8;   // AABB full height (standing)
const EYE_HEIGHT  = 1.6;   // camera Y offset from feet (standing)
const CROUCH_H    = 1.5;   // AABB height while crouching
const CROUCH_EYE  = 1.27;  // camera Y offset while crouching
const WALK_SPEED  = 5.0;   // m/s
const SPRINT_SPEED = 8.0;  // m/s  (1.6× walk, same ratio as Minecraft)
const CROUCH_SPEED = 2.2;  // m/s
const GRAVITY     = 22.0;  // m/s²
const JUMP_V      = 7.5;   // m/s
const MOUSE_SENS  = 0.002; // radians per pixel (default, 100%)

export class Controls {
  /** Player feet position in world space. */
  readonly position = new THREE.Vector3(0, 50, 0);

  sensitivity = MOUSE_SENS; // can be updated from settings
  /** Base FOV set once by the game; sprint/crouch modulate around it. */
  baseFov = 75;

  private vel         = new THREE.Vector3();
  private yaw         = 0;
  private pitch       = 0;
  private grounded    = false;
  private keys        = new Set<string>();

  // Sprint / crouch state
  private _isSprinting = false;
  private _isCrouching = false;

  // Smooth camera-eye height and FOV interpolation
  private smoothEyeY = EYE_HEIGHT;
  private smoothFov  = 75;

  // Double-tap W detection (sprint trigger)
  private wPressTime = 0;
  private wWasUp     = true;

  isLocked = false;

  /** Plug in after construction to enable spatial sounds. */
  sound: SoundEngine | null = null;

  private stepTimer  = 0;
  private wasGrounded = false;

  get isSprinting(): boolean { return this._isSprinting; }
  get isCrouching(): boolean { return this._isCrouching; }

  constructor(private readonly cam: Camera, private readonly world: World) {
    document.addEventListener('keydown', e => {
      const fresh = !this.keys.has(e.code); // ignore key-repeat events
      this.keys.add(e.code);
      if (e.code === 'Space') e.preventDefault();

      // Double-tap W to sprint (only on fresh press, not key-repeat)
      if (e.code === 'KeyW' && fresh) {
        const now = performance.now();
        if (this.wWasUp && now - this.wPressTime < 300) this._isSprinting = true;
        this.wPressTime = now;
        this.wWasUp = false;
      }
    });

    document.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      // Releasing W cancels sprint
      if (e.code === 'KeyW') { this.wWasUp = true; this._isSprinting = false; }
    });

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
    // ── Resolve movement state ────────────────────────────────────────────────
    this._isCrouching = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    // Crouch cancels sprint; no W also cancels sprint
    if (this._isCrouching || !this.keys.has('KeyW')) this._isSprinting = false;

    const speed    = this._isCrouching ? CROUCH_SPEED
                   : this._isSprinting ? SPRINT_SPEED
                   : WALK_SPEED;
    const collH    = this._isCrouching ? CROUCH_H    : PLAYER_H;
    const targetEye = this._isCrouching ? CROUCH_EYE  : EYE_HEIGHT;
    const targetFov = this._isSprinting ? this.baseFov + 12
                    : this._isCrouching ? this.baseFov - 4
                    : this.baseFov;

    // Smooth eye height and FOV with lerp (snappy on crouch, gentle on sprint)
    const eyeSnap = Math.min(1, dt * 14);
    const fovSnap = Math.min(1, dt * 8);
    this.smoothEyeY += (targetEye - this.smoothEyeY) * eyeSnap;
    this.smoothFov  += (targetFov - this.smoothFov)  * fovSnap;
    this.cam.setFov(this.smoothFov);

    // ── Horizontal input ──────────────────────────────────────────────────────
    const fwd   = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3( Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish  = new THREE.Vector3();

    if (this.keys.has('KeyW')) wish.addScaledVector(fwd,   1);
    if (this.keys.has('KeyS')) wish.addScaledVector(fwd,  -1);
    if (this.keys.has('KeyA')) wish.addScaledVector(right, -1);
    if (this.keys.has('KeyD')) wish.addScaledVector(right,  1);

    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);

    this.vel.x = wish.x;
    this.vel.z = wish.z;

    // ── Gravity + jump (blocked while crouching) ──────────────────────────────
    this.vel.y -= GRAVITY * dt;
    if (this.keys.has('Space') && this.grounded && !this._isCrouching) {
      this.vel.y    = JUMP_V;
      this.grounded = false;
      this.sound?.playJump();
    }

    // ── Sweep AABB along each axis independently ──────────────────────────────
    this.wasGrounded = this.grounded;
    this.grounded = false;
    const edgeGuard = this._isCrouching && this.wasGrounded;
    this.sweepAxis(0, this.vel.x * dt, collH, edgeGuard);
    this.sweepAxis(1, this.vel.y * dt, collH, false);
    this.sweepAxis(2, this.vel.z * dt, collH, edgeGuard);

    // ── Land sound ───────────────────────────────────────────────────────────
    if (!this.wasGrounded && this.grounded) this.sound?.playLand();

    // ── Footsteps ────────────────────────────────────────────────────────────
    const isMovingH = (wish.lengthSq() > 0) && this.grounded;
    if (isMovingH) {
      const rate = this._isSprinting ? 0.28 : this._isCrouching ? 0.60 : 0.43;
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = rate;
        if (this.sound) {
          const bx = Math.floor(this.position.x);
          const by = Math.floor(this.position.y) - 1;
          const bz = Math.floor(this.position.z);
          const bt = this.world.getBlock(bx, by, bz) as BlockType;
          this.sound.playFootstep(blockToFootstep(bt));
        }
      }
    } else {
      this.stepTimer = 0;
    }

    // ── Sync camera ───────────────────────────────────────────────────────────
    const eyePos = this.position.clone();
    eyePos.y += this.smoothEyeY;
    this.cam.setTransform(eyePos, this.yaw, this.pitch);
  }

  /** Try to move along a single axis; stop and record grounded on collision. */
  private sweepAxis(axis: 0 | 1 | 2, delta: number, playerH: number, preventEdge = false): void {
    const next = this.position.clone();
    next.setComponent(axis, next.getComponent(axis) + delta);

    if (this.overlapsWorld(next, playerH)) {
      if (axis === 1 && delta < 0) this.grounded = true;
      this.vel.setComponent(axis, 0);
    } else if (preventEdge && !this.hasGroundSupport(next)) {
      // Crouch edge guard — new position would overhang, cancel the move
      this.vel.setComponent(axis, 0);
    } else {
      this.position.copy(next);
    }
  }

  /** True if at least one solid block directly supports the AABB at `pos`. */
  private hasGroundSupport(pos: THREE.Vector3): boolean {
    const x0 = Math.floor(pos.x - HALF_W);
    const x1 = Math.floor(pos.x + HALF_W - 0.001);
    const z0 = Math.floor(pos.z - HALF_W);
    const z1 = Math.floor(pos.z + HALF_W - 0.001);
    const by = Math.floor(pos.y) - 1;
    for (let bx = x0; bx <= x1; bx++)
      for (let bz = z0; bz <= z1; bz++)
        if (this.world.isSolid(bx, by, bz)) return true;
    return false;
  }

  /** True when the player AABB at `pos` overlaps any solid block. */
  private overlapsWorld(pos: THREE.Vector3, playerH: number): boolean {
    const x0 = Math.floor(pos.x - HALF_W);
    const x1 = Math.floor(pos.x + HALF_W - 0.001);
    const y0 = Math.floor(pos.y);
    const y1 = Math.floor(pos.y + playerH - 0.001);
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
