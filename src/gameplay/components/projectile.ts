/**
 * @file projectile.ts
 * @description Projectile component: arrow/fireball kind, damage, lifetime, gravity, explosion radius
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

/** Projectile kind determines how `projectileSystem` ticks the entity:
 *  - `arrow`    : gravity-affected, direct damage + knockback on mob hit.
 *  - `fireball` : no gravity, constant speed, explodes on impact (block or
 *                 mob) destroying blocks and applying area damage. */
export type ProjectileKind = 'arrow' | 'fireball';

export interface Projectile {
  damage: number;
  lifetime: number;
  shooter: number;
  kind: ProjectileKind;
  /** Explosion radius (blocks). 0 for arrows (no explosion), ~2 for fireballs. */
  explosionRadius: number;
  /** Whether gravity applies each tick. Arrows fall; fireballs fly straight. */
  gravity: boolean;
}

export const projectiles = new ComponentStore<Projectile>();
