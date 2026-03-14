import { ComponentStore } from '../../core/ecs/component';

export type AiStateName = 'idle' | 'wander' | 'chase' | 'attack' | 'flee' | 'curious' | 'retaliate';

export interface AiState {
  state: AiStateName;
  target: number;
  timer: number;
  stuckTimer: number;
}

export const aiStates = new ComponentStore<AiState>();
