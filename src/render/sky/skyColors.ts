import * as THREE from 'three';

const SKY_NIGHT = new THREE.Color(0x02020e);
const SKY_DUSK = new THREE.Color(0xc05820);
const SKY_DAY = new THREE.Color(0x87ceeb);

const _scratch = new THREE.Color();

export function getSkyColor(daylight: number): THREE.Color {
  if (daylight > 0.4) {
    return _scratch.copy(SKY_DUSK).lerp(SKY_DAY, (daylight - 0.4) / 0.6);
  }
  return _scratch.copy(SKY_NIGHT).lerp(SKY_DUSK, daylight / 0.4);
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
  return 0.55 + daylight * 0.25;
}

export function getStarOpacity(daylight: number): number {
  return Math.max(0, Math.min(1, (0.3 - daylight) / 0.3));
}
