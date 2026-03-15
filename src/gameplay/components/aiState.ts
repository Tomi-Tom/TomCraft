import { ComponentStore } from '../../core/ecs/component';

export type AiStateName = 'idle' | 'wander' | 'chase' | 'attack' | 'flee' | 'curious' | 'retaliate';

export interface AiState {
  state: AiStateName;
  target: number; // wander angle
  timer: number;
  stuckTimer: number;
  wanderChangeTimer: number; // time until next random direction change
  headYaw: number; // head look-around offset
  lookTimer: number; // time until next head look change
  lastX: number; // for distance tracking
  lastZ: number;
}

export const aiStates = new ComponentStore<AiState>();
