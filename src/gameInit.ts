/**
 * @file gameInit.ts
 * @description Wires renderer-dependent subsystems and streams chunk loading/unloading around the player
 * @author Tomi-Tom
 */

import type { EventBus } from './core/events/eventBus';
import type { ChunkManager } from './world/chunk/chunkManager';
import type { RenderSystems } from './render/gameRenderer';
import type { ChunkLoaderState } from './world/chunkLoader';
import { setTNTParticles } from './gameplay/systems/tntSystem';
import { setProjectileParticles } from './gameplay/systems/projectileSystem';
import { initActionParticles } from './render/effects/actionParticles';
import { initMinimap } from './ui/minimap';
import { initRemotePlayerRenderer } from './render/systems/remotePlayerRenderer';
import { initTutorial } from './ui/tutorialOverlay';
import { initItemTooltip } from './ui/itemTooltip';
import { initSaveIndicator } from './ui/saveIndicator';
import { registerAchievementTriggers } from './gameplay/systems/achievementTriggers';
import { transforms } from './gameplay/components/transform';
import { worldToChunk } from './world/chunk/chunkCoord';
import { flushRemeshQueue } from './world/meshing/remeshQueue';
import { updateChunkLoading, saveAndUnloadChunk } from './world/chunkLoader';
import { removeChunkAt } from './render/chunkMeshManager';

export function initGameSubsystems(rs: RenderSystems, bus: EventBus): void {
  registerAchievementTriggers(bus);
  setTNTParticles(rs.particles);
  setProjectileParticles(rs.particles);
  initActionParticles(bus, rs.particles, rs.scenes.worldScene);
  initMinimap();
  initRemotePlayerRenderer(rs.scenes.worldScene);
  initTutorial();
  initItemTooltip();
  initSaveIndicator();
}

export function updateWorldChunks(
  playerEntity: number,
  loader: ChunkLoaderState,
  cm: ChunkManager,
  bus: EventBus,
  rs: RenderSystems,
): void {
  const tf = transforms.get(playerEntity);
  if (!tf) return;
  const pcx = worldToChunk(Math.floor(tf.x)),
    pcz = worldToChunk(Math.floor(tf.z));
  updateChunkLoading(loader, cm, bus, pcx, pcz);
  const max = loader.renderDist + 2,
    rem: [number, number][] = [];
  for (const c of cm.allChunks())
    if (Math.abs(c.cx - pcx) > max || Math.abs(c.cz - pcz) > max) rem.push([c.cx, c.cz]);
  for (const [cx, cz] of rem) {
    saveAndUnloadChunk(loader, cm, cx, cz);
    removeChunkAt(rs.cmm, rs.scenes.worldScene, cx, cz);
    cm.remove(cx, cz);
  }
  // Last, so a chunk queued for a seam refresh that has since been unloaded is
  // simply skipped rather than rebuilt and thrown away.
  flushRemeshQueue(cm, bus, { cx: pcx, cz: pcz });
}
