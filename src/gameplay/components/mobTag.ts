import { ComponentStore } from '../../core/ecs/component';

export type MobType =
  | 'zombie'
  | 'creeper'
  | 'skeleton'
  | 'cow'
  | 'pig'
  | 'sheep'
  | 'chicken';

export interface MobTag {
  mobType: MobType;
  attackCooldown: number;
  detectionRange: number;
  attackDamage: number;
  moveSpeed: number;
}

export const mobTags = new ComponentStore<MobTag>();
