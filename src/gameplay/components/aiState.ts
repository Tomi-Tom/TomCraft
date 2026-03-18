import { ComponentStore } from '../../core/ecs/component';

export type AiStateName =
  | 'idle'
  | 'wander'
  | 'chase'
  | 'attack'
  | 'flee'
  | 'curious'
  | 'retaliate'
  | 'defend'
  | 'hop'
  | 'teleport'
  | 'sleep'
  | 'eat'
  | 'hunt'
  | 'return_home'
  | 'guard_territory'
  | 'socialize'
  | 'perch'
  | 'symbiosis'
  | 'work'
  | 'go_home'
  | 'trade'
  | 'breed';

export interface AiState {
  state: AiStateName;
  target: number;
  targetEntity: number | null;
  timer: number;
  stuckTimer: number;
  wanderChangeTimer: number;
  headYaw: number;
  lookTimer: number;
  lastX: number;
  lastZ: number;
  headPitch: number;
  lookTarget: { x: number; z: number } | null;
  targetRy: number;
  avoidSide: 'left' | 'right' | null;
  avoidTimer: number;
  nearestPrey: number | null;
  nearestPredator: number | null;
  territoryIntruder: number | null;
  symbiosisTarget: {
    type: string;
    entity: number | null;
    block: { x: number; y: number; z: number } | null;
  } | null;
  symbiosisTimer: number;
}

export const aiStates = new ComponentStore<AiState>();
