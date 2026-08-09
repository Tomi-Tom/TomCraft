/**
 * @file aiUtils.ts
 * @description Shared AI helpers: mob type sets, distance, idle reset, and cliff/block probing via chunks
 * @author Tomi-Tom
 */

import type { AiStateName } from '../../components/aiState';
import type { ChunkManager } from '../../../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../../../world/chunk/chunkCoord';
import { isSolid, isFluid } from '../../../world/block/blockRegistry';
import { BlockType } from '../../../world/block/blockType';
import { PACK_ALERT_RANGE } from '../../data/gameplayConstants';

export type Pos = { x: number; y: number; z: number };
export type Pos2 = { x: number; z: number };
export type AiTimer = {
  state: AiStateName;
  timer: number;
  wanderChangeTimer: number;
  target: number;
  targetRy: number;
};

/** Neutral mobs that back away when the player gets too close (see the flee
 *  branch of `neutralTransitions`). They only turn on the player once hurt. */
const SKITTISH_NEUTRAL_MOBS = ['wolf', 'bear', 'bee', 'snake'] as const;

/** Neutral mobs whose whole point is to stand guard, so they hold their ground
 *  instead of retreating. `golem` (wild, spawned by spawnSystem) and
 *  `iron_golem` (village guardian, spawned by ironGolemSystem) are two distinct
 *  spawnable types and both are guardians. */
const GUARDIAN_NEUTRAL_MOBS = ['golem', 'iron_golem'] as const;

/** Single source of truth for "neutral" mob types: they ignore the player until
 *  hurt, then retaliate (see `alertPack` / `neutralTransitions`). Derived from
 *  the two families above rather than listed again, so adding a neutral mob to
 *  either family can never leave it out of the neutral classification. */
export const NEUTRAL_MOBS = new Set<string>([...SKITTISH_NEUTRAL_MOBS, ...GUARDIAN_NEUTRAL_MOBS]);

/** The guardian half of NEUTRAL_MOBS, kept as a subset of the very same source
 *  arrays: `GUARDIAN_MOBS ⊂ NEUTRAL_MOBS` holds by construction. */
export const GUARDIAN_MOBS = new Set<string>(GUARDIAN_NEUTRAL_MOBS);
export const HOSTILE_MOBS = new Set([
  'zombie',
  'skeleton',
  'creeper',
  'spider',
  'enderman',
  'slime',
  'ghost',
]);
export { PACK_ALERT_RANGE };

let chunkMgr: ChunkManager | null = null;

export function setAiChunkManager(cm: ChunkManager): void {
  chunkMgr = cm;
}

export function hDist(a: Pos2, b: Pos2): number {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

export function enterIdle(ai: { state: AiStateName; timer: number }): void {
  ai.state = 'idle';
  ai.timer = 3 + Math.random() * 5;
}

export function getBlock(wx: number, wy: number, wz: number): BlockType {
  if (!chunkMgr || wy < 0 || wy >= 64) return BlockType.AIR;
  const chunk = chunkMgr.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

export function hasCliffAhead(tf: Pos, angle: number): boolean {
  const ax = Math.floor(tf.x + Math.cos(angle) * 1.5);
  const az = Math.floor(tf.z + Math.sin(angle) * 1.5);
  const by = Math.floor(tf.y);
  const below1 = isSolid(getBlock(ax, by - 1, az));
  const below2 = isSolid(getBlock(ax, by - 2, az));
  return !below1 && !below2;
}

export function hasBlockAhead(tf: Pos, angle: number): boolean {
  const ax = Math.floor(tf.x + Math.cos(angle) * 0.8);
  const az = Math.floor(tf.z + Math.sin(angle) * 0.8);
  const by = Math.floor(tf.y);
  return isSolid(getBlock(ax, by, az)) || isFluid(getBlock(ax, by, az));
}
