/**
 * @file blockUpdateScheduler.ts
 * @description Deduplicated block update queue with priorities, tick delays and per-tick budget
 * @author Tomi-Tom
 */

import { CHUNK_HEIGHT } from '../core/utils/constants';

interface ScheduledUpdate {
  x: number;
  y: number;
  z: number;
  priority: number;
  delay: number;
}

interface SchedulerOptions {
  maxUpdatesPerTick: number;
}

export class BlockUpdateScheduler {
  private queue: ScheduledUpdate[] = [];
  private seen = new Set<string>();
  private maxPerTick: number;

  constructor(options: SchedulerOptions) {
    this.maxPerTick = options.maxUpdatesPerTick;
  }

  private key(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  schedule(x: number, y: number, z: number, priority: number): void {
    if (y < 0 || y >= CHUNK_HEIGHT) return;
    const k = this.key(x, y, z);
    if (this.seen.has(k)) return;
    this.seen.add(k);
    this.queue.push({ x, y, z, priority, delay: 0 });
  }

  scheduleDelayed(x: number, y: number, z: number, priority: number, delay: number): void {
    if (y < 0 || y >= CHUNK_HEIGHT) return;
    const k = this.key(x, y, z);
    if (this.seen.has(k)) return;
    this.seen.add(k);
    this.queue.push({ x, y, z, priority, delay });
  }

  flush(handler: (x: number, y: number, z: number) => void): void {
    const ready: ScheduledUpdate[] = [];
    const delayed: ScheduledUpdate[] = [];
    for (const update of this.queue) {
      if (update.delay <= 0) ready.push(update);
      else delayed.push(update);
    }

    for (const update of delayed) {
      update.delay--;
    }

    ready.sort((a, b) => a.priority - b.priority);

    const toProcess = ready.slice(0, this.maxPerTick);
    const overflow = ready.slice(this.maxPerTick);

    for (const update of toProcess) {
      handler(update.x, update.y, update.z);
    }

    this.queue = [...overflow, ...delayed];
    this.seen.clear();
    for (const update of this.queue) {
      this.seen.add(this.key(update.x, update.y, update.z));
    }
  }
}
