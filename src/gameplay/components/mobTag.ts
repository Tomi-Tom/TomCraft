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
  | 'bear'
  | 'enderman'
  | 'slime'
  | 'ghost'
  | 'bat'
  | 'frog'
  | 'turtle'
  | 'fish'
  | 'bird'
  | 'mushroom'
  | 'bee'
  | 'golem'
  | 'snake'
  | 'villager'
  | 'iron_golem'
  // Nether mobs (Phase 7.C)
  | 'blaze'
  | 'ghast'
  | 'zombified_piglin'
  | 'wither_skeleton'
  | 'piglin'
  | 'magma_cube';

export type Personality = 'curious' | 'timid' | 'aggressive' | 'lazy' | 'social';

export interface MobTag {
  mobType: MobType;
  attackCooldown: number;
  detectionRange: number;
  attackDamage: number;
  moveSpeed: number;
  personality: Personality;
  retaliating: boolean;
  isFlying: boolean;
  variant: number;
  hunger: number;
  fatigue: number;
  homeX: number;
  homeZ: number;
  territoryRadius: number;
  packId: number;
}

export const mobTags = new ComponentStore<MobTag>();
