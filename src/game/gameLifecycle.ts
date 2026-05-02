/**
 * Game shutdown sequence — extracted from Game.stop in Phase 2.5 to keep
 * the orchestrator file focused on the loop/state.
 *
 * Order matters: I/O first (terminate workers so they stop emitting),
 * then GPU/audio resources, then in-memory caches, then the world lock.
 */

import type { EcsWorld } from '../core/ecs/world';
import type { EventBus } from '../core/events/eventBus';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { ChunkLoaderState } from '../world/chunkLoader';
import type { RenderSystems } from '../render/gameRenderer';
import type { WorldLock } from '../world/storage/worldLock';
import type { HotbarUI } from '../ui/hotbar';
import { terminateChunkWorker } from '../world/chunkLoader';
import { disposeRenderSystems } from '../render/gameRenderer';
import { disposeAllSources } from '../audio/audioEngine';
import { cleanupPlayerEntity } from '../gameplay/playerEntity';

export interface ShutdownContext {
  ecsWorld: EcsWorld;
  eventBus: EventBus;
  chunkManager: ChunkManager;
  loader: ChunkLoaderState;
  rs: RenderSystems;
  hotbar: HotbarUI;
  playerEntity: number;
  cleanupResize: (() => void) | null;
  unsubscribeSettings: (() => void) | null;
  worldLock: WorldLock | null;
}

/** Tear down every Game subsystem in safe order. Idempotent: passing null
 *  for already-released handles (cleanupResize, worldLock) is fine. */
export function disposeGameSubsystems(ctx: ShutdownContext): void {
  ctx.cleanupResize?.();
  terminateChunkWorker(ctx.loader);
  disposeRenderSystems(ctx.rs);
  ctx.chunkManager.clear();
  ctx.loader.pending.clear();
  ctx.eventBus.clear();
  ctx.ecsWorld.clear();
  disposeAllSources();
  cleanupPlayerEntity(ctx.ecsWorld, ctx.playerEntity);
  ctx.unsubscribeSettings?.();
  ctx.worldLock?.release();
  ctx.hotbar.dispose();
}
