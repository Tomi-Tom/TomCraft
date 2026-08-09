/**
 * @file debugScreen.ts
 * @description F3 debug overlay — player coords, FPS, chunks, entities, biome,
 * light, time, plus GPU-side render stats (draw calls, triangles, resources).
 *
 * The render counters come straight from `WebGLRenderer.info`; they are the
 * quickest way to spot a mesher or culling regression, since a voxel game
 * lives or dies by its draw-call count.
 *
 * @author Tomi-Tom
 */

import { transforms } from '../gameplay/components/transform';
import { mobTags } from '../gameplay/components/mobTag';
import { queryEntities } from '../core/ecs/query';
import { getGameTime } from '../gameplay/systems/dayNightSystem';
import { worldToChunk, worldToLocal } from '../world/chunk/chunkCoord';
import { BlockType } from '../world/block/blockType';
import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';

let overlay: HTMLDivElement | null = null;
let visible = false;
let fpsFrames = 0;
let fpsAccum = 0;
let currentFps = 0;
let deathCount = 0;
let playTimeSeconds = 0;

export function incrementDeathCount(): void {
  deathCount++;
}

function createOverlay(): HTMLDivElement {
  const el = document.createElement('div');
  el.id = 'debug-overlay';
  Object.assign(el.style, {
    position: 'fixed',
    top: '4px',
    left: '4px',
    padding: '6px 10px',
    fontFamily: 'monospace',
    fontSize: '12px',
    color: '#fff',
    background: 'rgba(0,0,0,0.55)',
    zIndex: '9999',
    pointerEvents: 'none',
    whiteSpace: 'pre',
    lineHeight: '1.5',
    display: 'none',
  });
  document.body.appendChild(el);
  return el;
}

function facingDir(ry: number): string {
  const deg = ((((-ry * 180) / Math.PI) % 360) + 360) % 360;
  let cardinal = 'N';
  if (deg >= 45 && deg < 135) cardinal = 'E';
  else if (deg >= 135 && deg < 225) cardinal = 'S';
  else if (deg >= 225 && deg < 315) cardinal = 'W';
  return `${cardinal} (${deg.toFixed(1)}°)`;
}

function guessBiome(surface: BlockType): string {
  if (surface === BlockType.SAND || surface === BlockType.RED_SAND) return 'Desert';
  if (surface === BlockType.SNOW_GRASS || surface === BlockType.SNOW) return 'Snowy';
  if (surface === BlockType.GRASS) return 'Plains';
  if (surface === BlockType.STONE) return 'Mountains';
  return 'Unknown';
}

function readSurface(cm: ChunkManager, wx: number, wz: number): BlockType {
  const cx = worldToChunk(Math.floor(wx));
  const cz = worldToChunk(Math.floor(wz));
  const chunk = cm.get(cx, cz);
  if (!chunk) return BlockType.AIR;
  const lx = worldToLocal(Math.floor(wx));
  const lz = worldToLocal(Math.floor(wz));
  for (let y = 63; y >= 0; y--) {
    const b = chunk.getBlock(lx, y, lz);
    if (b !== BlockType.AIR) return b;
  }
  return BlockType.AIR;
}

function lookedAtMob(px: number, py: number, pz: number, rx: number, ry: number): string | null {
  const dx = -Math.sin(ry) * Math.cos(rx);
  const dy = Math.sin(rx);
  const dz = -Math.cos(ry) * Math.cos(rx);
  const mobs = queryEntities([transforms, mobTags]);
  let best: string | null = null;
  let bestDist = 5;
  for (const e of mobs) {
    const mt = transforms.get(e);
    const tag = mobTags.get(e);
    if (!mt || !tag) continue;
    const ex = mt.x - px,
      ey = mt.y + 0.9 - py,
      ez = mt.z - pz;
    const t = ex * dx + ey * dy + ez * dz;
    if (t < 0 || t > bestDist) continue;
    const cx = ex - dx * t,
      cy = ey - dy * t,
      cz = ez - dz * t;
    if (cx * cx + cy * cy + cz * cz < 1.0) {
      bestDist = t;
      best = tag.mobType;
    }
  }
  return best;
}

