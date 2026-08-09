/**
 * @file aiState.ts
 * @description AI state component: state union, timers, targets, territory and dragon flight fields
 * @author Tomi-Tom
 */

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
  | 'breed'
  // === Dragon flight (P3-5) — driven by dragonBossSystem, ignored by
  //  the terrestrial aiSystem (filter in updateMobAI). ===
  | 'circle'
  | 'charge'
  | 'perch_dragon'
  | 'land'
  | 'fireball';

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
  // === Dragon flight (P3-5) — ignored by terrestrial mobs; initialized to
  //  neutral defaults in spawnMob, set meaningfully by spawnEnderDragon. ===
  flightTarget: { x: number; y: number; z: number };
  homeY: number;
  orbitCenter: { x: number; z: number };
  orbitRadius: number;
  orbitAngle: number;
  orbitDir: number;
  chargeCooldown: number;
  perchTimer: number;
  fireballCooldown: number;
}

export const aiStates = new ComponentStore<AiState>();
