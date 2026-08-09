/**
 * Phase 7.A — coverage for src/world/block/tileEntity.ts.
 *
 * Module-level Map keyed by world coordinates. Tests use clearAllTiles
 * in beforeEach to keep the global store quarantined per test.
 *
 * The serialize/deserialize pair backs IndexedDB chunk persistence, so
 * round-tripping a chest (with null + non-null slots) is a non-trivial
 * invariant — JSON.stringify silently drops `undefined` but keeps
 * `null`, which is exactly what we want here.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  getTile,
  setTile,
  removeTile,
  createChest,
  createFurnace,
  createSpawner,
  createSign,
  createRepeater,
  createComparator,
  createDispenser,
  serializeTiles,
  deserializeTiles,
  clearAllTiles,
} from '../../world/block/tileEntity';

beforeEach(() => clearAllTiles());

describe('tile factories produce the expected default shapes', () => {
  it('createChest → 27 null slots', () => {
    const c = createChest();
    expect(c.kind).toBe('chest');
    expect(c.items.length).toBe(27);
    expect(c.items.every((s) => s === null)).toBe(true);
  });

  it('createFurnace → empty IO + zeroed timers', () => {
    const f = createFurnace();
    expect(f.kind).toBe('furnace');
    expect(f.input).toBeNull();
    expect(f.fuel).toBeNull();
    expect(f.output).toBeNull();
    expect(f.fuelTime).toBe(0);
    expect(f.cookTime).toBe(0);
    expect(f.maxFuelTime).toBe(0);
  });

  it('createSpawner stores mobType + non-zero cooldown', () => {
    const s = createSpawner('zombie');
    expect(s.mobType).toBe('zombie');
    expect(s.cooldown).toBeGreaterThan(0);
  });

  it('createSign → 4 empty lines', () => {
    expect(createSign().lines).toEqual(['', '', '', '']);
  });

  it('createRepeater defaults to delay 1, unlocked', () => {
    expect(createRepeater()).toEqual({ kind: 'repeater', delay: 1, locked: false });
  });

  it('createComparator defaults to compare mode', () => {
    expect(createComparator().mode).toBe('compare');
  });

  it('createDispenser → 9 null slots', () => {
    const d = createDispenser();
    expect(d.items.length).toBe(9);
  });
});

describe('get / set / remove', () => {
  it('setTile stores, getTile retrieves at the same coords', () => {
    setTile(10, 64, -5, createChest());
    const t = getTile(10, 64, -5);
    expect(t?.kind).toBe('chest');
  });

  it('getTile returns undefined for unset coords', () => {
    expect(getTile(0, 0, 0)).toBeUndefined();
  });

  it('removeTile returns the removed data and the coord becomes empty', () => {
    setTile(1, 2, 3, createSign());
    const removed = removeTile(1, 2, 3);
    expect(removed?.kind).toBe('sign');
    expect(getTile(1, 2, 3)).toBeUndefined();
  });

  it('removeTile on empty coord returns undefined (no throw)', () => {
    expect(removeTile(99, 99, 99)).toBeUndefined();
  });

  it('overwriting a tile replaces it (last write wins)', () => {
    setTile(0, 0, 0, createChest());
    setTile(0, 0, 0, createSign());
    expect(getTile(0, 0, 0)?.kind).toBe('sign');
  });

  it('coordinate keys are exact — (1,0,0) and (0,1,0) are distinct', () => {
    setTile(1, 0, 0, createChest());
    expect(getTile(0, 1, 0)).toBeUndefined();
  });
});

describe('serialize / deserialize', () => {
  it('round-trips a chest with mixed null and non-null slots', () => {
    const c = createChest();
    c.items[5] = { type: 1, count: 3 };
    setTile(0, 64, 0, c);

    const json = serializeTiles(0, 0, 16, 16);
    clearAllTiles();
    expect(getTile(0, 64, 0)).toBeUndefined();

    deserializeTiles(json);
    const restored = getTile(0, 64, 0);
    expect(restored?.kind).toBe('chest');
    if (restored?.kind !== 'chest') return;
    expect(restored.items[5]).toEqual({ type: 1, count: 3 });
    expect(restored.items[0]).toBeNull();
  });

  it('serializeTiles only emits tiles inside the chunk bounds', () => {
    setTile(2, 0, 2, createChest()); // inside [0..16) × [0..16)
    setTile(20, 0, 20, createSign()); // outside
    const json = serializeTiles(0, 0, 16, 16);
    const parsed = JSON.parse(json) as { entries: Array<{ key: string }> };
    expect(parsed.entries.length).toBe(1);
    expect(parsed.entries[0].key).toBe('2,0,2');
  });

  it('serializeTiles handles empty chunks (returns valid empty payload)', () => {
    const json = serializeTiles(0, 0, 16, 16);
    expect(JSON.parse(json)).toEqual({ entries: [] });
  });
});

describe('clearAllTiles', () => {
  it('drops every tile across all coords', () => {
    setTile(0, 0, 0, createChest());
    setTile(1, 1, 1, createSign());
    clearAllTiles();
    expect(getTile(0, 0, 0)).toBeUndefined();
    expect(getTile(1, 1, 1)).toBeUndefined();
  });
});
