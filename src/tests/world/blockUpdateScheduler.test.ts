/**
 * @file blockUpdateScheduler.test.ts
 * @description Tests block update priority order, per-tick budget, dedup, delays and coordinate clamping
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';

describe('BlockUpdateScheduler', () => {
  let scheduler: BlockUpdateScheduler;

  beforeEach(() => {
    scheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 512 });
  });

  it('schedules an update and processes it on flush', () => {
    const processed: Array<{ x: number; y: number; z: number }> = [];
    scheduler.schedule(10, 20, 30, 0);
    scheduler.flush((x, y, z) => {
      processed.push({ x, y, z });
    });
    expect(processed).toEqual([{ x: 10, y: 20, z: 30 }]);
  });

  it('processes higher priority updates first', () => {
    const order: number[] = [];
    scheduler.schedule(0, 0, 0, 10);
    scheduler.schedule(1, 1, 1, 1);
    scheduler.flush((x) => {
      order.push(x);
    });
    expect(order).toEqual([1, 0]);
  });

  it('respects maxUpdatesPerTick budget', () => {
    const smallScheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 2 });
    smallScheduler.schedule(0, 0, 0, 0);
    smallScheduler.schedule(1, 1, 1, 0);
    smallScheduler.schedule(2, 2, 2, 0);

    const processed: number[] = [];
    smallScheduler.flush((x) => {
      processed.push(x);
    });
    expect(processed).toHaveLength(2);

    const remaining: number[] = [];
    smallScheduler.flush((x) => {
      remaining.push(x);
    });
    expect(remaining).toHaveLength(1);
  });

  it('deduplicates same-position updates', () => {
    scheduler.schedule(5, 5, 5, 0);
    scheduler.schedule(5, 5, 5, 0);

    const processed: number[] = [];
    scheduler.flush(() => {
      processed.push(1);
    });
    expect(processed).toHaveLength(1);
  });

  it('handles delayed updates', () => {
    scheduler.scheduleDelayed(0, 0, 0, 0, 3);

    const tick1: number[] = [];
    scheduler.flush(() => {
      tick1.push(1);
    });
    expect(tick1).toHaveLength(0);

    scheduler.flush(() => {});
    scheduler.flush(() => {});

    const tick4: number[] = [];
    scheduler.flush(() => {
      tick4.push(1);
    });
    expect(tick4).toHaveLength(1);
  });

  it('clamps y to valid range', () => {
    scheduler.schedule(0, -1, 0, 0);
    scheduler.schedule(0, 64, 0, 0);

    const processed: number[] = [];
    scheduler.flush(() => {
      processed.push(1);
    });
    expect(processed).toHaveLength(0);
  });

  it('handles blocks at chunk boundaries correctly', () => {
    const coords: Array<{ x: number; y: number; z: number }> = [];
    scheduler.schedule(15, 10, 15, 0);
    scheduler.schedule(16, 10, 0, 0);
    scheduler.flush((x, y, z) => {
      coords.push({ x, y, z });
    });
    expect(coords).toHaveLength(2);
    expect(coords[0]).toEqual({ x: 15, y: 10, z: 15 });
    expect(coords[1]).toEqual({ x: 16, y: 10, z: 0 });
  });
});
