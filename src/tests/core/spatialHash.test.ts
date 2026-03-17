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
});
