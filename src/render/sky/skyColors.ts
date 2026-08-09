/**
 * @file skyColors.ts
 * @description Daylight-parameterized ramps for sky, fog, cloud tint and opacity, and star opacity
 * @author Tomi-Tom
 */

import * as THREE from 'three';

const SKY_NIGHT = new THREE.Color(0x010118);
const SKY_DAWN = new THREE.Color(0x4a1535);
const SKY_DUSK = new THREE.Color(0xd06830);
const SKY_MORNING = new THREE.Color(0xe8a050);
const SKY_DAY = new THREE.Color(0x87ceeb);

const _scratch = new THREE.Color();

/** Multi-stop sky gradient: night → dawn → dusk → morning → day */
export function getSkyColor(daylight: number): THREE.Color {
  if (daylight > 0.5) {
    return _scratch.copy(SKY_MORNING).lerp(SKY_DAY, (daylight - 0.5) / 0.5);
  }
  if (daylight > 0.3) {
    return _scratch.copy(SKY_DUSK).lerp(SKY_MORNING, (daylight - 0.3) / 0.2);
  }
  if (daylight > 0.15) {
    return _scratch.copy(SKY_DAWN).lerp(SKY_DUSK, (daylight - 0.15) / 0.15);
  }
  return _scratch.copy(SKY_NIGHT).lerp(SKY_DAWN, daylight / 0.15);
}

export function getFogColor(daylight: number): THREE.Color {
  const sky = getSkyColor(daylight);
  // Slight desaturation for fog
  const grey = sky.r * 0.3 + sky.g * 0.59 + sky.b * 0.11;
  return sky.clone().lerp(new THREE.Color(grey, grey, grey), 0.12);
}

export function getCloudTint(daylight: number): [number, number, number] {
  if (daylight > 0.5) return [1, 1, 1];
  if (daylight > 0.2) {
    const t = (daylight - 0.2) / 0.3;
    return [1, 0.6 + t * 0.4, 0.35 + t * 0.65];
  }
  const t = daylight / 0.2;
  return [0.28 + t * 0.72, 0.22 + t * 0.38, 0.28 + t * 0.07];
}

export function getCloudOpacity(daylight: number): number {
  return 0.15 + daylight * 0.6;
}

export function getStarOpacity(daylight: number): number {
  return Math.max(0, Math.min(1, (0.4 - daylight) / 0.35));
}
