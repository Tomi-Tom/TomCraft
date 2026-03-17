/**
 * A round-robin pool of Web Workers for parallel chunk generation.
 * Each request is keyed by `cx,cz` so responses route back to the correct caller.
 */

export interface WorkerResponse {
  cx: number;
  cz: number;
  [key: string]: unknown;
}

export class WorkerPool {
  private workers: Worker[];
  private nextWorker = 0;
  private pending = new Map<string, (data: WorkerResponse) => void>();

  constructor(workerFactory: () => Worker, count: number) {
    this.workers = Array.from({ length: count }, () => {
      const w = workerFactory();
      w.onmessage = (ev: MessageEvent) => this.handleMessage(ev.data as WorkerResponse);
      return w;
    });
  }

  /** Send a chunk generation request, returning a promise for the response. */
  post(cx: number, cz: number, seed: number): Promise<WorkerResponse> {
    const key = `${cx},${cz}`;
    return new Promise((resolve) => {
      this.pending.set(key, resolve);
      this.workers[this.nextWorker].postMessage({ cx, cz, seed });
      this.nextWorker = (this.nextWorker + 1) % this.workers.length;
    });
  }

  private handleMessage(data: WorkerResponse): void {
    const key = `${data.cx},${data.cz}`;
    const resolve = this.pending.get(key);
    if (resolve) {
      this.pending.delete(key);
      resolve(data);
    }
  }

  /** Terminate all workers in the pool. */
  terminate(): void {
    for (const w of this.workers) w.terminate();
    this.workers.length = 0;
    this.pending.clear();
  }

  /** Number of requests awaiting responses. */
  get pendingCount(): number {
    return this.pending.size;
  }
}
