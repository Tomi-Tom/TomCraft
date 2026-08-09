/**
 * A pool of Web Workers for parallel chunk generation, with bounded
 * pending queue and least-loaded scheduling.
 *
 * Phase 2.7 — replaces round-robin + unbounded pending Map. Two new
 * properties:
 * 1. **Bounded** — at most MAX_PENDING in-flight requests. New requests
 *    beyond the cap reject the oldest pending (LRU) so the queue never
 *    grows without bound when render distance increases faster than
 *    generation throughput.
 * 2. **Least-loaded** — each new request goes to the worker with the
 *    fewest in-flight requests rather than blindly cycling. Smooths
 *    load when one worker stalls (e.g. on a chunk with heavy structure
 *    generation).
 *
 * @author Tomi-Tom
 */

import { DimensionId } from '../dimension/dimensionId';

export interface WorkerResponse {
  cx: number;
  cz: number;
  dimension?: DimensionId;
  [key: string]: unknown;
}

const MAX_PENDING = 256;

interface PendingEntry {
  workerIndex: number;
  resolve: (data: WorkerResponse) => void;
  reject: (err: Error) => void;
}

export class WorkerPool {
  private workers: Worker[];
  private inflightPerWorker: number[];
  private pending = new Map<string, PendingEntry>();
  // Insertion-ordered keys for LRU eviction (Map preserves insertion order).
  private droppedSinceLastWarn = 0;

  constructor(workerFactory: () => Worker, count: number) {
    this.workers = Array.from({ length: count }, () => {
      const w = workerFactory();
      w.onmessage = (ev: MessageEvent) => this.handleMessage(ev.data as WorkerResponse);
      return w;
    });
    this.inflightPerWorker = new Array(count).fill(0);
  }

  /** Send a chunk generation request, returning a promise for the response.
   *  If the queue is full, the oldest pending request is rejected first.
   *  `dimension` partitions the de-dup key so two dimensions can generate the
   *  same chunk coords concurrently without colliding. Defaults to Overworld. */
  post(
    cx: number,
    cz: number,
    seed: number,
    dimension: DimensionId = DimensionId.OVERWORLD,
  ): Promise<WorkerResponse> {
    const key = `${dimension},${cx},${cz}`;
    // De-dup: if the same chunk is already pending, return its promise.
    const existing = this.pending.get(key);
    if (existing) {
      return new Promise((resolve, reject) => {
        const orig = existing.resolve;
        existing.resolve = (data): void => {
          orig(data);
          resolve(data);
        };
        const origRej = existing.reject;
        existing.reject = (err): void => {
          origRej(err);
          reject(err);
        };
      });
    }

    if (this.pending.size >= MAX_PENDING) this.evictOldest();

    const workerIndex = this.pickLeastLoadedWorker();
    return new Promise((resolve, reject) => {
      this.pending.set(key, { workerIndex, resolve, reject });
      this.inflightPerWorker[workerIndex]++;
      this.workers[workerIndex].postMessage({ cx, cz, seed, dimension });
    });
  }

  private pickLeastLoadedWorker(): number {
    let best = 0;
    let bestLoad = this.inflightPerWorker[0];
    for (let i = 1; i < this.inflightPerWorker.length; i++) {
      if (this.inflightPerWorker[i] < bestLoad) {
        best = i;
        bestLoad = this.inflightPerWorker[i];
      }
    }
    return best;
  }

  private evictOldest(): void {
    const firstKey = this.pending.keys().next().value;
    if (firstKey === undefined) return;
    const entry = this.pending.get(firstKey);
    if (!entry) return;
    this.pending.delete(firstKey);
    this.inflightPerWorker[entry.workerIndex] = Math.max(
      0,
      this.inflightPerWorker[entry.workerIndex] - 1,
    );
    entry.reject(new Error(`workerPool full (${MAX_PENDING}); evicted ${firstKey}`));
    this.droppedSinceLastWarn++;
    if (this.droppedSinceLastWarn === 1 || this.droppedSinceLastWarn % 50 === 0) {
      console.warn(
        `[workerPool] evicted ${this.droppedSinceLastWarn} request(s) due to back-pressure`,
      );
    }
  }

  private handleMessage(data: WorkerResponse): void {
    const dim = data.dimension ?? DimensionId.OVERWORLD;
    const key = `${dim},${data.cx},${data.cz}`;
    const entry = this.pending.get(key);
    if (entry) {
      this.pending.delete(key);
      this.inflightPerWorker[entry.workerIndex] = Math.max(
        0,
        this.inflightPerWorker[entry.workerIndex] - 1,
      );
      entry.resolve(data);
    }
  }

  /** Terminate all workers in the pool. */
  terminate(): void {
    for (const w of this.workers) w.terminate();
    this.workers.length = 0;
    this.pending.clear();
    this.inflightPerWorker.length = 0;
  }

  /** Number of requests awaiting responses. */
  get pendingCount(): number {
    return this.pending.size;
  }
}
