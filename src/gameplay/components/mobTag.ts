/**
 * @file mobTag.ts
 * @description Mob component: type and personality unions, combat stats, home territory and boss flag
 * @author Tomi-Tom
 */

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
  // Passive animals (P4-1: #448-#499) — horse/donkey/mule/llama/cat
  | 'horse'
  | 'donkey'
  | 'mule'
  | 'llama'
  | 'cat'
  // Nether mobs (Phase 7.C)
  | 'blaze'
  | 'ghast'
  | 'zombified_piglin'
  | 'wither_skeleton'
  | 'piglin'
  | 'magma_cube'
  // End boss (P3-4)
  | 'ender_dragon';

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
  /**
   * Boss flag reserved for P3-5/P3-6 (boss health bar, special loot, fight
   * phasing). Not consumed by combat/AI yet — kept optional so existing mobs
   * keep their plain MobTag shape.
   */
  isBoss?: boolean;
}

export const mobTags = new ComponentStore<MobTag>();
