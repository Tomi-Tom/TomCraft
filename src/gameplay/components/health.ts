/**
 * @file health.ts
 * @description Health component store with current/max hit points and invulnerability cooldown
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export interface Health {
  current: number;
  max: number;
  iframeCooldown?: number;
}

export const IFRAME_DURATION = 0.5;

export const healths = new ComponentStore<Health>();
