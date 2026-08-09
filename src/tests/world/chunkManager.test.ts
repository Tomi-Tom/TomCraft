/**
 * Phase 7.A — coverage for src/world/chunk/chunkManager.ts.
 *
 * The map of (cx, cz) → Chunk that backs the entire world. Tests pin:
 *   - storage / lookup keyed correctly (negative coords don't collide)
 *   - set() emits the ChunkLoaded event
 *   - dirtyChunks filters by Chunk.isDirty
 *   - spiralOrder produces every coordinate inside the radius exactly
 *     once, starting at the centre and expanding outward (the iteration
 *     order matters for chunk-load priority near the player)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { Chunk } from '../../world/chunk/chunk';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { DimensionId } from '../../world/dimension/dimensionId';

function makeBus() {
  return new EventBus();
}

describe('storage and lookup', () => {
  it('returns undefined for unknown coords', () => {
    const cm = new ChunkManager(makeBus());
    expect(cm.get(0, 0)).toBeUndefined();
    expect(cm.has(0, 0)).toBe(false);
  });

  it('set + get round-trips a chunk at the right coords', () => {
    const cm = new ChunkManager(makeBus());
    const c = new Chunk(3, -5);
    cm.set(3, -5, c);
    expect(cm.get(3, -5)).toBe(c);
    expect(cm.has(3, -5)).toBe(true);
  });

  it('negative and positive coords with the same magnitude are distinct keys', () => {
    const cm = new ChunkManager(makeBus());
    const a = new Chunk(1, 1);
    const b = new Chunk(-1, -1);
    cm.set(1, 1, a);
    cm.set(-1, -1, b);
    expect(cm.get(1, 1)).toBe(a);
    expect(cm.get(-1, -1)).toBe(b);
    expect(cm.size).toBe(2);
  });

  it('remove() returns true on hit, false on miss; size shrinks', () => {
    const cm = new ChunkManager(makeBus());
    cm.set(0, 0, new Chunk(0, 0));
    expect(cm.size).toBe(1);
    expect(cm.remove(0, 0)).toBe(true);
    expect(cm.size).toBe(0);
    expect(cm.remove(0, 0)).toBe(false);
  });

  it('clear() drops every chunk', () => {
    const cm = new ChunkManager(makeBus());
    cm.set(0, 0, new Chunk(0, 0));
    cm.set(1, 1, new Chunk(1, 1));
    cm.clear();
    expect(cm.size).toBe(0);
  });

  it('allChunks iterates every stored chunk', () => {
    const cm = new ChunkManager(makeBus());
    const a = new Chunk(0, 0),
      b = new Chunk(1, 0);
    cm.set(0, 0, a);
    cm.set(1, 0, b);
    expect(new Set(cm.allChunks())).toEqual(new Set([a, b]));
  });
});

describe('events', () => {
  it('set() emits ChunkLoaded with cx, cz, chunk, dimension', () => {
    const bus = makeBus();
    const handler = vi.fn();
    bus.on('ChunkLoaded', handler);
    const cm = new ChunkManager(bus);
    const c = new Chunk(7, 8);
    cm.set(7, 8, c);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({
      cx: 7,
      cz: 8,
      chunk: c,
      dimension: DimensionId.OVERWORLD,
    });
  });
});

describe('dirtyChunks', () => {
  it('filters to only the dirty chunks', () => {
    const cm = new ChunkManager(makeBus());
    const clean = new Chunk(0, 0);
    const dirty = new Chunk(1, 0);
    cm.set(0, 0, clean);
    cm.set(1, 0, dirty);
    clean.clearDirty();
    dirty.markDirty();
    expect(cm.dirtyChunks()).toEqual([dirty]);
  });

  it('returns an empty list when nothing is dirty', () => {
    const cm = new ChunkManager(makeBus());
    const c = new Chunk(0, 0);
    cm.set(0, 0, c);
    c.clearDirty();
    expect(cm.dirtyChunks()).toEqual([]);
  });
});

describe('spiralOrder', () => {
  it('radius 0 returns just the centre', () => {
    const cm = new ChunkManager(makeBus());
    expect(cm.spiralOrder(2, 3, 0)).toEqual([[2, 3]]);
  });

  it('radius 1 returns 9 coords (3×3) — centre + 8 neighbours', () => {
    const cm = new ChunkManager(makeBus());
    const coords = cm.spiralOrder(0, 0, 1);
    expect(coords.length).toBe(9);
    // every (dx, dz) in [-1..1]² should appear exactly once
    const set = new Set(coords.map(([x, z]) => `${x},${z}`));
    expect(set.size).toBe(9);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        expect(set.has(`${dx},${dz}`)).toBe(true);
      }
    }
  });

  it('radius r returns (2r+1)² coords with no duplicates', () => {
    const cm = new ChunkManager(makeBus());
    for (const r of [2, 3, 5]) {
      const coords = cm.spiralOrder(10, -10, r);
      expect(coords.length).toBe((2 * r + 1) ** 2);
      expect(new Set(coords.map(([x, z]) => `${x},${z}`)).size).toBe(coords.length);
    }
  });

  it('starts at the centre (chunk-load priority near player)', () => {
    const cm = new ChunkManager(makeBus());
    const coords = cm.spiralOrder(5, 5, 3);
    expect(coords[0]).toEqual([5, 5]);
  });
});
