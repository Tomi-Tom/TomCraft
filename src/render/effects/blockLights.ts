/**
 * @file blockLights.ts
 * @description Assigns a pool of point lights to nearby light-emitting blocks with flicker and dirty rescans
 * @author Tomi-Tom
 */

// ─── Block light emission: places THREE.PointLights near light-emitting blocks ─
import * as THREE from 'three';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { getLightLevel, isLava } from '../../world/block/blockRegistry';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';

/**
 * Size of the point-light pool.
 *
 * This is a permanent per-pixel cost, not a cap that only bites in lit areas:
 * unused slots stay in the scene with intensity 0 (see updateBlockLights),
 * which keeps three's NUM_POINT_LIGHTS fixed and avoids a shader recompile
 * every time a torch comes into range. The terrain shader therefore always
 * runs this many iterations, each with a length() — a square root per light
 * per pixel — over the whole screen.
 *
 * Halved from 32. Sources are sorted by distance and reach only 8-10 blocks,
 * so the pool degrades gracefully: past 16 nearby emitters the farthest simply
 * stop casting their halo, while the baseline block lighting is unaffected —
 * that comes from the light BFS baked into vertices, not from these lights.
 */
const MAX_LIGHTS = 16;
const SCAN_RADIUS = 3; // chunks around the player to scan
const UPDATE_INTERVAL = 0.5; // seconds between full rescans

// Dirty flag: starts true so the initial scan always runs.
let lightsDirty = true;

/** Mark the light map as needing a rescan (call when blocks are placed/broken). */
export function markLightsDirty(): void {
  lightsDirty = true;
}

export interface BlockLightState {
  scene: THREE.Scene;
  lights: THREE.PointLight[];
  timer: number;
  elapsed: number;
  lastPcx: number;
  lastPcz: number;
}

export function createBlockLights(scene: THREE.Scene): BlockLightState {
  const lights: THREE.PointLight[] = [];
  for (let i = 0; i < MAX_LIGHTS; i++) {
    const pl = new THREE.PointLight(0xffaa44, 0, 8);
    pl.position.set(0, -1000, 0); // off-screen until assigned
    scene.add(pl);
    lights.push(pl);
  }
  return { scene, lights, timer: 0, elapsed: 0, lastPcx: -9999, lastPcz: -9999 };
}

/**
 * Park the whole pool off-screen and force a rescan.
 *
 * The pool is a permanent fixture: it is built once with the render systems and
 * survives a session, so without this the next world (or the far side of a
 * portal) inherited the previous one's 16 lights — position, colour and flicker
 * intact — until a block happened to be placed or broken. `lightsDirty` is
 * module state that the last rescan left false, so nothing rearmed the scan.
 */
export function resetBlockLights(state: BlockLightState): void {
  for (const pl of state.lights) {
    pl.intensity = 0;
    (pl.userData as { baseIntensity: number }).baseIntensity = 0;
    pl.position.set(0, -1000, 0);
  }
  state.timer = 0;
  state.elapsed = 0;
  state.lastPcx = -9999;
  state.lastPcz = -9999;
  markLightsDirty();
}

interface LightSource {
  x: number;
  y: number;
  z: number;
  block: BlockType;
  dist: number;
}

/** Scan a single chunk for light-emitting blocks. */
function scanChunk(
  cm: ChunkManager,
  cx: number,
  cz: number,
  px: number,
  py: number,
  pz: number,
  out: LightSource[],
): void {
  const chunk = cm.get(cx, cz);
  if (!chunk) return;
  const ox = cx * CHUNK_WIDTH,
    oz = cz * CHUNK_DEPTH;
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const b = chunk.getBlock(x, y, z);
        if (getLightLevel(b) <= 0) continue;
        const wx = ox + x + 0.5,
          wy = y + 0.5,
          wz = oz + z + 0.5;
        const dx = wx - px,
          dy = wy - py,
          dz = wz - pz;
        out.push({ x: wx, y: wy, z: wz, block: b, dist: dx * dx + dy * dy + dz * dz });
      }
}

/** Collect nearby light sources from chunks around the player. */
function collectSources(
  cm: ChunkManager,
  pcx: number,
  pcz: number,
  px: number,
  py: number,
  pz: number,
): LightSource[] {
  const sources: LightSource[] = [];
  for (let dz = -SCAN_RADIUS; dz <= SCAN_RADIUS; dz++)
    for (let dx = -SCAN_RADIUS; dx <= SCAN_RADIUS; dx++)
      scanChunk(cm, pcx + dx, pcz + dz, px, py, pz, sources);
  sources.sort((a, b) => a.dist - b.dist);
  return sources;
}

function applyLight(pl: THREE.PointLight, src: LightSource): void {
  pl.position.set(src.x, src.y, src.z);
  if (isLava(src.block)) {
    pl.color.setHex(0xff6622);
    pl.intensity = 1.0;
    pl.distance = 10;
  } else {
    pl.color.setHex(0xffaa44);
    pl.intensity = 0.8;
    pl.distance = 8;
  }
  (pl.userData as { baseIntensity: number }).baseIntensity = pl.intensity;
  pl.visible = true;
}

const FLICKER_AMP = 0.1; // ±10% of base intensity

/** Apply subtle per-torch flicker using position-seeded sine waves. */
function applyFlicker(state: BlockLightState): void {
  const t = state.elapsed;
  for (const pl of state.lights) {
    const base = (pl.userData as { baseIntensity?: number }).baseIntensity;
    if (base == null || base <= 0) continue;
    const seed = pl.position.x * 7.31 + pl.position.z * 13.17;
    pl.intensity = base * (1 + Math.sin(t * 3.7 + seed) * FLICKER_AMP);
  }
}

/**
 * Update block lights each frame.
 *
 * A rescan runs when the light map is dirty (a block was placed or broken) or
 * when the player changed chunk — the pool only holds the 16 nearest sources,
 * so walking away from a torch has to re-pick them. Either way the rescan is
 * throttled to one every UPDATE_INTERVAL.
 */
export function updateBlockLights(
  state: BlockLightState,
  cm: ChunkManager,
  dt: number,
  playerPos: { x: number; y: number; z: number } | undefined,
): void {
  if (!playerPos) return;
  state.timer += dt;
  state.elapsed += dt;
  applyFlicker(state);

  const pcx = Math.floor(playerPos.x / CHUNK_WIDTH);
  const pcz = Math.floor(playerPos.z / CHUNK_DEPTH);
  if (!lightsDirty && pcx === state.lastPcx && pcz === state.lastPcz) return;
  if (state.timer < UPDATE_INTERVAL) return;

  state.timer = 0;
  lightsDirty = false;

  const sources = collectSources(cm, pcx, pcz, playerPos.x, playerPos.y, playerPos.z);
  const count = Math.min(sources.length, MAX_LIGHTS);

  for (let i = 0; i < MAX_LIGHTS; i++) {
    if (i < count) {
      applyLight(state.lights[i], sources[i]);
    } else {
      state.lights[i].intensity = 0;
      (state.lights[i].userData as { baseIntensity: number }).baseIntensity = 0;
      state.lights[i].position.set(0, -1000, 0);
    }
  }
  state.lastPcx = pcx;
  state.lastPcz = pcz;
}
