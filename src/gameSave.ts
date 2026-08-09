/**
 * @file gameSave.ts
 * @description World save and restore: chunks, tile entities, world meta and player state persistence
 * @author Tomi-Tom
 */

import { transforms } from './gameplay/components/transform';
import { velocities } from './gameplay/components/velocity';
import { inventories } from './gameplay/components/inventory';
import { healths } from './gameplay/components/health';
import { hungers } from './gameplay/components/hunger';
import { armorSlots } from './gameplay/components/armor';
import { experiences } from './gameplay/components/experience';
import { getGameTime, setGameTime } from './gameplay/systems/dayNightSystem';
import { getPlayerSpawnPoint, setPlayerSpawnPoint } from './gameplay/systems/spawnPointStore';
import {
  saveAllChunks,
  savePlayerState,
  saveWorldMeta,
  loadPlayerState,
  type PlayerState,
  type WorldMeta,
} from './world/storage/worldStorage';
import type { ChunkManager } from './world/chunk/chunkManager';
import { serializeTiles } from './world/block/tileEntity';
import { CHUNK_WIDTH, CHUNK_DEPTH } from './core/utils/constants';
import { showSaveIndicator } from './ui/saveIndicator';

export async function saveGame(
  worldId: string,
  seed: number,
  meta: WorldMeta | null,
  playerEntity: number,
  chunks: ChunkManager,
): Promise<void> {
  showSaveIndicator();
  await Promise.all([
    saveAllChunks(worldId, chunks.allChunks(), (cx, cz) => {
      const tj = serializeTiles(cx * CHUNK_WIDTH, cz * CHUNK_DEPTH, CHUNK_WIDTH, CHUNK_DEPTH);
      return tj || undefined;
    }),
    savePlayerData(worldId, playerEntity),
    saveWorldMeta(buildMeta(worldId, seed, meta)),
  ]);
}

function buildMeta(worldId: string, seed: number, existing: WorldMeta | null): WorldMeta {
  return {
    id: worldId,
    name: existing?.name ?? worldId,
    seed,
    createdAt: existing?.createdAt ?? Date.now(),
    lastPlayed: Date.now(),
    gameMode: existing?.gameMode,
  };
}

async function savePlayerData(worldId: string, entity: number): Promise<void> {
  const tf = transforms.get(entity);
  if (!tf) return;
  const inv = inventories.get(entity);
  const hp = healths.get(entity);
  const hng = hungers.get(entity);
  const arm = armorSlots.get(entity);
  const exp = experiences.get(entity);
  const state: PlayerState = {
    worldId,
    x: tf.x,
    y: tf.y,
    z: tf.z,
    rx: tf.rx,
    ry: tf.ry,
    inventory: inv?.slots ?? [],
    health: hp?.current ?? 20,
    food: hng?.food ?? 20,
    saturation: hng?.saturation ?? 5,
    gameTime: getGameTime(),
    spawnPoint: getPlayerSpawnPoint() ?? undefined,
    armor: arm ?? undefined,
    xp: exp?.xp ?? 0,
    level: exp?.level ?? 0,
  };
  await savePlayerState(state);
}

export async function tryRestorePlayer(worldId: string, entity: number): Promise<boolean> {
  const s = await loadPlayerState(worldId);
  if (!s || entity < 0) return false;
  applyPosition(s, entity);
  applyComponents(s, entity);
  setGameTime(s.gameTime);
  if (s.spawnPoint) setPlayerSpawnPoint(s.spawnPoint.x, s.spawnPoint.y, s.spawnPoint.z);
  return true;
}

function applyPosition(s: PlayerState, entity: number): void {
  const tf = transforms.get(entity);
  if (!tf) return;
  tf.x = s.x;
  tf.y = s.y + 0.01;
  tf.z = s.z;
  tf.rx = s.rx;
  tf.ry = s.ry;
  const v = velocities.get(entity);
  if (v) {
    v.dx = 0;
    v.dy = 0;
    v.dz = 0;
  }
}

function applyComponents(s: PlayerState, entity: number): void {
  const inv = inventories.get(entity);
  if (inv) inv.slots = s.inventory;
  const hp = healths.get(entity);
  if (hp) hp.current = s.health;
  const hng = hungers.get(entity);
  if (hng) {
    hng.food = s.food;
    hng.saturation = s.saturation;
  }
  if (s.armor) {
    armorSlots.set(entity, { ...s.armor });
  }
  const exp = experiences.get(entity);
  if (exp) {
    exp.xp = s.xp ?? 0;
    exp.level = s.level ?? 0;
  }
}