function formatPlayTime(): string {
  const t = Math.floor(playTimeSeconds);
  const h = String(Math.floor(t / 3600)).padStart(2, '0');
  const m = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const s = String(t % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function readLight(cm: ChunkManager, wx: number, wy: number, wz: number): number {
  const chunk = cm.get(worldToChunk(Math.floor(wx)), worldToChunk(Math.floor(wz)));
  if (!chunk) return 0;
  return chunk.getBlockLight(
    worldToLocal(Math.floor(wx)),
    Math.floor(wy),
    worldToLocal(Math.floor(wz)),
  );
}

export function initDebugScreen(): void {
  overlay = createOverlay();
  document.addEventListener('keydown', (e) => {
    if (e.code === 'F3') {
      e.preventDefault();
      visible = !visible;
      if (overlay) overlay.style.display = visible ? 'block' : 'none';
    }
  });
}

/**
 * Renderer counters, shaped like the subset of `THREE.WebGLRenderer.info` we
 * display. Kept structural so the overlay never imports three.
 */
export interface RenderStats {
  render: { calls: number; triangles: number };
  memory: { geometries: number; textures: number };
  programs?: { length: number } | null;
}

function buildDebugText(
  tf: { x: number; y: number; z: number; rx: number; ry: number },
  ecs: EcsWorld,
  cm: ChunkManager,
  stats?: RenderStats,
): string {
  const surface = readSurface(cm, tf.x, tf.z);
  const light = readLight(cm, tf.x, tf.y, tf.z);
  const time = getGameTime();
  const mins = Math.floor(time * 1440);
  const hh = String(Math.floor(mins / 60) % 24).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  const eyeY = tf.y + 1.6;
  const mob = lookedAtMob(tf.x, eyeY, tf.z, tf.rx, tf.ry);
  const lines = [
    `XYZ: ${tf.x.toFixed(1)} / ${tf.y.toFixed(1)} / ${tf.z.toFixed(1)}`,
    `Facing: ${facingDir(tf.ry)}`,
    `FPS: ${currentFps}`,
    `Chunks: ${cm.size}`,
    `Entities: ${ecs.allEntities().size}`,
    `Systems: ${ecs.systemCount()}`,
    `Biome: ${guessBiome(surface)}`,
    `Light: ${light}`,
    `Time: ${hh}:${mm} (${(time * 100).toFixed(0)}%)`,
  ];
  if (stats) {
    lines.push(
      `Draw calls: ${stats.render.calls}`,
      `Tris: ${stats.render.triangles.toLocaleString('en-US')}`,
      `GPU: ${stats.memory.geometries} geo / ${stats.memory.textures} tex / ${stats.programs?.length ?? 0} prog`,
    );
  }
  const perf = performance as unknown as Record<string, { usedJSHeapSize: number }>;
  if (perf.memory) lines.push(`Mem: ${(perf.memory.usedJSHeapSize / 1048576).toFixed(0)}MB`);
  if (mob) lines.push(`Looking at: ${mob[0].toUpperCase()}${mob.slice(1)}`);
  lines.push(`Play time: ${formatPlayTime()}`);
  lines.push(`Deaths: ${deathCount}`);
  return lines.join('\n');
}

export function updateDebugScreen(
  dt: number,
  ecs: EcsWorld,
  cm: ChunkManager,
  entity: number,
  stats?: RenderStats,
): void {
  playTimeSeconds += dt;
  if (!visible || !overlay) return;
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.5) {
    currentFps = Math.round(fpsFrames / fpsAccum);
    fpsFrames = 0;
    fpsAccum = 0;
  }
  const tf = transforms.get(entity);
  if (!tf) {
    overlay.textContent = 'No player';
    return;
  }
  overlay.textContent = buildDebugText(tf, ecs, cm, stats);
}
