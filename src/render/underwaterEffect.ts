/**
 * @file underwaterEffect.ts
 * @description Underwater and lava screen effects: submersion tests, fog blending and tinted overlays
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { ChunkManager } from '../world/chunk/chunkManager';
import { getWorldBlock } from '../world/fluid/fluidUtils';
import { BlockType } from '../world/block/blockType';
import { updateClearColor } from './renderer';
import type { RenderSystems } from './gameRenderer';

// ── Underwater transition state ──

let overlay: HTMLDivElement | null = null;
let _uwIntensity = 0; // 0 = fully above water, 1 = fully underwater
const UW_FADE_IN_SPEED = 8; // fast fade in (seconds⁻¹)
const UW_FADE_OUT_SPEED = 3; // slower fade out (seconds⁻¹)
const UW_FOG_COLOR = new THREE.Color(0x0a1e50);
const _blendedFog = new THREE.Color();

function ensureOverlay(): HTMLDivElement {
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;top:0;left:0;width:100%;height:100%;' + 'pointer-events:none;z-index:5;';
    document.body.appendChild(overlay);
  }
  return overlay;
}

function removeOverlay(): void {
  if (overlay) {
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

/**
 * Call every frame. Smoothly blends underwater fog/overlay based on whether
 * the player is currently submerged. Effects fade out when leaving water.
 */
export function applyUnderwaterEffect(rs: RenderSystems, underwater: boolean, dt: number): void {
  // Lerp intensity toward target
  const target = underwater ? 1 : 0;
  const speed = underwater ? UW_FADE_IN_SPEED : UW_FADE_OUT_SPEED;
  _uwIntensity += (target - _uwIntensity) * Math.min(1, speed * dt);
  // Snap to 0 when very close to avoid lingering artifacts
  if (_uwIntensity < 0.005) _uwIntensity = 0;

  // Nothing to do if fully above water
  if (_uwIntensity === 0) {
    removeOverlay();
    return;
  }

  const t = _uwIntensity;

  // ── Fog blend ──
  const fog = rs.scenes.worldScene.fog as THREE.Fog;
  // Blend fog color: current sky fog → underwater fog
  _blendedFog.copy(fog.color).lerp(UW_FOG_COLOR, t);
  fog.color.copy(_blendedFog);
  // Blend fog distances
  fog.near = fog.near * (1 - t) + 0 * t;
  fog.far = fog.far * (1 - t) + 16 * t;

  // Sync shader uniforms
  rs.material.uniforms['uFogColor'].value.copy(_blendedFog);
  rs.waterMaterial.uniforms['uFogColor'].value.copy(_blendedFog);
  rs.material.uniforms['uFogNear'].value = fog.near;
  rs.material.uniforms['uFogFar'].value = fog.far;
  rs.waterMaterial.uniforms['uFogNear'].value = fog.near;
  rs.waterMaterial.uniforms['uFogFar'].value = fog.far;

  // Clear color
  updateClearColor(rs.rdr, _blendedFog);

  // ── Overlay ──
  const el = ensureOverlay();
  el.style.background = `rgba(10,30,80,${(0.35 * t).toFixed(3)})`;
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
