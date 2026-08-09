/**
 * @file blockEventsRemesh.test.ts
 * @description Pins the wiring, not the queue: editing a block on a chunk border must remesh the
 * edited chunk now and defer the neighbouring seam onto the frame-budgeted queue
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { EcsWorld } from '../../core/ecs/world';
import { Chunk } from '../../world/chunk/chunk';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';
import { registerBlockEvents, flushBlockUpdates } from '../../world/blockEvents';
import {
  clearRemeshQueue,
  flushRemeshQueue,
  pendingRemeshCount,
} from '../../world/meshing/remeshQueue';
import { CHUNK_WIDTH } from '../../core/utils/constants';

/** Chunk (0,0) and its +X neighbour, both loaded. */
function world(): { cm: ChunkManager; bus: EventBus; seen: string[] } {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));
  cm.set(1, 0, new Chunk(1, 0));

  const ecs = new EcsWorld();
  const scheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 64 });
  registerBlockEvents(ecs, cm, bus, scheduler);

  const seen: string[] = [];
  bus.on('ChunkMeshed', (d: { cx: number; cz: number }) => seen.push(`${d.cx},${d.cz}`));
  return { cm, bus, seen };
}

/**
 * Break a non-gravity block on the +X border of chunk (0,0). STONE is used on
 * purpose: sand or gravel would drag applyGravityBlocks in and emit extra
 * ChunkMeshed events for the edited chunk.
 */
function breakBorderBlock(cm: ChunkManager, bus: EventBus): void {
  const lx = CHUNK_WIDTH - 1;
  const chunk = cm.get(0, 0);
  chunk?.setBlock(lx, 40, 8, BlockType.STONE);
  chunk?.setBlock(lx, 40, 8, BlockType.AIR);
  bus.emit('BlockBroken', { x: lx, y: 40, z: 8, blockType: BlockType.STONE });
  flushBlockUpdates();
}

beforeEach(() => {
  clearRemeshQueue();
});

describe('blockEvents remesh wiring', () => {
  it('remeshes only the edited chunk synchronously', () => {
    const { cm, bus, seen } = world();

    breakBorderBlock(cm, bus);

    // Distinct keys, not the raw count: several paths may remesh the edited
    // chunk more than once, but no other chunk may appear.
    expect(new Set(seen)).toEqual(new Set(['0,0']));
  });

  it('defers the bordering chunk onto the remesh queue rather than rebuilding it inline', () => {
    const { cm, bus } = world();

    breakBorderBlock(cm, bus);

    // This is what breaks if someone inlines remeshChunkAt again: the neighbour
    // would be rebuilt on the spot and nothing would ever be queued.
    expect(pendingRemeshCount()).toBe(1);
  });

  it('rebuilds the deferred neighbour once the queue is flushed', () => {
    const { cm, bus, seen } = world();

    breakBorderBlock(cm, bus);
    expect(seen).not.toContain('1,0');

    const flushed = flushRemeshQueue(cm, bus, { cx: 0, cz: 0 });

    expect(flushed).toBe(1);
    expect(seen).toContain('1,0');
    expect(pendingRemeshCount()).toBe(0);
  });

  it('queues nothing when the edit is away from every chunk border', () => {
    const { cm, bus, seen } = world();
    const chunk = cm.get(0, 0);
    chunk?.setBlock(8, 40, 8, BlockType.AIR);

    bus.emit('BlockBroken', { x: 8, y: 40, z: 8, blockType: BlockType.STONE });
    flushBlockUpdates();

    expect(new Set(seen)).toEqual(new Set(['0,0']));
    expect(pendingRemeshCount()).toBe(0);
  });
});
