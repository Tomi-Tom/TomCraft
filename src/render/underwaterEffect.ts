import * as THREE from 'three';
import type { ChunkManager } from '../world/chunk/chunkManager';
import { getWorldBlock } from '../world/fluid/fluidUtils';
import { BlockType } from '../world/block/blockType';
import { updateClearColor } from './renderer';
import type { RenderSystems } from './gameRenderer';

let overlay: HTMLDivElement | null = null;

function setOverlay(active: boolean): void {
  if (active && !overlay) {
    overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;top:0;left:0;width:100%;height:100%;' +
      'background:rgba(10,30,80,0.35);pointer-events:none;z-index:5;';
    document.body.appendChild(overlay);
  } else if (!active && overlay) {
    overlay.remove();
    overlay = null;
  }
}

export function isPlayerUnderwater(
  cm: ChunkManager,
  pos: { x: number; y: number; z: number },
): boolean {
  const eyeY = pos.y + 1.6;
  const block = getWorldBlock(cm, Math.floor(pos.x), Math.floor(eyeY), Math.floor(pos.z));
  return block === BlockType.WATER || block === BlockType.FLOWING_WATER;
}

export function applyUnderwaterFog(rs: RenderSystems): void {
  const fog = rs.scenes.worldScene.fog as THREE.Fog;
  fog.near = 0;
  fog.far = 16;
  fog.color.set(0x0a1e50);
  rs.material.uniforms['uFogColor'].value.set(0x0a1e50);
  rs.waterMaterial.uniforms['uFogColor'].value.set(0x0a1e50);
  rs.material.uniforms['uFogNear'].value = 0;
  rs.material.uniforms['uFogFar'].value = 16;
  rs.waterMaterial.uniforms['uFogNear'].value = 0;
  rs.waterMaterial.uniforms['uFogFar'].value = 16;
  updateClearColor(rs.rdr, new THREE.Color(0x0a1e50));
}

export function updateUnderwaterOverlay(active: boolean): void {
  setOverlay(active);
}

// ── Lava overlay ──

let lavaOverlay: HTMLDivElement | null = null;

function setLavaOverlay(active: boolean): void {
  if (active && !lavaOverlay) {
    lavaOverlay = document.createElement('div');
    lavaOverlay.style.cssText =
      'position:fixed;top:0;left:0;width:100%;height:100%;' +
      'background:rgba(200,80,10,0.55);pointer-events:none;z-index:5;';
    document.body.appendChild(lavaOverlay);
  } else if (!active && lavaOverlay) {
    lavaOverlay.remove();
    lavaOverlay = null;
  }
}

export function isPlayerInLava(
  cm: ChunkManager,
  pos: { x: number; y: number; z: number },
): boolean {
  const eyeY = pos.y + 1.6;
  const block = getWorldBlock(cm, Math.floor(pos.x), Math.floor(eyeY), Math.floor(pos.z));
  return block === BlockType.LAVA || block === BlockType.FLOWING_LAVA;
}

export function updateLavaOverlay(active: boolean): void {
  setLavaOverlay(active);
}
