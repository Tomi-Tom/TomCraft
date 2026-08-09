/**
 * Ender Dragon flight behaviors (P3-5).
 *
 * Pure 3D steering functions called exclusively by `dragonBossSystem`. They
 * read/write `vel` (applied by the flying branch of `collisionSystem`) and
 * `tf.ry` (yaw). No THREE.js, no ChunkManager — perch/land ground detection
 * goes through the injected `heightAt` callback so this module stays gameplay-
 * pure and unit-testable without the render layer.
 *
 * The dragon is a single boss entity; these behaviors do NOT need the
 * generic behavior registry or the terrestrial transition/PRIORITY machinery
 * from `aiSystem.ts`. The boss system owns its own state machine.
 *
 * @author Tomi-Tom
 */

import type { AiState } from '../components/aiState';
import type { MobTag } from '../components/mobTag';

export type DragonPos = { x: number; y: number; z: number };
export type DragonVel = { dx: number; dy: number; dz: number };
export type DragonTf = DragonPos & { ry: number };

/** Tunable flight constants (vanilla-inspired, scaled for the 64-block End). */
export const DRAGON_CRUISE_Y = 55;
export const DRAGON_ORBIT_SPEED = 0.6; // rad/s
export const DRAGON_CHARGE_SPEED = 18; // blocks/s
export const DRAGON_CHARGE_DURATION = 2.5;
export const DRAGON_CHARGE_COOLDOWN = 8;
export const DRAGON_PERCH_DURATION = 12;
export const DRAGON_PERCH_Y_OFFSET = 2; // hover 2 blocks above pillar top
export const DRAGON_DESCENT_SPEED = 4;
export const DRAGON_LAND_Y_OFFSET = 2;
export const DRAGON_FIREBALL_COOLDOWN = 5; // seconds between ranged attacks
export const DRAGON_FIREBALL_RANGE = 48; // max distance to fire from
export const DRAGON_FIREBALL_MIN_RANGE = 8; // too close → charge instead

/** Central-island spawn (world coords) — the orbit anchor. */
export const DRAGON_END_CENTER = { x: 0, z: 0 };

export interface DragonCtx {
  ai: AiState;
  mob: MobTag;
  tf: DragonTf;
  vel: DragonVel;
  pp: DragonPos | null;
  dt: number;
  /** Returns the highest solid block Y at (x,z), or null if the column is
   *  unknown (chunk not loaded). Injected by `dragonBossSystem` from the
   *  ChunkManager so this module imports neither. */
  heightAt: (x: number, z: number) => number | null;
  /** Fireball launch hook. Injected by `dragonBossSystem` so this module
   *  does not import the EcsWorld/projectile layer. */
  shoot?: (x: number, y: number, z: number, dx: number, dy: number, dz: number) => void;
}

/** Circle the central island at cruise altitude. Sets a tangential velocity
 *  so the dragon traces the orbit exactly (no radial drift), with a gentle
 *  altitude correction toward `ai.homeY`. */
export function doCircle(ctx: DragonCtx): void {
  const { ai, tf, vel, dt } = ctx;
  ai.orbitAngle += ai.orbitDir * DRAGON_ORBIT_SPEED * dt;
  const r = ai.orbitRadius;
  const cx = ai.orbitCenter.x;
  const cz = ai.orbitCenter.z;
  const cosA = Math.cos(ai.orbitAngle);
  const sinA = Math.sin(ai.orbitAngle);
  // Tangential velocity = d(position)/d(angle) * d(angle)/dt.
  vel.dx = -sinA * r * DRAGON_ORBIT_SPEED * ai.orbitDir;
  vel.dz = cosA * r * DRAGON_ORBIT_SPEED * ai.orbitDir;
  vel.dy = clamp((ai.homeY - tf.y) * 2, -6, 6);
  ai.flightTarget = { x: cx + cosA * r, y: ai.homeY, z: cz + sinA * r };
  ai.targetRy = Math.atan2(vel.dx, vel.dz);
  tf.ry = lerpAngle(tf.ry, ai.targetRy, Math.min(8 * dt, 1));
}

/** Dive toward the player in a straight 3D line. Ends (back to `circle`) when
 *  the boss-system timer expires, or if the dragon drifts outside its
 *  territory. The transition itself is owned by `dragonBossSystem`. */
