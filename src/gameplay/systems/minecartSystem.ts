/**
 * @file minecartSystem.ts
 * @description Minecart placement, mounting, and rail physics with powered-rail boost and friction
 * @author Tomi-Tom
 */

// ─── Minecart entity: follows rails with basic physics ──────────────────────

import type { System } from '../../core/ecs/system';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { getRedstoneSignal } from '../../world/block/blockMeta';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { playerTags } from '../components/playerTag';
import { inputState } from '../components/inputState';
import { isRailBlock, RailShape } from './railSystem';

function readBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  return chunk ? chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz)) : BlockType.AIR;
}

function getRailShape(cm: ChunkManager, wx: number, wy: number, wz: number): number {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return 0;
  return getRedstoneSignal(chunk, worldToLocal(wx), wy, worldToLocal(wz));
}

interface MinecartState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
}

let activeMinecart: MinecartState | null = null;
let mounted = false;

export function isInMinecart(): boolean {
  return mounted;
}

export function tryPlaceMinecart(wx: number, wy: number, wz: number, cm: ChunkManager): boolean {
  const block = readBlock(cm, wx, wy, wz);
  if (!isRailBlock(block)) return false;
  activeMinecart = { x: wx + 0.5, y: wy + 0.3, z: wz + 0.5, vx: 0, vz: 0 };
  return true;
}

export function tryMountMinecart(px: number, _py: number, pz: number): boolean {
  if (mounted || !activeMinecart) return false;
  const dx = px - activeMinecart.x,
    dz = pz - activeMinecart.z;
  if (dx * dx + dz * dz > 9) return false;
  mounted = true;
  return true;
}

export function tryDismountMinecart(): boolean {
  if (!mounted) return false;
  mounted = false;
  return true;
}

const FRICTION = 0.98;
const PUSH_SPEED = 2;

function applyRailPhysics(mc: MinecartState, dt: number, cm: ChunkManager): void {
  const bx = Math.floor(mc.x),
    by = Math.floor(mc.y),
    bz = Math.floor(mc.z);
  const block = readBlock(cm, bx, by, bz);
  if (block === BlockType.POWERED_RAIL_ON) {
    const shape = getRailShape(cm, bx, by, bz);
    const isNS =
      shape === RailShape.NS || shape === RailShape.SLOPE_N || shape === RailShape.SLOPE_S;
    if (isNS) mc.vz += mc.vz >= 0 ? PUSH_SPEED * dt : -PUSH_SPEED * dt;
    else mc.vx += mc.vx >= 0 ? PUSH_SPEED * dt : -PUSH_SPEED * dt;
  }
  if (block === BlockType.POWERED_RAIL) {
    mc.vx *= 0.5;
    mc.vz *= 0.5;
  }
  mc.vx *= FRICTION;
  mc.vz *= FRICTION;
  mc.x += mc.vx * dt;
  mc.z += mc.vz * dt;
}

function syncMountedPlayer(mc: MinecartState, dt: number): void {
  const players = queryEntities([transforms, velocities, playerTags]);
  if (players.length === 0) return;
  const tf = transforms.get(players[0]),
    vel = velocities.get(players[0]);
  if (!tf || !vel) return;
  if (Math.abs(mc.vx) < 0.1 && Math.abs(mc.vz) < 0.1 && inputState.forward) {
    mc.vx += -Math.sin(tf.ry) * PUSH_SPEED * dt;
    mc.vz += -Math.cos(tf.ry) * PUSH_SPEED * dt;
  }
  tf.x = mc.x;
  tf.y = mc.y;
  tf.z = mc.z;
  vel.dx = 0;
  vel.dy = 0;
  vel.dz = 0;
}

function updateMinecart(dt: number, cm: ChunkManager): void {
  if (!activeMinecart) return;
  applyRailPhysics(activeMinecart, dt, cm);
  if (mounted) syncMountedPlayer(activeMinecart, dt);
}

export function createMinecartSystem(cm: ChunkManager): System {
  return {
    name: 'minecart',
    update(dt: number): void {
      if (!activeMinecart) return;
      updateMinecart(dt, cm);
    },
  };
}
