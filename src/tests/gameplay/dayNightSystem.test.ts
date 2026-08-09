/**
 * Phase 7.A — coverage for src/gameplay/systems/dayNightSystem.ts.
 *
 * The module owns module-level state (gameTime starts at 0.11,
 * previousPhase). Tests use vi.resetModules + dynamic import so each
 * test sees a fresh state. spawnSystem is mocked to avoid pulling in
 * the full ECS stack — we just spy on setIsNight calls.
 *
 * What we pin:
 *   - getGameTime / setGameTime contract (modulo wrap)
 *   - update(dt) advances gameTime by dt / DAY_CYCLE_DURATION
 *   - one full cycle takes exactly DAY_CYCLE_DURATION seconds (600s)
 *   - getIsNight() reflects the gameTime window (0.28, 0.72)
 *   - getDaylightFactor() plateau values (1 at noon, 0 at midnight)
 *   - daylight transitions are monotonic during sunrise/sunset
 *   - DayPhaseChanged event fires only on phase boundary crossings
 *   - setIsNight is called every tick with the current night flag
 *   - determinism: same dt sequence → same gameTime
 *   - wrap-around past 1.0 returns to [0, 1)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DAY_CYCLE_DURATION } from '../../core/utils/constants';
import { EventBus } from '../../core/events/eventBus';

const setIsNightMock = vi.fn();

vi.mock('../../gameplay/systems/spawnSystem', () => ({
  setIsNight: setIsNightMock,
}));

beforeEach(() => {
  vi.resetModules();
  setIsNightMock.mockReset();
});

async function load() {
  return await import('../../gameplay/systems/dayNightSystem');
}

describe('dayNightSystem — getGameTime / setGameTime', () => {
  it('starts at the midday seed value (0.11)', async () => {
    const { getGameTime } = await load();
    expect(getGameTime()).toBeCloseTo(0.11, 6);
  });

  it('setGameTime stores the value modulo 1', async () => {
    const { setGameTime, getGameTime } = await load();
    setGameTime(0.4);
    expect(getGameTime()).toBeCloseTo(0.4, 6);
    setGameTime(2.25);
    expect(getGameTime()).toBeCloseTo(0.25, 6);
  });
});

describe('dayNightSystem — update advances gameTime by dt / DAY_CYCLE_DURATION', () => {
  it('advancing one full DAY_CYCLE_DURATION returns to the starting time (wrap)', async () => {
    const { createDayNightSystem, getGameTime, setGameTime } = await load();
    const bus = new EventBus();
    const sys = createDayNightSystem(bus);
    setGameTime(0);
    // Advance exactly one full cycle in one tick.
    sys.update(DAY_CYCLE_DURATION);
    // (0 + 600/600) % 1 === 0
    expect(getGameTime()).toBeCloseTo(0, 6);
  });

  it('advancing half the cycle puts gameTime at 0.5 (deep night)', async () => {
    const { createDayNightSystem, getGameTime, setGameTime, getIsNight } = await load();
    const bus = new EventBus();
    const sys = createDayNightSystem(bus);
    setGameTime(0);
    sys.update(DAY_CYCLE_DURATION / 2);
    expect(getGameTime()).toBeCloseTo(0.5, 6);
    expect(getIsNight()).toBe(true);
  });

  it('many small dt ticks accumulate to the same time as one big tick (determinism)', async () => {
    const a = await load();
    a.setGameTime(0);
    const sysA = a.createDayNightSystem(new EventBus());
    const stepCount = 1000;
    const stepDt = DAY_CYCLE_DURATION / 4 / stepCount;
    for (let i = 0; i < stepCount; i++) sysA.update(stepDt);
    const accumulated = a.getGameTime();

    vi.resetModules();
    setIsNightMock.mockReset();
    const b = await load();
    b.setGameTime(0);
    const sysB = b.createDayNightSystem(new EventBus());
    sysB.update(DAY_CYCLE_DURATION / 4);
    expect(accumulated).toBeCloseTo(b.getGameTime(), 6);
    expect(accumulated).toBeCloseTo(0.25, 6);
  });
});

describe('dayNightSystem — getIsNight window', () => {
  it('is false at noon-ish (gameTime = 0.0, 0.1, 0.2)', async () => {
    const { setGameTime, getIsNight } = await load();
    for (const t of [0.0, 0.1, 0.2, 0.27, 0.79, 0.95]) {
      setGameTime(t);
      expect(getIsNight()).toBe(false);
    }
  });

  it('is true between 0.28 and 0.72 (night window)', async () => {
    const { setGameTime, getIsNight } = await load();
    for (const t of [0.3, 0.4, 0.5, 0.6, 0.71]) {
      setGameTime(t);
      expect(getIsNight()).toBe(true);
    }
  });

  it('is false exactly on the night-window edges (0.28 and 0.72)', async () => {
    const { setGameTime, getIsNight } = await load();
    setGameTime(0.28);
    expect(getIsNight()).toBe(false);
    setGameTime(0.72);
    expect(getIsNight()).toBe(false);
  });
});

describe('dayNightSystem — getDaylightFactor plateaus and transitions', () => {
  it('returns 1 on the day plateau (t in [0, 0.22] and [0.78, 1])', async () => {
    const { setGameTime, getDaylightFactor } = await load();
    for (const t of [0.0, 0.1, 0.22, 0.78, 0.9, 0.999]) {
      setGameTime(t);
      expect(getDaylightFactor()).toBe(1);
    }
  });

  it('returns 0 on the night plateau (t in [0.28, 0.72])', async () => {
    const { setGameTime, getDaylightFactor } = await load();
    for (const t of [0.28, 0.4, 0.5, 0.6, 0.72]) {
      setGameTime(t);
      expect(getDaylightFactor()).toBe(0);
    }
  });

  it('sunset transition (0.22 → 0.28) is monotonically decreasing 1 → 0', async () => {
    const { setGameTime, getDaylightFactor } = await load();
    let prev = Number.POSITIVE_INFINITY;
    for (let i = 0; i <= 10; i++) {
      const t = 0.22 + (0.06 * i) / 10;
      setGameTime(t);
      const v = getDaylightFactor();
      expect(v).toBeLessThanOrEqual(prev + 1e-9);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      prev = v;
    }
  });

  it('sunrise transition (0.72 → 0.78) is monotonically increasing 0 → 1', async () => {
    const { setGameTime, getDaylightFactor } = await load();
    let prev = Number.NEGATIVE_INFINITY;
    for (let i = 0; i <= 10; i++) {
      const t = 0.72 + (0.06 * i) / 10;
      setGameTime(t);
      const v = getDaylightFactor();
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      prev = v;
    }
  });
});

describe('dayNightSystem — DayPhaseChanged event + setIsNight side effect', () => {
  it('emits DayPhaseChanged exactly once when crossing day → night', async () => {
    const { createDayNightSystem, setGameTime } = await load();
    const bus = new EventBus();
    const events: Array<{ phase: 'day' | 'night'; daylight: number }> = [];
    bus.on<{ phase: 'day' | 'night'; daylight: number }>('DayPhaseChanged', (d) => {
      events.push(d);
    });
    const sys = createDayNightSystem(bus);

    // Start just before the night boundary — first tick crosses into night.
    setGameTime(0.27);
    sys.update(DAY_CYCLE_DURATION * 0.02); // +0.02 → t = 0.29 (night)
    sys.update(DAY_CYCLE_DURATION * 0.05); // +0.05 → t = 0.34 (still night)

    expect(events.length).toBe(1);
    expect(events[0]?.phase).toBe('night');
  });

  it('does NOT emit when staying in the same phase across ticks', async () => {
    const { createDayNightSystem, setGameTime } = await load();
    const bus = new EventBus();
    const events: unknown[] = [];
    bus.on('DayPhaseChanged', (d) => {
      events.push(d);
    });
    const sys = createDayNightSystem(bus);

    // Stay solidly in the day plateau.
    setGameTime(0.05);
    sys.update(DAY_CYCLE_DURATION * 0.01);
    sys.update(DAY_CYCLE_DURATION * 0.02);
    sys.update(DAY_CYCLE_DURATION * 0.03);

    expect(events.length).toBe(0);
  });

  it('calls setIsNight on every update tick with the current night flag', async () => {
    const { createDayNightSystem, setGameTime } = await load();
    const bus = new EventBus();
    const sys = createDayNightSystem(bus);

    setGameTime(0.05); // day
    sys.update(0.001);
    expect(setIsNightMock).toHaveBeenLastCalledWith(false);

    setGameTime(0.5); // night
    sys.update(0.001);
    expect(setIsNightMock).toHaveBeenLastCalledWith(true);

    expect(setIsNightMock.mock.calls.length).toBe(2);
  });
});
