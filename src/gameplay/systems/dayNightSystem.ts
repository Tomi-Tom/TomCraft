import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import { DAY_CYCLE_DURATION } from '../../core/utils/constants';
import { setIsNight } from './spawnSystem';

let gameTime = 0;
let previousPhase: 'day' | 'night' = 'day';

export function getGameTime(): number {
  return gameTime;
}

export function setGameTime(t: number): void {
  gameTime = t % 1;
}

export function getDaylightFactor(): number {
  const cos = Math.cos(gameTime * Math.PI * 2);
  return Math.max(0, cos * 0.55 + 0.55);
}

export function getIsNight(): boolean {
  return gameTime > 0.26 && gameTime < 0.74;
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
