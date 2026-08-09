/**
 * @file ambientMusic.ts
 * @description Procedural ambient music: pentatonic Web Audio notes over drones, with long random pauses
 * @author Tomi-Tom
 */

import { getCtx } from './audioEngine';

/** Procedural ambient music using Web Audio oscillators with pentatonic melodies. */

// Pentatonic scale (C, D, E, G, A) across 2 octaves
const PENTATONIC = [
  130.81,
  146.83,
  164.81,
  196.0,
  220.0, // C3-A3
  261.63,
  293.66,
  329.63,
  392.0,
  440.0, // C4-A4
];

let musicGain: GainNode | null = null;
let isPlaying = false;
let pauseTimer = 0;
let trackTimer = 0;
let noteTimer = 0;
let musicVolume = 0.5;

const PAUSE_MIN = 180; // 3 minutes
const PAUSE_MAX = 480; // 8 minutes
const TRACK_DURATION_MIN = 30;
const TRACK_DURATION_MAX = 90;
const NOTE_DURATION = 2.5;

let currentTrackDuration = 0;

export function setMusicVolume(v: number): void {
  musicVolume = Math.max(0, Math.min(1, v));
  if (musicGain) musicGain.gain.value = musicVolume * 0.08;
}

function ensureGain(): GainNode {
  if (!musicGain) {
    const ctx = getCtx();
    musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(ctx.destination);
  }
  return musicGain;
}

function playNote(freq: number, duration: number): void {
  const ctx = getCtx();
  const gain = ensureGain();

  // Melody oscillator
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;

  const noteGain = ctx.createGain();
  const now = ctx.currentTime;
  noteGain.gain.setValueAtTime(0, now);
  noteGain.gain.linearRampToValueAtTime(musicVolume * 0.08, now + 0.5);
  noteGain.gain.setValueAtTime(musicVolume * 0.08, now + duration - 0.8);
  noteGain.gain.linearRampToValueAtTime(0, now + duration);

  osc.connect(noteGain).connect(gain);
  osc.start(now);
  osc.stop(now + duration);
}

function playDrone(freq: number, duration: number): void {
  const ctx = getCtx();
  const gain = ensureGain();

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;

  const droneGain = ctx.createGain();
  const now = ctx.currentTime;
  droneGain.gain.setValueAtTime(0, now);
  droneGain.gain.linearRampToValueAtTime(musicVolume * 0.03, now + 3);
  droneGain.gain.setValueAtTime(musicVolume * 0.03, now + duration - 3);
  droneGain.gain.linearRampToValueAtTime(0, now + duration);

  osc.connect(droneGain).connect(gain);
  osc.start(now);
  osc.stop(now + duration);
}

function startTrack(): void {
  isPlaying = true;
  currentTrackDuration =
    TRACK_DURATION_MIN + Math.random() * (TRACK_DURATION_MAX - TRACK_DURATION_MIN);
  trackTimer = 0;
  noteTimer = 0;

  // Start a low drone
  const droneFreq = 65 + Math.random() * 55; // 65-120 Hz
  playDrone(droneFreq, currentTrackDuration);

  // Fade in master gain
  const gain = ensureGain();
  const ctx = getCtx();
  gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 3);
}

function stopTrack(): void {
  isPlaying = false;
  pauseTimer = 0;

  if (musicGain) {
    const ctx = getCtx();
    musicGain.gain.setValueAtTime(musicGain.gain.value, ctx.currentTime);
    musicGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 3);
  }
}

export function updateAmbientMusic(dt: number): void {
  try {
    getCtx();
  } catch {
    return;
  }

  if (!isPlaying) {
    pauseTimer += dt;
    const targetPause = PAUSE_MIN + Math.random() * (PAUSE_MAX - PAUSE_MIN);
    if (pauseTimer >= targetPause) {
      startTrack();
    }
    return;
  }

  trackTimer += dt;
  if (trackTimer >= currentTrackDuration) {
    stopTrack();
    return;
  }

  noteTimer += dt;
  if (noteTimer >= NOTE_DURATION) {
    noteTimer = 0;
    // Pick a random pentatonic note
    const note = PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)];
    const duration = 2 + Math.random() * 2;
    playNote(note, duration);
  }
}

export function stopAmbientMusic(): void {
  stopTrack();
}
