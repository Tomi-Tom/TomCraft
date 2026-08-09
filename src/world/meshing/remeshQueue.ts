/**
 * @file remeshQueue.ts
 * @description Frame-budgeted queue for chunk remeshes that can wait a frame
 * @author Tomi-Tom
 *
 * Rebuilding a chunk mesh costs 8-38 ms on the project bench, and it runs on
 * the main thread. Several paths used to trigger a burst of them in one go —
 * loading a chunk relit and remeshed its four neighbours immediately, which is
 * up to five rebuilds back to back while the player is moving. That is a
 * visible hitch.
 *
 * Work that the player cannot perceive as instant goes through this queue and
 * is spread over frames. Edits the player just made (breaking or placing a
 * block) stay synchronous: seeing your own action land late feels far worse
 * than a neighbouring chunk's border lighting settling one frame later.
 */

import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { remeshChunk } from '../chunk/chunkAccess';

/** Chunks awaiting a rebuild, keyed "cx,cz". Insertion order is arrival order. */
const pending = new Set<string>();

/** Rebuilds allowed per frame. One full mesh is already a large slice of 16 ms. */
export const REMESH_BUDGET_PER_FRAME = 2;

function key(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** Queue a chunk for a deferred rebuild. Re-queuing an already-pending chunk is free. */
export function queueRemesh(cx: number, cz: number): void {
  pending.add(key(cx, cz));
}

/** How many chunks are waiting. Exposed for tests and the debug overlay. */
export function pendingRemeshCount(): number {
  return pending.size;
}

/** Forget every queued chunk. Call when tearing a world down. */
export function clearRemeshQueue(): void {
  pending.clear();
}

/**
 * Rebuild up to `budget` queued chunks, nearest to `origin` first so the
 * player sees the world around them settle before the far edges.
 *
 * Returns how many were rebuilt.
 */
export function flushRemeshQueue(
  cm: ChunkManager,
  bus: EventBus,
  origin: { cx: number; cz: number },
  budget = REMESH_BUDGET_PER_FRAME,
): number {
  if (pending.size === 0) return 0;

  let done = 0;
  while (done < budget && pending.size > 0) {
    let bestKey: string | null = null;
    let bestDist = Infinity;
    for (const k of pending) {
      const sep = k.indexOf(',');
      const cx = parseInt(k, 10);
      const cz = parseInt(k.substring(sep + 1), 10);
      const dist = Math.max(Math.abs(cx - origin.cx), Math.abs(cz - origin.cz));
      if (dist < bestDist) {
        bestDist = dist;
        bestKey = k;
        if (dist === 0) break;
      }
    }
    if (bestKey === null) break;

    pending.delete(bestKey);
    const sep = bestKey.indexOf(',');
    remeshChunk(cm, bus, parseInt(bestKey, 10), parseInt(bestKey.substring(sep + 1), 10));
    done++;
  }
  return done;
}
