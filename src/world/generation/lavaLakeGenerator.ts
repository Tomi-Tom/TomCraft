/**
 * @file lavaLakeGenerator.ts
 * @description Carves rare surface lava lakes with a raised stone rim, skipping snow and desert biomes
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, SEA_LEVEL } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import { columnHash } from './helpers';
import { setVGlobal } from './pendingDecorations';

const LAKE_CHANCE = 0.008; // ~0.8% per column check (very rare)
const LAKE_SEED_OFFSET = 88517;

/** Try to place rare lava lakes on the surface. */
export function placeLavaLakes(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
): void {
  // Only check a few columns per chunk for performance
  for (let z = 2; z < CHUNK_DEPTH - 2; z += 5)
    for (let x = 2; x < CHUNK_WIDTH - 2; x += 5) {
      const idx = x + z * CHUNK_WIDTH;
      if (surface[idx] <= SEA_LEVEL + 2) continue;
      const biome = biomes[idx] as Biome;
      if (biome === Biome.SNOW || biome === Biome.DESERT) continue;
      const hash = columnHash(cx * CHUNK_WIDTH + x, cz * CHUNK_DEPTH + z, seed + LAKE_SEED_OFFSET);
      if ((hash & 0xffff) / 0xffff >= LAKE_CHANCE) continue;
      placeLavaLake(voxels, cx, cz, x, surface[idx], z, hash);
    }
}

function placeLavaLake(
  v: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  hash: number,
): void {
  const radius = 2 + ((hash >>> 24) % 2); // 2-3 blocks radius
  const depth = 1 + ((hash >>> 20) & 1); // 1-2 blocks deep
  const lavaY = surf - depth;
  placeRim(v, cx, cz, lx, lz, surf, radius, depth);
  fillLava(v, cx, cz, lx, lz, lavaY, surf, radius);
}

/** Stone rim around and under the lake */
function placeRim(
  v: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  lz: number,
  surf: number,
  radius: number,
  depth: number,
): void {
  const r1 = radius + 1;
  for (let dz = -r1; dz <= r1; dz++)
    for (let dx = -r1; dx <= r1; dx++) {
      const dist = dx * dx + dz * dz;
      if (dist > (r1 + 0.5) * (r1 + 0.5)) continue;
      const isRim = dist > (radius - 0.5) * (radius - 0.5);
      for (let dy = -depth - 1; dy <= 0; dy++) {
        if (isRim || dy === -depth - 1) {
          setVGlobal(v, cx, cz, lx + dx, surf + dy, lz + dz, BlockType.STONE);
        }
      }
      // Raise rim slightly above surface
      if (isRim) setVGlobal(v, cx, cz, lx + dx, surf + 1, lz + dz, BlockType.STONE);
    }
}

/** Fill interior with lava */
function fillLava(
  v: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  lz: number,
  lavaY: number,
  surf: number,
  radius: number,
): void {
  for (let dz = -radius; dz <= radius; dz++)
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dz * dz > radius * radius) continue;
      for (let y = lavaY; y <= surf; y++) {
        setVGlobal(v, cx, cz, lx + dx, y, lz + dz, BlockType.LAVA);
      }
      // Clear air above
      setVGlobal(v, cx, cz, lx + dx, surf + 1, lz + dz, BlockType.AIR, true);
    }
}
