/**
 * Auto-save coordination, extracted from Game in Phase 2.5.
 *
 * Tracks elapsed time since the last auto-save and the in-flight save promise
 * (so a new tick cannot kick off a second concurrent IndexedDB write — they
 * would race on the same chunk keys).
 *
 * @author Tomi-Tom
 */

import { saveGame } from '../gameSave';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { WorldMeta } from '../world/storage/worldStorage';
import { playerTags } from '../gameplay/components/playerTag';

const AUTO_SAVE_INTERVAL_SEC = 120;

export interface AutoSaveState {
  timer: number;
  current: Promise<void> | null;
}

export function createAutoSaveState(): AutoSaveState {
  return { timer: 0, current: null };
}

export interface AutoSaveContext {
  worldId: string;
  seed: number;
  meta: WorldMeta | null;
  playerEntity: number;
  chunks: ChunkManager;
}

/** Advance the timer and kick off a save if due (and not already in flight,
 *  and not creative — creative worlds are not auto-saved by design). */
export function tickAutoSave(state: AutoSaveState, dt: number, ctx: AutoSaveContext): void {
  state.timer += dt;
  if (state.timer < AUTO_SAVE_INTERVAL_SEC) return;
  if (state.current) return;
  if (playerTags.get(ctx.playerEntity)?.creative) return;
  state.timer = 0;
  state.current = saveGame(ctx.worldId, ctx.seed, ctx.meta, ctx.playerEntity, ctx.chunks)
    .catch((e) => {
      console.error('[autosave] failed:', e);
    })
    .finally(() => {
      state.current = null;
    });
}

/** Wait for any pending auto-save before the final stop()-time save runs.
 *  Errors are swallowed (already logged inside the chain). */
export async function flushPendingAutoSave(state: AutoSaveState): Promise<void> {
  if (!state.current) return;
  try {
    await state.current;
  } catch {
    /* logged by tickAutoSave */
  }
}
