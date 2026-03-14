import { ComponentStore } from '../../core/ecs/component';

export type MobType =
  | 'zombie'
  | 'creeper'
  | 'skeleton'
  | 'spider'
  | 'cow'
  | 'pig'
  | 'sheep'
  | 'chicken'
  | 'rabbit'
  | 'fox'
  | 'wolf'
  | 'bear';

export type Personality = 'curious' | 'timid' | 'aggressive' | 'lazy' | 'social';

export interface MobTag {
  mobType: MobType;
  attackCooldown: number;
  detectionRange: number;
  attackDamage: number;
  moveSpeed: number;
  personality: Personality;
  retaliating: boolean;
}

export const mobTags = new ComponentStore<MobTag>();
