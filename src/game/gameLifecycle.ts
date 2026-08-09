/**
 * Game shutdown sequence — extracted from Game.stop in Phase 2.5 to keep
 * the orchestrator file focused on the loop/state.
 *
 * Order matters: I/O first (terminate workers so they stop emitting),
 * then GPU/audio resources, then in-memory caches, then the world lock.
 *
 * @author Tomi-Tom
 */

import type { EcsWorld } from '../core/ecs/world';
import type { EventBus } from '../core/events/eventBus';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { ChunkLoaderState } from '../world/chunkLoader';
import type { RenderSystems } from '../render/gameRenderer';
import type { WorldLock } from '../world/storage/worldLock';
import { terminateChunkWorker } from '../world/chunkLoader';
import { resetRenderSystems } from '../render/gameRenderer';
import { disposeAllSources } from '../audio/audioEngine';
import { cleanupPlayerEntity } from '../gameplay/playerEntity';
import { clearRemeshQueue } from '../world/meshing/remeshQueue';

export interface ShutdownContext {
  ecsWorld: EcsWorld;
  eventBus: EventBus;
  chunkManager: ChunkManager;
  loader: ChunkLoaderState;
  rs: RenderSystems;
  playerEntity: number;
  worldLock: WorldLock | null;
}

/** Tear down every Game subsystem in safe order. Idempotent: passing null
 *  for an already-released world lock is fine.
 *
 *  Everything wired once, in the Game constructor or during boot(), is
 *  deliberately left alone — a single Game instance serves every session, and
 *  nothing here is ever wired again:
 *
 *  - the ECS systems and the event-bus subscriptions: dropping them left the
 *    next world with an empty scheduler and a dead bus, i.e. a frozen player;
 *  - the render systems, reset rather than disposed (see resetRenderSystems);
 *  - the window resize handler, whose removal left the world camera stuck on
 *    the aspect ratio of the previous session;
 *  - the settings subscription, whose removal froze Game.cachedSettings, so
 *    the FPS limit stopped responding;
 *  - the hotbar's wheel and hover listeners: HotbarUI's disposer locks itself
 *    once disposed, so they could never be rebound. Its on-screen state is
 *    cleared by HotbarUI.reset(), from resetRenderSystems.
 *
 *  Only the per-session world state (entities + components) is cleared, via
 *  ecsWorld.reset(). */
export function disposeGameSubsystems(ctx: ShutdownContext): void {
  terminateChunkWorker(ctx.loader);
  resetRenderSystems(ctx.rs);
  ctx.chunkManager.clear();
  ctx.loader.pending.clear();
  clearRemeshQueue();
  disposeAllSources();
  cleanupPlayerEntity(ctx.ecsWorld, ctx.playerEntity);
  ctx.ecsWorld.reset();
  ctx.worldLock?.release();
}
