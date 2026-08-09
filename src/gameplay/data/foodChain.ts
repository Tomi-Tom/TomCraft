/**
 * @file foodChain.ts
 * @description Ecosystem data: predator/prey maps, hunt styles, nocturnal mobs, territory and symbiosis
 * @author Tomi-Tom
 */

import type { MobType } from '../components/mobTag';

export const PREY_MAP: Partial<Record<MobType, MobType[]>> = {
  wolf: ['sheep', 'rabbit', 'chicken'],
  bear: ['fish', 'rabbit'],
  fox: ['chicken', 'rabbit', 'frog'],
  snake: ['frog', 'rabbit'],
  spider: ['bee', 'bird'],
  // Passive animals (P4-1) — cats prey on small animals, vanilla-like.
  cat: ['chicken', 'rabbit'],
};

export const PREDATOR_MAP: Partial<Record<MobType, MobType[]>> = {};
for (const [pred, preys] of Object.entries(PREY_MAP)) {
  for (const prey of preys) {
    const p = prey as MobType;
    if (!PREDATOR_MAP[p]) PREDATOR_MAP[p] = [];
    const arr = PREDATOR_MAP[p];
    if (arr) arr.push(pred as MobType);
  }
}

export type HuntStyle = 'pack' | 'charge' | 'stealth' | 'ambush' | 'standard';
export const HUNT_STYLES: Partial<Record<MobType, HuntStyle>> = {
  wolf: 'pack',
  bear: 'charge',
  fox: 'stealth',
  snake: 'ambush',
  spider: 'standard',
  cat: 'stealth',
};

export const NOCTURNAL = new Set<MobType>([
  'zombie',
  'skeleton',
  'spider',
  'ghost',
  'bat',
  'enderman',
]);

export function isNocturnal(mt: MobType): boolean {
  return NOCTURNAL.has(mt);
}

export function getTerritoryRadius(mt: MobType): number {
  if (mt === 'wolf' || mt === 'bear') return 30;
  if (mt === 'fox') return 25;
  return 20;
}

export function isPredator(mt: MobType): boolean {
  return PREY_MAP[mt] !== undefined;
}

export function getHungerRate(mt: MobType): number {
  return isPredator(mt) ? 2 : 1;
}

export const PREY_DETECTION_MULTIPLIER = 1.5;

export interface SymbiosisEntry {
  mobA: MobType;
  targetType: 'mob' | 'block';
  targetMob?: MobType;
  behavior: 'ride' | 'pollinate' | 'aquatic' | 'school';
  duration: [number, number];
  hungerReduction: number;
}

export const SYMBIOSES: SymbiosisEntry[] = [
  {
    mobA: 'bird',
    targetType: 'mob',
    targetMob: 'cow',
    behavior: 'ride',
    duration: [10, 20],
    hungerReduction: 0,
  },
  {
    mobA: 'bee',
    targetType: 'block',
    behavior: 'pollinate',
    duration: [5, 8],
    hungerReduction: 10,
  },
  { mobA: 'frog', targetType: 'block', behavior: 'aquatic', duration: [4, 8], hungerReduction: 15 },
  {
    mobA: 'fish',
    targetType: 'mob',
    targetMob: 'fish',
    behavior: 'school',
    duration: [8, 15],
    hungerReduction: 0,
  },
];
