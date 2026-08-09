/**
 * @file caveGenerator.ts
 * @description Noise cave/ravine carving tests plus water, stalactite and cave floor decoration
 * @author Tomi-Tom
 */

import { NoiseGenerator } from '../../core/math/noise';
import { SEA_LEVEL, CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import type { Chunk } from '../chunk/chunk';

/**
 * Test whether a voxel should be carved out as a cave.
 * Uses worm-cave technique: two 3D noise samples A,B;
 * where A^2 + B^2 < threshold => tunnel.
 *
 * Three systems: wide worms, noodle passages, room zones.
 * Enhanced with large spherical chambers.
 */
export function isCave(
  wx: number,
  y: number,
  wz: number,
  surf: number,
  caveNoise: NoiseGenerator,
): boolean {
  if (y >= surf - 4) return false;
  if (y <= 1) return false;

  const depthFade = Math.min(1.0, (y - 2) / 10.0);

  if (isWormCave(wx, y, wz, depthFade, caveNoise)) return true;
  if (isNoodleCave(wx, y, wz, depthFade, caveNoise)) return true;
  if (isLargeChamber(wx, y, wz, caveNoise)) return true;
  return false;
}

function isWormCave(
  wx: number,
  y: number,
  wz: number,
  depthFade: number,
  noise: NoiseGenerator,
): boolean {
  const sc = 1 / 22;
  const a = noise.raw3D(wx * sc, y * sc * 0.75, wz * sc);
  const b = noise.raw3D(wx * sc + 531.7, y * sc * 0.75 + 243, wz * sc + 761.9);
  const worm = a * a + b * b;

  const roomBoost = getRoomBoost(wx, y, wz, noise);
  return worm < 0.048 * depthFade + roomBoost;
}

function isNoodleCave(
  wx: number,
  y: number,
  wz: number,
  depthFade: number,
  noise: NoiseGenerator,
): boolean {
  const sc = 1 / 12;
  const a = noise.raw3D(wx * sc + 1000, y * sc * 0.65 + 500, wz * sc + 1000);
  const b = noise.raw3D(wx * sc + 1300, y * sc * 0.65 + 750, wz * sc + 1300);
  const noodle = a * a + b * b;
  return noodle < 0.007 * depthFade;
}

function getRoomBoost(wx: number, y: number, wz: number, noise: NoiseGenerator): number {
  const sc = 1 / 52;
  const room = noise.raw3D(wx * sc + 300, y * sc * 0.6 + 300, wz * sc + 300);
  return room > 0.58 ? 0.048 : 0.0;
}

/** Large spherical chambers connected to cave networks. */
function isLargeChamber(wx: number, y: number, wz: number, noise: NoiseGenerator): boolean {
  if (y < 8 || y > 40) return false;
  const sc = 1 / 80;
  const cx = noise.raw3D(wx * sc + 400, y * sc * 0.3 + 400, wz * sc + 400);
  if (cx < 0.62) return false;
  const sc2 = 1 / 40;
  const dx = noise.raw3D(wx * sc2 + 600, y * sc2 * 0.5 + 600, wz * sc2 + 600);
  const dy = noise.raw3D(wx * sc2 + 700, y * sc2 * 0.5 + 700, wz * sc2 + 700);
  const dz = noise.raw3D(wx * sc2 + 800, y * sc2 * 0.5 + 800, wz * sc2 + 800);
  return dx * dx + dy * dy + dz * dz < 0.06;
}

/** Test for ravine carving. Returns [bottom, top] or null. */
export function ravineRange(
  wx: number,
  wz: number,
  surf: number,
  noise: NoiseGenerator,
): [number, number] | null {
  const sc = 1 / 80;
  const rA = noise.raw2D(wx * sc + 800, wz * sc + 800);
  const rB = noise.raw2D(wx * sc + 920, wz * sc + 920);
  const halfW = 0.028 + (rB * 0.5 + 0.5) * 0.018;
  if (Math.abs(rA) > halfW) return null;

  const bottom = Math.max(
    3,
    Math.floor(SEA_LEVEL - 8 + noise.raw2D(wx / 40 + 700, wz / 40 + 700) * 6),
  );
  const top = surf - 3;
  if (top <= bottom + 3) return null;
  return [bottom, top];
}

/**
 * Post-pass: add underground water pools, stalactites, and stalagmites.
 * Called after all voxels are placed.
 */
export function decorateCaves(chunk: Chunk, noise: NoiseGenerator): void {
  addCaveWater(chunk);
  addStalactites(chunk, noise);
  addStalagmites(chunk, noise);
}

/** Fill cave floors below Y=15 with WATER. */
function addCaveWater(chunk: Chunk): void {
  const WATER_Y = 15;
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++)
      for (let y = 2; y <= WATER_Y; y++) {
        if (chunk.getBlock(x, y, z) !== BlockType.AIR) continue;
        if (chunk.getBlock(x, y - 1, z) === BlockType.AIR) continue;
        chunk.setBlock(x, y, z, BlockType.WATER);
      }
}

