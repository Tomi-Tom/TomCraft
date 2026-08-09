/**
 * @file transform.ts
 * @description Transform component store holding entity position and Euler rotation
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export interface Transform {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

export const transforms = new ComponentStore<Transform>();
