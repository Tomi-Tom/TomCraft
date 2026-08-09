/**
 * @file spawnerSystem.ts
 * @description Monster spawner tiles: cooldowns, nearby mob caps, and randomized mob spawning
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { playerTags } from '../components/playerTag';
import { mobTags, type MobType } from '../components/mobTag';
import { getTile, type SpawnerData } from '../../world/block/tileEntity';
import { findSpawnY } from '../../world/spawnFinder';
import { spawnMob } from './spawnSystem';
import { SPAWNER_RANGE } from '../data/gameplayConstants';

const MAX_NEARBY_MOBS = 6;
const NEARBY_CHECK_RANGE = 8;
const MIN_COOLDOWN = 20;
const MAX_COOLDOWN = 40;
const SPAWN_RADIUS = 4;

/** Track all spawner positions as "x,y,z" strings. */
const spawnerPositions = new Set<string>();

export function registerSpawner(x: number, y: number, z: number): void {
  spawnerPositions.add(`${x},${y},${z}`);
}

export function unregisterSpawner(x: number, y: number, z: number): void {
  spawnerPositions.delete(`${x},${y},${z}`);
}

export function createSpawnerSystem(world: EcsWorld, cm: ChunkManager): System {
  return {
    name: 'spawner',
    update(dt: number): void {
      updateSpawners(world, cm, dt);
    },
  };
}

function getPlayerPos(): { x: number; y: number; z: number } | null {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return null;
  return transforms.get(players[0]) ?? null;
}

function updateSpawners(world: EcsWorld, cm: ChunkManager, dt: number): void {
  const playerPos = getPlayerPos();
  if (!playerPos) return;

  for (const key of spawnerPositions) {
    const [sx, sy, sz] = key.split(',').map(Number);
    const dist = distance(playerPos.x, playerPos.z, sx, sz);
    if (dist > SPAWNER_RANGE) continue;

    const tile = getTile(sx, sy, sz) as SpawnerData | undefined;
    if (!tile || tile.kind !== 'spawner') continue;

    tile.cooldown -= dt;
    if (tile.cooldown > 0) continue;

    tile.cooldown = MIN_COOLDOWN + Math.random() * (MAX_COOLDOWN - MIN_COOLDOWN);
    trySpawnFromSpawner(world, cm, sx, sy, sz, tile.mobType as MobType);
  }
}

function trySpawnFromSpawner(
  world: EcsWorld,
  cm: ChunkManager,
  sx: number,
  _sy: number,
  sz: number,
  mobType: MobType,
): void {
  const nearby = countNearbyMobs(sx, sz, mobType);
  if (nearby >= MAX_NEARBY_MOBS) return;

  const ox = (Math.random() - 0.5) * SPAWN_RADIUS * 2;
  const oz = (Math.random() - 0.5) * SPAWN_RADIUS * 2;
  const wx = Math.floor(sx + ox);
  const wz = Math.floor(sz + oz);
  const wy = findSpawnY(cm, wx, wz);
  if (wy <= 1 || wy >= 63) return;

  spawnMob(world, mobType, wx + 0.5, wy + 0.1, wz + 0.5);
}

function countNearbyMobs(sx: number, sz: number, mobType: MobType): number {
  let count = 0;
  for (const [entity] of mobTags.entries()) {
    const mob = mobTags.get(entity);
    const tf = transforms.get(entity);
    if (!mob || !tf || mob.mobType !== mobType) continue;
    if (distance(tf.x, tf.z, sx, sz) <= NEARBY_CHECK_RANGE) count++;
  }
  return count;
}

function distance(x1: number, z1: number, x2: number, z2: number): number {
  const dx = x1 - x2;
  const dz = z1 - z2;
  return Math.sqrt(dx * dx + dz * dz);
}
