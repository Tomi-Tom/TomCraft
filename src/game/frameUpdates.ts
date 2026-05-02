/**
 * Per-frame side-effect updates (audio, multiplayer, tutorial, debug, shader
 * uTime). Extracted from Game.runTicks in Phase 2.5 — this is the "everything
 * that ticks but is not ECS" bag. Keeps Game.ts focused on the game-loop
 * skeleton.
 */

import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { RenderSystems } from '../render/gameRenderer';
import { updateSoundSystem } from '../audio/soundSystem';
import { updateMultiplayer } from '../network/multiplayerManager';
import { updateRemotePlayerRenderer } from '../render/systems/remotePlayerRenderer';
import { updateTutorial } from '../ui/tutorialOverlay';
import { updateDebugScreen } from '../ui/debugScreen';

/** Run all the non-ECS per-frame updates. Idempotent ordering. */
export function runFrameUpdates(
  dt: number,
  rs: RenderSystems,
  ecs: EcsWorld,
  chunks: ChunkManager,
  playerEntity: number,
): void {
  updateSoundSystem(dt);
  updateMultiplayer(dt);
  updateRemotePlayerRenderer(dt);
  updateTutorial(dt);
  updateDebugScreen(dt, ecs, chunks, playerEntity);
  rs.material.uniforms['uTime'].value += dt;
  rs.waterMaterial.uniforms['uTime'].value += dt;
}
