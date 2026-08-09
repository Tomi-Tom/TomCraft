/**
 * @file ambientSpawners.ts
 * @description Spawn factories and data types for ambient wind streaks, dust motes and fireflies
 * @author Tomi-Tom
 */

const WIND_RADIUS = 20;
const DUST_RADIUS = 15;

export { WIND_RADIUS, DUST_RADIUS };

function rng(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function spread(radius: number, cx: number): number {
  return cx + (Math.random() - 0.5) * 2 * radius;
}

export interface WindStreak {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface DustMote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  phase: number;
}

export interface Firefly {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  phase: number;
  timer: number;
}

export function spawnWind(px: number, py: number, pz: number): WindStreak {
  const speed = rng(8, 12),
    angle = rng(-0.3, 0.3);
  return {
    x: spread(WIND_RADIUS, px),
    y: py + rng(-5, 10),
    z: spread(WIND_RADIUS, pz),
    vx: Math.cos(angle) * speed,
    vy: rng(-0.5, 0.5),
    vz: Math.sin(angle) * speed * 0.4,
    life: 0,
    maxLife: rng(1, 2),
  };
}

export function spawnDust(px: number, py: number, pz: number): DustMote {
  return {
    x: spread(DUST_RADIUS, px),
    y: py + rng(0, 8),
    z: spread(DUST_RADIUS, pz),
    vx: rng(-0.2, 0.2),
    vy: rng(0.1, 0.3),
    vz: rng(-0.2, 0.2),
    life: 0,
    maxLife: rng(3, 6),
    phase: Math.random() * Math.PI * 2,
  };
}

export function spawnFirefly(px: number, py: number, pz: number): Firefly {
  return {
    x: spread(DUST_RADIUS, px),
    y: py + rng(-2, 5),
    z: spread(DUST_RADIUS, pz),
    vx: rng(-0.3, 0.3),
    vy: rng(-0.1, 0.1),
    vz: rng(-0.3, 0.3),
    life: 0,
    maxLife: rng(4, 8),
    phase: Math.random() * Math.PI * 2,
    timer: rng(0.5, 2),
  };
}

export { rng };
