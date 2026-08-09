/**
 * @file spatialHash.test.ts
 * @description Tests SpatialHash insert/query/update/clear and queryRadius disk filtering
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { SpatialHash } from '../../core/utils/spatialHash';

describe('SpatialHash', () => {
  let grid: SpatialHash<number>;

  beforeEach(() => {
    grid = new SpatialHash<number>(16);
  });

  it('inserts and queries entities', () => {
    grid.insert(1, 10, 0, 10);
    const result = grid.query(5, 0, 5, 20);
    expect(result).toContain(1);
  });

  it('returns empty for empty region', () => {
    grid.insert(1, 100, 0, 100);
    const result = grid.query(0, 0, 0, 10);
    expect(result).not.toContain(1);
  });

  it('handles multiple entities in same cell', () => {
    grid.insert(1, 5, 0, 5);
    grid.insert(2, 7, 0, 7);
    const result = grid.query(0, 0, 0, 16);
    expect(result).toContain(1);
    expect(result).toContain(2);
  });

  it('clear removes all entities', () => {
    grid.insert(1, 5, 0, 5);
    grid.clear();
    const result = grid.query(0, 0, 0, 16);
    expect(result).toHaveLength(0);
  });

  it('queries correct radius', () => {
    grid.insert(1, 0, 0, 0);
    grid.insert(2, 50, 0, 50);
    const nearby = grid.query(0, 0, 0, 20);
    expect(nearby).toContain(1);
    expect(nearby).not.toContain(2);
  });

  it('update moves entity to new cell', () => {
    grid.insert(1, 5, 0, 5);
    grid.update(1, 5, 0, 5, 100, 0, 100);
    const oldCell = grid.query(0, 0, 0, 16);
    expect(oldCell).not.toContain(1);
    const newCell = grid.query(95, 0, 95, 16);
    expect(newCell).toContain(1);
  });

  // Phase 3.2.4 — strict disk filter via callback
  describe('queryRadius', () => {
    const positions = new Map<number, { x: number; z: number }>();
    const getPos = (id: number): { x: number; z: number } | null => positions.get(id) ?? null;

    beforeEach(() => {
      positions.clear();
    });

    it('rejects an entity inside the broad-phase square but outside the disk', () => {
      // Cell size = 16. Insert at (15, 15) — broad-phase will return it for
      // a query centred at (0,0) with radius 16, but the true distance is
      // sqrt(15² + 15²) ≈ 21.2 > 16 so the disk filter must reject.
      grid.insert(1, 15, 0, 15);
      positions.set(1, { x: 15, z: 15 });
      expect(grid.query(0, 0, 0, 16)).toContain(1);
      expect(grid.queryRadius(0, 0, 0, 16, getPos)).not.toContain(1);
    });

    it('keeps entities strictly inside the disk', () => {
      grid.insert(1, 5, 0, 5);
      positions.set(1, { x: 5, z: 5 });
      expect(grid.queryRadius(0, 0, 0, 10, getPos)).toContain(1);
    });

    it('skips candidates whose getPos returns null (despawned)', () => {
      grid.insert(1, 5, 0, 5);
      // No entry in positions map → getPos returns null
      expect(grid.queryRadius(0, 0, 0, 10, getPos)).not.toContain(1);
    });

    it('handles the entity at exactly radius (inclusive)', () => {
      grid.insert(1, 10, 0, 0);
      positions.set(1, { x: 10, z: 0 });
      expect(grid.queryRadius(0, 0, 0, 10, getPos)).toContain(1);
    });
  });
});
