/**
 * Phase 7.A — coverage for src/world/fluid/fluidTickQueue.ts.
 *
 * The queue holds pending fluid updates with countdown timers. Each
 * tick decrements every entry; entries that hit 0 are dispatched to
 * processBlock (capped at MAX_UPDATES_PER_TICK = 256, the rest are
 * re-scheduled at delay=1 for the next tick).
 *
 * The module owns module-level state (pending[], scheduled<Set>), so
 * tests use vi.resetModules + dynamic import to start each test from
 * a clean queue.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';

// scheduleNeighborFluidUpdates / onBlockChangedForFluids /
// scheduleChunkFluidUpdates all touch the world via getWorldBlock; we
// don't need them here. tickFluidQueue + scheduleFluidUpdate are
// chunk-manager-independent.

beforeEach(() => {
  vi.resetModules();
});

async function load() {
  return await import('../../world/fluid/fluidTickQueue');
}

const dummyCm = {} as Parameters<Awaited<ReturnType<typeof load>>['tickFluidQueue']>[0];

describe('scheduleFluidUpdate + tickFluidQueue countdown', () => {
  it('an update with delay=1 fires on the very next tick', async () => {
    const { scheduleFluidUpdate, tickFluidQueue } = await load();
    const process = vi.fn();
    scheduleFluidUpdate(0, 0, 0, 1);
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).toHaveBeenCalledTimes(1);
    expect(process).toHaveBeenCalledWith(dummyCm, expect.anything(), 0, 0, 0);
  });

  it('an update with delay=3 fires only on the third tick', async () => {
    const { scheduleFluidUpdate, tickFluidQueue } = await load();
    const process = vi.fn();
    scheduleFluidUpdate(0, 0, 0, 3);
    tickFluidQueue(dummyCm, new EventBus(), process);
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).not.toHaveBeenCalled();
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).toHaveBeenCalledTimes(1);
  });

  it('scheduling the same coord twice is a no-op (dedup)', async () => {
    const { scheduleFluidUpdate, tickFluidQueue } = await load();
    const process = vi.fn();
    scheduleFluidUpdate(5, 5, 5, 1);
    scheduleFluidUpdate(5, 5, 5, 1);
    scheduleFluidUpdate(5, 5, 5, 1);
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).toHaveBeenCalledTimes(1);
  });

  it('different coords are not deduped together', async () => {
    const { scheduleFluidUpdate, tickFluidQueue } = await load();
    const process = vi.fn();
    scheduleFluidUpdate(0, 0, 0, 1);
    scheduleFluidUpdate(0, 0, 1, 1);
    scheduleFluidUpdate(1, 0, 0, 1);
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).toHaveBeenCalledTimes(3);
  });

  it('after firing, the same coord can be re-scheduled', async () => {
    const { scheduleFluidUpdate, tickFluidQueue } = await load();
    const process = vi.fn();
    scheduleFluidUpdate(0, 0, 0, 1);
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).toHaveBeenCalledTimes(1);

    scheduleFluidUpdate(0, 0, 0, 1);
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).toHaveBeenCalledTimes(2);
  });
});

describe('tickFluidQueue empty / no-op paths', () => {
  it('does nothing when the queue is empty', async () => {
    const { tickFluidQueue } = await load();
    const process = vi.fn();
    expect(() => tickFluidQueue(dummyCm, new EventBus(), process)).not.toThrow();
    expect(process).not.toHaveBeenCalled();
  });

  it('returns early when no entry is ready this tick (all delays > 1)', async () => {
    const { scheduleFluidUpdate, tickFluidQueue } = await load();
    const process = vi.fn();
    scheduleFluidUpdate(0, 0, 0, 5);
    scheduleFluidUpdate(1, 0, 0, 5);
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).not.toHaveBeenCalled();
  });
});

describe('MAX_UPDATES_PER_TICK = 256 — overflow re-scheduling', () => {
  it('processes only 256 ready updates and re-schedules the rest at delay=1', async () => {
    const { scheduleFluidUpdate, tickFluidQueue } = await load();
    const process = vi.fn();
    // Schedule 300 ready updates (delay=1).
    for (let i = 0; i < 300; i++) scheduleFluidUpdate(i, 0, 0, 1);
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).toHaveBeenCalledTimes(256);
    // The other 44 must be queued for the next tick at delay=1.
    process.mockClear();
    tickFluidQueue(dummyCm, new EventBus(), process);
    expect(process).toHaveBeenCalledTimes(44);
  });
});
