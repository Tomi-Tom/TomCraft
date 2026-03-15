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
  // Smoother curve: stays bright longer, transitions gradually
  const raw = cos * 0.5 + 0.5; // 0-1 range
  return Math.max(0, raw * raw * (3 - 2 * raw)); // smoothstep for gradual dusk/dawn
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
