/**
 * @file collider.ts
 * @description Collider component store holding entity box width, height and depth
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export interface Collider {
  width: number;
  height: number;
  depth: number;
}

export const colliders = new ComponentStore<Collider>();
