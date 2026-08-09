/**
 * @file damageVignette.ts
 * @description Fullscreen underwater tint overlay and red damage vignette flash
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../world/chunk/chunkCoord';
import { BlockType } from '../world/block/blockType';

const underwaterOverlay = createOverlay(
  'underwater-overlay',
  'position:fixed;top:0;left:0;width:100%;height:100%;' +
    'background:rgba(0,40,80,0.35);pointer-events:none;' +
    'z-index:10;display:none;',
);

const damageVignette = createOverlay(
  'damage-vignette',
  'position:fixed;top:0;left:0;width:100%;height:100%;' +
    'box-shadow:inset 0 0 80px rgba(180,0,0,0.6);' +
    'pointer-events:none;z-index:11;opacity:0;' +
    'transition:opacity 0.5s ease-out;',
);

function createOverlay(id: string, css: string): HTMLElement {
  const el = document.createElement('div');
  el.id = id;
  el.style.cssText = css;
  document.body.appendChild(el);
  return el;
}

export function flashDamageVignette(): void {
  damageVignette.style.transition = 'none';
  damageVignette.style.opacity = '1';
  void damageVignette.offsetWidth;
  damageVignette.style.transition = 'opacity 0.5s ease-out';
  damageVignette.style.opacity = '0';
}

export function updateUnderwaterOverlay(
  tf: { x: number; y: number; z: number },
  cm: ChunkManager,
): void {
  const eyeY = Math.floor(tf.y + 1.6);
  const underwater = isBlockWater(Math.floor(tf.x), eyeY, Math.floor(tf.z), cm);
  underwaterOverlay.style.display = underwater ? 'block' : 'none';
}

function isBlockWater(x: number, y: number, z: number, cm: ChunkManager): boolean {
  if (y < 0 || y >= 64) return false;
  const cx = worldToChunk(x),
    cz = worldToChunk(z);
  const chunk = cm.get(cx, cz);
  if (!chunk) return false;
  return chunk.getBlock(worldToLocal(x), y, worldToLocal(z)) === BlockType.WATER;
}
