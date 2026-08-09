/**
 * @file gameHelpers.ts
 * @description Player helpers: teleport to bed or world spawn point and reset health/hunger stats
 * @author Tomi-Tom
 */

import type { ChunkManager } from './world/chunk/chunkManager';
import { transforms } from './gameplay/components/transform';
import { velocities } from './gameplay/components/velocity';
import { healths } from './gameplay/components/health';
import { hungers } from './gameplay/components/hunger';
import { getPlayerSpawnPoint } from './gameplay/systems/spawnPointStore';
import { findSpawnPos } from './world/spawnFinder';

export function teleportToSpawn(entity: number, cm: ChunkManager): void {
  const tf = transforms.get(entity);
  if (!tf) return;
  const bed = getPlayerSpawnPoint();
  const sp = bed ?? findSpawnPos(cm, 0, 0);
  tf.x = sp.x;
  tf.z = sp.z;
  tf.y = bed ? sp.y : sp.y + 1.0;
  const v = velocities.get(entity);
  if (v) {
    v.dx = 0;
    v.dy = 0;
    v.dz = 0;
  }
}

export function resetPlayerStats(entity: number): void {
  const hp = healths.get(entity);
  if (hp) {
    hp.current = hp.max;
    hp.iframeCooldown = 1.0;
  }
  const h = hungers.get(entity);
  if (h) {
    h.food = 20;
    h.saturation = 5;
    h.exhaustion = 0;
  }
}
