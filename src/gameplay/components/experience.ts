/**
 * @file experience.ts
 * @description Experience component with quadratic level curve, XP granting and progress ratio
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export interface Experience {
  xp: number;
  level: number;
}

export const experiences = new ComponentStore<Experience>();

/** XP required to complete a given level (cumulative from 0). */
export function xpForLevel(level: number): number {
  return Math.floor(level * level * 1.5 + level * 6);
}

/** Add XP to an entity's experience component, leveling up as needed. */
export function addXp(entity: number, amount: number): void {
  const exp = experiences.get(entity);
  if (!exp) return;
  exp.xp += amount;
  while (exp.xp >= xpForLevel(exp.level + 1)) {
    exp.level++;
  }
}

/** Get the current level for an entity. */
export function getLevel(entity: number): number {
  return experiences.get(entity)?.level ?? 0;
}

/** Get progress to next level as a 0-1 fraction. */
export function getXpProgress(entity: number): number {
  const exp = experiences.get(entity);
  if (!exp) return 0;
  const currentLevelXp = xpForLevel(exp.level);
  const nextLevelXp = xpForLevel(exp.level + 1);
  const range = nextLevelXp - currentLevelXp;
  if (range <= 0) return 0;
  return Math.min(1, (exp.xp - currentLevelXp) / range);
}
