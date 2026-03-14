import { ComponentStore } from '../../core/ecs/component';

export interface Collider {
  width: number;
  height: number;
  depth: number;
}

export const colliders = new ComponentStore<Collider>();
