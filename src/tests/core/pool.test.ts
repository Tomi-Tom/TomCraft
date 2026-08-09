/**
 * Phase 3.2.5 — covers ObjectPool, which had 0% test coverage despite
 * being on multiple hot allocation paths (mesh buffers, particle slots,
 * vector math).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi } from 'vitest';
import { ObjectPool } from '../../core/utils/pool';

interface Vec {
  x: number;
  y: number;
}
const factory = (): Vec => ({ x: 0, y: 0 });
const reset = (v: Vec): void => {
  v.x = 0;
  v.y = 0;
};

describe('ObjectPool', () => {
  it('acquire creates a new instance when the pool is empty', () => {
    const fn = vi.fn(factory);
    const pool = new ObjectPool<Vec>(fn, reset);
    expect(pool.available).toBe(0);
    pool.acquire();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('preallocate fills the pool at construction', () => {
    const fn = vi.fn(factory);
    const pool = new ObjectPool<Vec>(fn, reset, 5);
    expect(pool.available).toBe(5);
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it('acquire reuses a pooled instance instead of calling factory', () => {
    const fn = vi.fn(factory);
    const pool = new ObjectPool<Vec>(fn, reset, 1);
    fn.mockClear();
    const v = pool.acquire();
    expect(fn).not.toHaveBeenCalled();
    expect(v).toBeDefined();
  });

  it('release runs the reset function on the returned instance', () => {
    const resetFn = vi.fn(reset);
    const pool = new ObjectPool<Vec>(factory, resetFn);
    const v = pool.acquire();
    v.x = 42;
    pool.release(v);
    expect(resetFn).toHaveBeenCalledWith(v);
    expect(v.x).toBe(0);
  });

  it('release pushes the instance back to the free list', () => {
    const pool = new ObjectPool<Vec>(factory, reset);
    const v = pool.acquire();
    expect(pool.available).toBe(0);
    pool.release(v);
    expect(pool.available).toBe(1);
  });

  it('round-trips n acquires + releases without growing factory calls', () => {
    const fn = vi.fn(factory);
    const pool = new ObjectPool<Vec>(fn, reset, 4);
    fn.mockClear();
    const acquired: Vec[] = [];
    for (let i = 0; i < 4; i++) acquired.push(pool.acquire());
    for (const v of acquired) pool.release(v);
    for (let i = 0; i < 4; i++) pool.acquire();
    expect(fn).toHaveBeenCalledTimes(0); // still under preallocation
  });

  it('inflight tracks acquired-but-not-released count', () => {
    const pool = new ObjectPool<Vec>(factory, reset);
    expect(pool.inflight).toBe(0);
    const a = pool.acquire();
    const b = pool.acquire();
    expect(pool.inflight).toBe(2);
    pool.release(a);
    expect(pool.inflight).toBe(1);
    pool.release(b);
    expect(pool.inflight).toBe(0);
  });

  it('peak captures the highest concurrent inflight', () => {
    const pool = new ObjectPool<Vec>(factory, reset);
    const acquired: Vec[] = [];
    for (let i = 0; i < 5; i++) acquired.push(pool.acquire());
    for (const v of acquired) pool.release(v);
    pool.acquire();
    expect(pool.peak).toBe(5);
  });

  it('resetMetrics clears inflight + peak counters', () => {
    const pool = new ObjectPool<Vec>(factory, reset);
    pool.acquire();
    pool.acquire();
    pool.resetMetrics();
    expect(pool.inflight).toBe(0);
    expect(pool.peak).toBe(0);
  });

  it('clear drops the free list but leaves inflight alone', () => {
    const pool = new ObjectPool<Vec>(factory, reset, 3);
    const a = pool.acquire();
    expect(pool.available).toBe(2);
    pool.clear();
    expect(pool.available).toBe(0);
    pool.release(a);
    expect(pool.available).toBe(1);
  });

  it('release on a fresh pool with no acquire is forgiving (no underflow)', () => {
    const pool = new ObjectPool<Vec>(factory, reset);
    pool.release({ x: 0, y: 0 });
    expect(pool.inflight).toBe(0);
    expect(pool.available).toBe(1);
  });
});
