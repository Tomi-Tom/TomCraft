/**
 * @file boatSystem.ts
 * @description Boat placement, mount/dismount, and water-surface steering driving the player transform
 * @author Tomi-Tom
 */

// ─── Boat system: water-surface movement mode ──────────────────────────────

import type { System } from '../../core/ecs/system';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { isWater } from '../../world/block/blockRegistry';
import { readBlock, type RayHit } from './blockRaycast';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { playerTags } from '../components/playerTag';
import { inputState } from '../components/inputState';

const BOAT_SPEED = 6;

interface BoatState {
  x: number;
  y: number;
  z: number;
  ry: number;
}

let activeBoat: BoatState | null = null;
let mounted = false;

export function isInBoat(): boolean {
  return mounted;
}

export function getBoatPosition(): BoatState | null {
  return activeBoat;
}

/** Try to place a boat on water adjacent to hit block. */
export function tryPlaceBoat(hit: RayHit, chunks: ChunkManager): boolean {
  const wx = hit.x + hit.nx;
  const wy = hit.y + hit.ny;
  const wz = hit.z + hit.nz;
  const below = readBlock(wx, wy - 1, wz, chunks);
  const atPos = readBlock(wx, wy, wz, chunks);
  if (!isWater(below) && !isWater(atPos)) return false;
  const waterY = findWaterSurface(wx, wy, wz, chunks);
  activeBoat = { x: wx + 0.5, y: waterY, z: wz + 0.5, ry: 0 };
  return true;
}

/** Try to interact with a boat (mount/dismount). */
export function tryInteractBoat(
  hit: RayHit,
  playerTf: { x: number; y: number; z: number },
  _chunks: ChunkManager,
): boolean {
  if (mounted) {
    dismount(playerTf);
    return true;
  }
  if (!activeBoat) return false;
  const dx = hit.x + 0.5 - activeBoat.x;
  const dz = hit.z + 0.5 - activeBoat.z;
  if (Math.abs(dx) > 2 || Math.abs(dz) > 2) return false;
  mounted = true;
  return true;
}

function dismount(playerTf: { x: number; y: number; z: number }): void {
  if (activeBoat) {
    playerTf.x = activeBoat.x + 1;
    playerTf.y = activeBoat.y;
    playerTf.z = activeBoat.z;
  }
  mounted = false;
}

function findWaterSurface(wx: number, wy: number, wz: number, chunks: ChunkManager): number {
  let y = wy;
  while (y < 128 && isWater(readBlock(wx, y, wz, chunks))) y++;
  return y;
}

/** Called when player hits shift while in boat. */
export function tryDismountBoat(): boolean {
  if (!mounted) return false;
  mounted = false;
  return true;
}

export function createBoatSystem(chunks: ChunkManager): System {
  return {
    name: 'boat',
    update(dt: number): void {
      if (!mounted || !activeBoat) return;
      updateBoatMovement(dt, chunks);
    },
  };
}

function updateBoatMovement(dt: number, chunks: ChunkManager): void {
  if (!activeBoat) return;
  const players = queryEntities([transforms, velocities, playerTags]);
  if (players.length === 0) return;
  const tf = transforms.get(players[0]);
  const vel = velocities.get(players[0]);
  if (!tf || !vel) return;

  activeBoat.ry = tf.ry;
  const { wishX, wishZ } = computeBoatWish(tf.ry);
  const len = Math.sqrt(wishX * wishX + wishZ * wishZ);

  if (len > 0) {
    activeBoat.x += (wishX / len) * BOAT_SPEED * dt;
    activeBoat.z += (wishZ / len) * BOAT_SPEED * dt;
  }

  const bx = Math.floor(activeBoat.x);
  const bz = Math.floor(activeBoat.z);
  const by = Math.floor(activeBoat.y);
  const waterY = findWaterSurface(bx, by - 1, bz, chunks);
  activeBoat.y = waterY;

  tf.x = activeBoat.x;
  tf.y = activeBoat.y;
  tf.z = activeBoat.z;
  vel.dx = 0;
  vel.dy = 0;
  vel.dz = 0;
}

function computeBoatWish(yaw: number): { wishX: number; wishZ: number } {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  let wishX = 0;
  let wishZ = 0;
  if (inputState.forward) {
    wishX += fwdX;
    wishZ += fwdZ;
  }
  if (inputState.backward) {
    wishX -= fwdX;
    wishZ -= fwdZ;
  }
  if (inputState.left) {
    wishX -= Math.cos(yaw);
    wishZ += Math.sin(yaw);
  }
  if (inputState.right) {
    wishX += Math.cos(yaw);
    wishZ -= Math.sin(yaw);
  }
  return { wishX, wishZ };
}
