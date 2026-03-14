import { ComponentStore } from '../../core/ecs/component';

export interface Hunger {
  food: number;
  saturation: number;
  exhaustion: number;
  tickTimer: number;
}

export const hungers = new ComponentStore<Hunger>();
