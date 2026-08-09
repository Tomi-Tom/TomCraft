/**
 * Generic object pool — Phase 3.2.5 covered with tests.
 *
 * Backs hot-allocation paths (mesh buffers, vector math, particle slots)
 * with a free list of pre-constructed instances. acquire() reuses or
 * creates; release() resets and returns to the pool. inflight tracking
 * lets callers detect leaks (acquired but never released).
 *
 * @author Tomi-Tom
 */
export class ObjectPool<T> {
  private pool: T[] = [];
  private inflightCount = 0;
  private peakInflight = 0;

  constructor(
    private factory: () => T,
    private reset: (obj: T) => void,
    preallocate = 0,
  ) {
    for (let i = 0; i < preallocate; i++) {
      this.pool.push(factory());
    }
  }

  acquire(): T {
    this.inflightCount++;
    if (this.inflightCount > this.peakInflight) this.peakInflight = this.inflightCount;
    if (this.pool.length > 0) return this.pool.pop() as T;
    return this.factory();
  }

  release(obj: T): void {
    this.reset(obj);
    this.pool.push(obj);
    if (this.inflightCount > 0) this.inflightCount--;
  }

  /** Number of instances currently in the free list. */
  get available(): number {
    return this.pool.length;
  }

  /** Number of instances acquired but not yet released. */
  get inflight(): number {
    return this.inflightCount;
  }

  /** Highest inflight count seen since the last `resetMetrics()`. */
  get peak(): number {
    return this.peakInflight;
  }

  /** Reset peak/inflight counters. Useful at the start of a frame to
   *  measure that frame's draw on the pool. */
  resetMetrics(): void {
    this.inflightCount = 0;
    this.peakInflight = 0;
  }

  /** Drop everything from the free list (e.g. on world unload to free
   *  references the GC can finally collect). Inflight objects are NOT
   *  affected — the caller still holds them. */
  clear(): void {
    this.pool.length = 0;
  }
}
