/**
 * @file workerPool.test.ts
 * @description Tests worker pool request routing, load balancing, chunk-key dedup and termination
 * @author Tomi-Tom
 */

import { describe, it, expect, vi } from 'vitest';
import { WorkerPool } from '../../world/workers/workerPool';

class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  posted: { cx: number; cz: number; seed: number }[] = [];
  postMessage(msg: { cx: number; cz: number; seed: number }): void {
    this.posted.push(msg);
  }
  terminate(): void {}
  /** Helper for tests to simulate the worker replying. */
  respond(cx: number, cz: number, payload: Record<string, unknown> = {}): void {
    this.onmessage?.({ data: { cx, cz, ...payload } } as MessageEvent);
  }
}

function newPool(workerCount = 2): { pool: WorkerPool; workers: FakeWorker[] } {
  const workers: FakeWorker[] = [];
  const pool = new WorkerPool(() => {
    const w = new FakeWorker();
    workers.push(w);
    return w as unknown as Worker;
  }, workerCount);
  return { pool, workers };
}

describe('WorkerPool', () => {
  it('routes a request to a worker and resolves with the response', async () => {
    const { pool, workers } = newPool(1);
    const promise = pool.post(0, 0, 42);
    expect(workers[0].posted).toHaveLength(1);
    workers[0].respond(0, 0, { result: 'ok' });
    const data = await promise;
    expect(data).toMatchObject({ cx: 0, cz: 0, result: 'ok' });
    expect(pool.pendingCount).toBe(0);
  });

  it('balances new requests to the least-loaded worker', async () => {
    const { pool, workers } = newPool(2);
    pool.post(0, 0, 1);
    pool.post(1, 0, 1);
    pool.post(2, 0, 1); // worker 0 already has 1 inflight; 1 also; tie → first one
    expect(workers[0].posted.length + workers[1].posted.length).toBe(3);
    // After replying for worker 0's chunks, the next request should go there.
    workers[0].respond(0, 0);
    pool.post(3, 0, 1);
    // worker 0 had load=0 again, so it should have received chunk (3,0)
    expect(workers[0].posted.some((m) => m.cx === 3)).toBe(true);
  });

  it('de-dups requests for the same chunk key', async () => {
    const { pool, workers } = newPool(1);
    const a = pool.post(5, 5, 1);
    const b = pool.post(5, 5, 1);
    expect(workers[0].posted).toHaveLength(1); // not 2
    workers[0].respond(5, 5, { v: 1 });
    expect(await a).toEqual(await b);
  });

  it('terminates all workers and clears pending', () => {
    const { pool, workers } = newPool(2);
    const terminateSpies = workers.map((w) => vi.spyOn(w, 'terminate'));
    pool.post(0, 0, 1);
    pool.terminate();
    for (const spy of terminateSpies) expect(spy).toHaveBeenCalled();
    expect(pool.pendingCount).toBe(0);
  });
});
