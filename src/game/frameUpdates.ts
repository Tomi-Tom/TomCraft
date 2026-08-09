/**
 * Per-frame side-effect updates (audio, multiplayer, tutorial, debug, shader
 * uTime). Extracted from Game.runTicks in Phase 2.5 — this is the "everything
 * that ticks but is not ECS" bag. Keeps Game.ts focused on the game-loop
 * skeleton.
 *
 * @author Tomi-Tom
 */

import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { RenderSystems } from '../render/gameRenderer';
import { updateSoundSystem } from '../audio/soundSystem';
import { updateMultiplayer } from '../network/multiplayerManager';
import { updateRemotePlayerRenderer } from '../render/systems/remotePlayerRenderer';
import { updateTutorial } from '../ui/tutorialOverlay';
import { updateDebugScreen } from '../ui/debugScreen';
import { resetAllPools } from '../render/vec3Pool';

/** Run all the non-ECS per-frame updates. Idempotent ordering. */
export function runFrameUpdates(
  dt: number,
  rs: RenderSystems,
  ecs: EcsWorld,
  chunks: ChunkManager,
  playerEntity: number,
): void {
  // Phase 3.2.1 wire — rewind the Vec3/Matrix4/Quaternion frame pools so
  // their cursors start at 0 for this tick. Done before the systems that
  // acquire from them (sound system / debug HUD don't, but mob render +
  // sky math do — they execute next frame's drawFrame which is downstream
  // of runTicks).
  resetAllPools();
  updateSoundSystem(dt);
  updateMultiplayer(dt);
  updateRemotePlayerRenderer(dt);
  updateTutorial(dt);
  updateDebugScreen(dt, ecs, chunks, playerEntity, rs.rdr.gl.info);
  rs.material.uniforms['uTime'].value += dt;
  rs.waterMaterial.uniforms['uTime'].value += dt;
}
