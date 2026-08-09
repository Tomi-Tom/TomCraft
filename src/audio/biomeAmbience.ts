/**
 * @file biomeAmbience.ts
 * @description Biome ambience scheduler picking day/night procedural creature and wind cues at random intervals
 * @author Tomi-Tom
 */

import { getCtx, generateNoise, generateTone, playProceduralBuffer } from './audioEngine';

type BiomeName = string;

interface AmbienceProfile {
  sounds: (() => void)[];
  minInterval: number;
  maxInterval: number;
}

let timer = 0;
let currentBiome: BiomeName = '';
let nextPlayTime = 5;

function playBirdChirp(): void {
  const freq = 2000 + Math.random() * 2000;
  const buf = generateTone(0.1 + Math.random() * 0.2, freq, 'sine');
  playProceduralBuffer(buf, 0.12, 0.15, 'ambience');
}

function playWindGust(): void {
  const buf = generateNoise(1.5 + Math.random() * 1.5, 200, 800);
  playProceduralBuffer(buf, 0.08, 0.1, 'ambience');
}

function playCricket(): void {
  const buf = generateTone(0.08, 4500 + Math.random() * 1500, 'square');
  playProceduralBuffer(buf, 0.06, 0.2, 'ambience');
}

function playFrogCroak(): void {
  const buf = generateTone(0.15, 180 + Math.random() * 100, 'sine');
  playProceduralBuffer(buf, 0.1, 0.15, 'ambience');
}

function playSandWhisper(): void {
  const buf = generateNoise(0.8 + Math.random() * 0.8, 1000, 6000);
  playProceduralBuffer(buf, 0.04, 0.1, 'ambience');
}

function playOwlHoot(): void {
  const buf = generateTone(0.3, 400 + Math.random() * 100, 'sine');
  playProceduralBuffer(buf, 0.08, 0.1, 'ambience');
}

const PROFILES: Record<string, AmbienceProfile> = {
  FOREST: { sounds: [playBirdChirp, playBirdChirp, playWindGust], minInterval: 6, maxInterval: 15 },
  BIRCH_FOREST: { sounds: [playBirdChirp, playBirdChirp], minInterval: 8, maxInterval: 16 },
  TAIGA: { sounds: [playWindGust, playBirdChirp], minInterval: 10, maxInterval: 20 },
  MOUNTAIN: { sounds: [playWindGust, playWindGust], minInterval: 8, maxInterval: 18 },
  DESERT: { sounds: [playSandWhisper], minInterval: 15, maxInterval: 25 },
  SNOW: { sounds: [playWindGust], minInterval: 10, maxInterval: 20 },
  PLAINS: { sounds: [playBirdChirp, playCricket], minInterval: 8, maxInterval: 18 },
  SWAMP: { sounds: [playFrogCroak, playFrogCroak, playCricket], minInterval: 4, maxInterval: 10 },
  JUNGLE: {
    sounds: [playBirdChirp, playBirdChirp, playFrogCroak],
    minInterval: 4,
    maxInterval: 10,
  },
  SAVANNA: { sounds: [playWindGust, playCricket], minInterval: 10, maxInterval: 20 },
};

const NIGHT_PROFILES: Record<string, AmbienceProfile> = {
  PLAINS: { sounds: [playCricket, playCricket, playOwlHoot], minInterval: 5, maxInterval: 12 },
  FOREST: { sounds: [playCricket, playOwlHoot], minInterval: 6, maxInterval: 14 },
};

function getProfile(biome: string, isNight: boolean): AmbienceProfile | null {
  if (isNight) {
    const nightProfile = NIGHT_PROFILES[biome];
    if (nightProfile) return nightProfile;
  }
  return PROFILES[biome] ?? null;
}

function randomInterval(profile: AmbienceProfile): number {
  return profile.minInterval + Math.random() * (profile.maxInterval - profile.minInterval);
}

export function updateBiomeAmbience(dt: number, biome: string, isNight: boolean): void {
  // Ensure AudioContext exists
  try {
    getCtx();
  } catch {
    return;
  }

  if (biome !== currentBiome) {
    currentBiome = biome;
    nextPlayTime = 2 + Math.random() * 3;
    timer = 0;
  }

  timer += dt;
  if (timer < nextPlayTime) return;
  timer = 0;

  const profile = getProfile(biome, isNight);
  if (!profile || profile.sounds.length === 0) return;

  const sound = profile.sounds[Math.floor(Math.random() * profile.sounds.length)];
  sound();
  nextPlayTime = randomInterval(profile);
}
