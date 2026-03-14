import { ComponentStore } from '../../core/ecs/component';

export interface Health {
  current: number;
  max: number;
  iframeCooldown?: number;
}

export const IFRAME_DURATION = 0.5;

export const healths = new ComponentStore<Health>();
