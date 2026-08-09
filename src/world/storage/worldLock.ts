/**
 * Multi-tab safety: prevents two browser tabs from opening the same world
 * concurrently. Without this, both tabs hit IndexedDB with the same chunk
 * keys and the last writer silently overwrites the other (data loss).
 *
 * Strategy: when a tab opens a world, it broadcasts a `claim` message on a
 * world-specific BroadcastChannel and waits ~150ms for an `ack` from any
 * other tab that already owns it. If an ack arrives, claimWorld rejects.
 *
 * Each tab continues to listen and answers `ack` to incoming `claim`
 * messages so the *next* tab to try will be refused.
 *
 * Limitations:
 * - Same-origin only (BroadcastChannel scope). Cross-window across
 *   different browser instances is not protected.
 * - Falls back to "always succeed" if BroadcastChannel is unavailable
 *   (Safari < 15.4, some testing environments).
 *
 * @author Tomi-Tom
 */

const CLAIM_WAIT_MS = 150;

interface ClaimMessage {
  type: 'claim' | 'ack';
  tabId: string;
}

export interface WorldLock {
  release(): void;
}

const defaultTabId = Math.random().toString(36).slice(2, 10);

/**
 * Try to claim exclusive access to a world. Resolves with a lock handle on
 * success, or rejects with WorldAlreadyOpenError when another tab already
 * owns the world.
 *
 * @param worldId  The world to claim.
 * @param tabId    Optional override for testing — defaults to a per-tab id
 *                 generated at module load time.
 */
export async function claimWorld(
  worldId: string,
  tabId: string = defaultTabId,
): Promise<WorldLock> {
  if (typeof BroadcastChannel === 'undefined') {
    return { release(): void {} };
  }
  const channel = new BroadcastChannel(`tomcraft:world:${worldId}`);
  let alreadyOwned = false;

  const onMessage = (ev: MessageEvent<ClaimMessage>): void => {
    const m = ev.data;
    if (!m || typeof m !== 'object') return;
    if (m.tabId === tabId) return;
    if (m.type === 'ack') {
      alreadyOwned = true;
    } else if (m.type === 'claim') {
      // Another tab is asking — answer that we already own it.
      channel.postMessage({ type: 'ack', tabId } satisfies ClaimMessage);
    }
  };
  channel.addEventListener('message', onMessage);

  channel.postMessage({ type: 'claim', tabId } satisfies ClaimMessage);
  await new Promise<void>((resolve) => setTimeout(resolve, CLAIM_WAIT_MS));

  if (alreadyOwned) {
    channel.removeEventListener('message', onMessage);
    channel.close();
    throw new WorldAlreadyOpenError(worldId);
  }

  return {
    release(): void {
      channel.removeEventListener('message', onMessage);
      channel.close();
    },
  };
}

export class WorldAlreadyOpenError extends Error {
  constructor(public readonly worldId: string) {
    super(`World "${worldId}" is already open in another tab.`);
    this.name = 'WorldAlreadyOpenError';
  }
}
