/**
 * @file velocity.ts
 * @description Velocity component store holding per-axis entity movement speed
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export interface Velocity {
  dx: number;
  dy: number;
  dz: number;
}

export const velocities = new ComponentStore<Velocity>();