export function doCharge(ctx: DragonCtx): void {
  const { ai, mob, tf, vel, pp, dt } = ctx;
  if (!pp) {
    ai.state = 'circle';
    return;
  }
  const dx = pp.x - tf.x;
  const dy = pp.y - tf.y;
  const dz = pp.z - tf.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < 0.001) {
    ai.state = 'circle';
    return;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;
  vel.dx = nx * DRAGON_CHARGE_SPEED;
  vel.dy = ny * DRAGON_CHARGE_SPEED;
  vel.dz = nz * DRAGON_CHARGE_SPEED;
  ai.flightTarget = { x: pp.x, y: pp.y, z: pp.z };
  ai.targetRy = Math.atan2(nx, nz);
  tf.ry = lerpAngle(tf.ry, ai.targetRy, Math.min(10 * dt, 1));
  // Clamp to territory: bail to circle if the charge carries us off-island.
  const off = Math.hypot(tf.x - DRAGON_END_CENTER.x, tf.z - DRAGON_END_CENTER.z);
  if (off > mob.territoryRadius) {
    ai.state = 'circle';
    ai.chargeCooldown = DRAGON_CHARGE_COOLDOWN;
  }
}

/** Descend toward a perch spot (pillar top under the dragon), then hold still
 *  and look around while perched. The `perchTimer` countdown and the eventual
 *  return to `circle` are owned by `dragonBossSystem`. */
export function doPerchDragon(ctx: DragonCtx): void {
  const { ai, tf, vel, dt } = ctx;
  const groundY = ctx.heightAt(tf.x, tf.z) ?? ai.homeY;
  const topY = groundY + DRAGON_PERCH_Y_OFFSET;
  const dx = ai.flightTarget.x - tf.x;
  const dy = topY - tf.y;
  const dz = ai.flightTarget.z - tf.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 0.5) {
    vel.dx = (dx / dist) * DRAGON_DESCENT_SPEED;
    vel.dy = clamp(dy * 2, -6, 6);
    vel.dz = (dz / dist) * DRAGON_DESCENT_SPEED;
    ai.flightTarget = { x: ai.flightTarget.x, y: topY, z: ai.flightTarget.z };
  } else {
    vel.dx = 0;
    vel.dy = 0;
    vel.dz = 0;
    ai.headYaw += (Math.random() - 0.5) * 0.2;
    ai.targetRy += (Math.random() - 0.5) * 0.5;
    tf.ry = lerpAngle(tf.ry, ai.targetRy, Math.min(2 * dt, 1));
  }
}

/** Controlled descent from flight to a perch spot. Transitions to
 *  `perch_dragon` and arms `perchTimer` once near the ground. */
export function doLand(ctx: DragonCtx): void {
  const { ai, tf, vel } = ctx;
  const groundY = ctx.heightAt(tf.x, tf.z) ?? ai.homeY - 5;
  const targetY = groundY + DRAGON_LAND_Y_OFFSET;
  vel.dy = Math.min((targetY - tf.y) * 2, -3);
  vel.dx *= 0.9;
  vel.dz *= 0.9;
  if (tf.y <= targetY + 0.5) {
    vel.dx = 0;
    vel.dy = 0;
    vel.dz = 0;
    ai.state = 'perch_dragon';
    ai.perchTimer = DRAGON_PERCH_DURATION;
    ai.flightTarget = { x: tf.x, y: targetY, z: tf.z };
  }
}

/** Hover, aim at the player, and launch a fireball, then return to circle.
 *  Bails to circle immediately if there is no player, no shoot hook, or the
 *  cooldown isn't ready (the transition guard in `dragonBossSystem` should
 *  prevent these, but the behavior stays defensive). */
export function doFireball(ctx: DragonCtx): void {
  const { ai, tf, vel, pp, dt } = ctx;
  if (!pp || !ctx.shoot || ai.fireballCooldown > 0) {
    ai.state = 'circle';
    return;
  }
  const dx = pp.x - tf.x;
  const dy = pp.y - tf.y;
  const dz = pp.z - tf.z;
  // Hover: bleed horizontal speed, hold cruise altitude.
  vel.dx *= 0.85;
  vel.dz *= 0.85;
  vel.dy = (ai.homeY - tf.y) * 0.5;
  ai.targetRy = Math.atan2(dx, dz);
  tf.ry = lerpAngle(tf.ry, ai.targetRy, Math.min(10 * dt, 1));
  ctx.shoot(tf.x, tf.y, tf.z, dx, dy, dz);
  ai.fireballCooldown = DRAGON_FIREBALL_COOLDOWN;
  ai.state = 'circle';
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
