/**
 * @file dayNightSystem.ts
 * @description Day/night clock: time advance, smoothstep daylight factor, and phase change events
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import { DAY_CYCLE_DURATION } from '../../core/utils/constants';
import { setIsNight } from './spawnSystem';

let gameTime = 0.11; // start at midday
let previousPhase: 'day' | 'night' = 'day';

export function getGameTime(): number {
  return gameTime;
}

export function setGameTime(t: number): void {
  gameTime = t % 1;
}

export function getDaylightFactor(): number {
  const t = gameTime;
  // Day plateau: 0.0–0.22 and 0.78–1.0
  if (t <= 0.22 || t >= 0.78) return 1;
  // Night plateau: 0.28–0.72
  if (t >= 0.28 && t <= 0.72) return 0;
  // Sunset transition: 0.22–0.28 (daylight 1→0)
  if (t < 0.28) return 1 - smoothstep((t - 0.22) / 0.06);
  // Sunrise transition: 0.72–0.78 (daylight 0→1)
  return smoothstep((t - 0.72) / 0.06);
}

function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

export function getIsNight(): boolean {
  return gameTime > 0.28 && gameTime < 0.72;
}

export function createDayNightSystem(bus: EventBus): System {
  return {
    name: 'dayNight',
    update(dt: number): void {
      advanceTime(dt);
      updatePhase(bus);
    },
  };
}

function advanceTime(dt: number): void {
  gameTime = (gameTime + dt / DAY_CYCLE_DURATION) % 1;
}

function updatePhase(bus: EventBus): void {
  const night = getIsNight();
  const currentPhase = night ? 'night' : 'day';

  setIsNight(night);

  if (currentPhase !== previousPhase) {
    previousPhase = currentPhase;
    bus.emit('DayPhaseChanged', {
      phase: currentPhase,
      daylight: getDaylightFactor(),
    });
  }
}