/** Stone columns hanging from ceiling (1-3 blocks down). */
function addStalactites(chunk: Chunk, noise: NoiseGenerator): void {
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = chunk.cx * CHUNK_WIDTH + x;
      const wz = chunk.cz * CHUNK_DEPTH + z;
      for (let y = 5; y < CHUNK_HEIGHT - 4; y++) {
        if (chunk.getBlock(x, y, z) !== BlockType.STONE) continue;
        if (chunk.getBlock(x, y - 1, z) !== BlockType.AIR) continue;
        const n = noise.raw2D(wx / 7 + 900, wz / 7 + 900);
        if (n < 0.45) continue;
        const len = 1 + Math.floor((n - 0.45) * 5.5);
        const clamped = Math.min(len, 3);
        for (let d = 1; d <= clamped; d++) {
          if (chunk.getBlock(x, y - d, z) !== BlockType.AIR) break;
          chunk.setBlock(x, y - d, z, BlockType.STONE);
        }
      }
    }
}

/** Stone columns rising from floor (1-3 blocks up). */
function addStalagmites(chunk: Chunk, noise: NoiseGenerator): void {
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = chunk.cx * CHUNK_WIDTH + x;
      const wz = chunk.cz * CHUNK_DEPTH + z;
      for (let y = 3; y < CHUNK_HEIGHT - 4; y++) {
        const below = chunk.getBlock(x, y - 1, z);
        if (below !== BlockType.STONE && below !== BlockType.GRAVEL) continue;
        if (chunk.getBlock(x, y, z) !== BlockType.AIR) continue;
        const n = noise.raw2D(wx / 7 + 1100, wz / 7 + 1100);
        if (n < 0.48) continue;
        const len = 1 + Math.floor((n - 0.48) * 5.8);
        const clamped = Math.min(len, 3);
        for (let d = 0; d < clamped; d++) {
          if (chunk.getBlock(x, y + d, z) !== BlockType.AIR) break;
          chunk.setBlock(x, y + d, z, BlockType.STONE);
        }
      }
    }
}

/** Replace stone floors in caves with gravel or dirt for visual variety. */
export function dressCaveFloors(chunk: Chunk, noise: NoiseGenerator): void {
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = chunk.cx * CHUNK_WIDTH + x,
        wz = chunk.cz * CHUNK_DEPTH + z;
      for (let y = 3; y < CHUNK_HEIGHT - 1; y++) {
        if (
          chunk.getBlock(x, y, z) !== BlockType.AIR ||
          chunk.getBlock(x, y - 1, z) !== BlockType.STONE
        )
          continue;
        const gn = noise.raw2D(wx / 9 + 330, wz / 9 + 330);
        if (gn > 0.4) chunk.setBlock(x, y - 1, z, BlockType.GRAVEL);
        else if (gn < -0.35) chunk.setBlock(x, y - 1, z, BlockType.DIRT);
      }
    }
}
