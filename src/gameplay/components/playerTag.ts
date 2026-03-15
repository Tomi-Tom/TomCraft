import { ComponentStore } from '../../core/ecs/component';

export interface PlayerTag {
  creative: boolean;
}

export const playerTags = new ComponentStore<PlayerTag>();
