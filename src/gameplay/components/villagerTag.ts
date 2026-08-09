/**
 * @file villagerTag.ts
 * @description Villager component: profession, trade level and XP, home/work sites, child growth
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export type Profession =
  | 'farmer'
  | 'blacksmith'
  | 'butcher'
  | 'librarian'
  | 'fisherman'
  | 'cleric'
  | 'none';

export interface VillagerTag {
  profession: Profession;
  level: number;
  tradeXp: number;
  homeX: number;
  homeZ: number;
  workX: number;
  workY: number;
  workZ: number;
  hasWorkedToday: boolean;
  isChild: boolean;
  growthTimer: number;
}

export const villagerTags = new ComponentStore<VillagerTag>();
