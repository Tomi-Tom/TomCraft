/**
 * @file remeshQueue.test.ts
 * @description Covers deduplication, per-frame budget and nearest-first ordering of deferred remeshes
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  queueRemesh,
  flushRemeshQueue,
  clearRemeshQueue,
  pendingRemeshCount,
} from '../../world/meshing/remeshQueue';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { EventBus } from '../../core/events/eventBus';
import { Chunk } from '../../world/chunk/chunk';

function worldWith(coords: Array<[number, number]>): { cm: ChunkManager; bus: EventBus } {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  for (const [cx, cz] of coords) cm.set(cx, cz, new Chunk(cx, cz));
  return { cm, bus };
}

function meshedChunks(bus: EventBus): Array<string> {
  const seen: string[] = [];
  bus.on('ChunkMeshed', (d: { cx: number; cz: number }) => seen.push(`${d.cx},${d.cz}`));
  return seen;
}

beforeEach(() => {
  clearRemeshQueue();
});

describe('queueRemesh', () => {
  it('deduplicates repeated requests for the same chunk', () => {
    queueRemesh(1, 1);
    queueRemesh(1, 1);
    queueRemesh(1, 1);
    expect(pendingRemeshCount()).toBe(1);
  });

  it('keeps distinct chunks apart', () => {
    queueRemesh(0, 0);
    queueRemesh(0, 1);
    expect(pendingRemeshCount()).toBe(2);
  });
});

describe('flushRemeshQueue', () => {
  it('does nothing and costs nothing when the queue is empty', () => {
    const { cm, bus } = worldWith([]);
    expect(flushRemeshQueue(cm, bus, { cx: 0, cz: 0 })).toBe(0);
  });

  it('rebuilds at most the budget per call', () => {
    const { cm, bus } = worldWith([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ]);
    const seen = meshedChunks(bus);
    for (const [cx, cz] of [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ])
      queueRemesh(cx, cz);

    expect(flushRemeshQueue(cm, bus, { cx: 0, cz: 0 }, 2)).toBe(2);
    expect(seen.length).toBe(2);
    expect(pendingRemeshCount()).toBe(2);
  });

  it('drains across successive calls', () => {
    const { cm, bus } = worldWith([
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
    for (const [cx, cz] of [
      [0, 0],
      [1, 0],
      [2, 0],
    ])
      queueRemesh(cx, cz);

    flushRemeshQueue(cm, bus, { cx: 0, cz: 0 }, 2);
    flushRemeshQueue(cm, bus, { cx: 0, cz: 0 }, 2);

    expect(pendingRemeshCount()).toBe(0);
  });

  it('rebuilds nearest to the player first', () => {
    const { cm, bus } = worldWith([
      [0, 0],
      [5, 0],
      [9, 0],
    ]);
    const seen = meshedChunks(bus);
    queueRemesh(9, 0);
    queueRemesh(0, 0);
    queueRemesh(5, 0);

    flushRemeshQueue(cm, bus, { cx: 0, cz: 0 }, 3);

    expect(seen).toEqual(['0,0', '5,0', '9,0']);
  });

  it('skips chunks that were unloaded while queued', () => {
    const { cm, bus } = worldWith([[0, 0]]);
    const seen = meshedChunks(bus);
    queueRemesh(0, 0);
    queueRemesh(42, 42); // never loaded

    flushRemeshQueue(cm, bus, { cx: 0, cz: 0 }, 5);

    expect(seen).toEqual(['0,0']);
    expect(pendingRemeshCount()).toBe(0);
  });
});

describe('clearRemeshQueue', () => {
  it('drops everything pending', () => {
    queueRemesh(1, 2);
    queueRemesh(3, 4);
    clearRemeshQueue();
    expect(pendingRemeshCount()).toBe(0);
  });
});
