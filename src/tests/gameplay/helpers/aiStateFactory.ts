/**
 * Shared AiState factory for gameplay tests.
 *
 * `AiState` gained 8 dragon-flight fields in P3-5 (flightTarget, homeY,
 * orbitCenter, orbitRadius, orbitAngle, orbitDir, chargeCooldown, perchTimer).
 * Tests that construct an AiState by hand would otherwise have to spell all 8
 * out in every file. This factory centralizes the neutral defaults and keeps
 * overrides ergonomic via `Partial<AiState>`.
 *
 * @author Tomi-Tom
 */
import type { AiState } from '../../../gameplay/components/aiState';

export function makeAiState(overrides: Partial<AiState> = {}): AiState {
  return {
    state: 'idle',
    target: 0,
    targetEntity: null,
    timer: 5,
    stuckTimer: 0,
    wanderChangeTimer: 0,
    headYaw: 0,
    lookTimer: 0,
    lastX: 0,
    lastZ: 0,
    headPitch: 0,
    lookTarget: null,
    targetRy: 0,
    avoidSide: null,
    avoidTimer: 0,
    nearestPrey: null,
    nearestPredator: null,
    territoryIntruder: null,
    symbiosisTarget: null,
    symbiosisTimer: 0,
    flightTarget: { x: 0, y: 0, z: 0 },
    homeY: 0,
    orbitCenter: { x: 0, z: 0 },
    orbitRadius: 0,
    orbitAngle: 0,
    orbitDir: 1,
    chargeCooldown: 0,
    perchTimer: 0,
    fireballCooldown: 0,
    ...overrides,
  };
}
