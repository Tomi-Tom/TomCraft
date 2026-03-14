import { ComponentStore } from '../../core/ecs/component';

export interface PlayerTag {
  /** Marker component — no data needed. */
}

export const playerTags = new ComponentStore<PlayerTag>();
