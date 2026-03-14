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
