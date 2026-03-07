#!/usr/bin/env node
/**
 * generate-sounds.js
 *
 * Generates all game SFX as 44100 Hz mono 16-bit WAV files into
 * public/assets/sounds/. Uses the same synthesis logic as the old runtime
 * SoundEngine, but pre-renders everything at build time.
 *
 * Usage: node scripts/generate-sounds.js   (or: npm run gen-sounds)
 */

import zlib from 'zlib'; // eslint-disable-line no-unused-vars
import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR   = path.join(__dirname, '..', 'public', 'assets', 'sounds');
const SR        = 44100; // sample rate

// ─── WAV encoder ──────────────────────────────────────────────────────────────

function encodeWAV(samples) {
  const n   = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1,  20);       // PCM
  buf.writeUInt16LE(1,  22);       // mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2,  32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

// ─── Biquad filter ────────────────────────────────────────────────────────────

function applyBiquad(input, f0, type, Q) {
  const omega = 2 * Math.PI * f0 / SR;
  const cosW  = Math.cos(omega);
  const sinW  = Math.sin(omega);
  const alpha = sinW / (2 * Q);

  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'lowpass':
      b0 = (1 - cosW) / 2; b1 = 1 - cosW;        b2 = (1 - cosW) / 2;
      a0 = 1 + alpha;      a1 = -2 * cosW;        a2 = 1 - alpha;
      break;
    case 'highpass':
      b0 = (1 + cosW) / 2; b1 = -(1 + cosW);     b2 = (1 + cosW) / 2;
      a0 = 1 + alpha;      a1 = -2 * cosW;        a2 = 1 - alpha;
      break;
    case 'bandpass':
    default:
      b0 = alpha;          b1 = 0;                b2 = -alpha;
      a0 = 1 + alpha;      a1 = -2 * cosW;        a2 = 1 - alpha;
      break;
  }
  b0/=a0; b1/=a0; b2/=a0; a1/=a0; a2/=a0;

  const out = new Float32Array(input.length);
  let x1=0, x2=0, y1=0, y2=0;
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i];
    const y0 = b0*x0 + b1*x1 + b2*x2 - a1*y1 - a2*y2;
    out[i] = y0;
    x2=x1; x1=x0; y2=y1; y1=y0;
  }
  return out;
}

// ─── DSP primitives ───────────────────────────────────────────────────────────

/**
 * Synthesise an oscillator with exponential-decay envelope.
 * Mirrors the Web Audio `tone(freq, dur, type, vol, freqEnd, delay)` call.
 */
function makeTone(freq, dur, type='sine', vol=0.25, freqEnd, delay=0) {
  const dSmp  = Math.floor(delay * SR);
  const nSmp  = Math.ceil(dur   * SR);
  const total = dSmp + nSmp + Math.ceil(0.03 * SR);
  const out   = new Float32Array(total);
  const atk   = Math.ceil(0.005 * SR);

  let phase = 0;
  for (let i = 0; i < nSmp; i++) {
    const t = i / SR;
    // Exponential frequency sweep (matches Web Audio exponentialRamp)
    const f = (freqEnd !== undefined && freqEnd > 0)
      ? freq * Math.pow(Math.max(freqEnd, 1) / freq, t / dur)
      : freq;

    phase += 2 * Math.PI * f / SR;
    const p01 = ((phase / (2 * Math.PI)) % 1 + 1) % 1;

    let sample;
    switch (type) {
      case 'sawtooth': sample = 2 * p01 - 1; break;
      case 'triangle': sample = 1 - 4 * Math.abs(p01 - 0.5); break;
      default:         sample = Math.sin(phase);
    }

    // Attack + exponential decay to silence
    const env = i < atk
      ? vol * (i / atk)
      : vol * Math.pow(0.0001 / vol, (i - atk) / (nSmp - atk));

    out[dSmp + i] += sample * env;
  }
  return out;
}

/**
 * Synthesise filtered noise with exponential-decay envelope.
 * Mirrors the Web Audio `noise(dur, vol, filterHz, filterType, filterQ, delay, attackTime)` call.
 */
function makeNoise(dur, vol=0.25, filterHz, filterType='bandpass', filterQ=1, delay=0, attackTime=0.005) {
  const dSmp  = Math.floor(delay * SR);
  const nSmp  = Math.ceil(dur   * SR);
  const total = dSmp + nSmp + Math.ceil(0.1 * SR);
  const atk   = Math.ceil(attackTime * SR);
  const out   = new Float32Array(total);

  const raw = new Float32Array(nSmp);
  for (let i = 0; i < nSmp; i++) raw[i] = Math.random() * 2 - 1;

  const filtered = filterHz !== undefined
    ? applyBiquad(raw, filterHz, filterType, filterQ)
    : raw;

  for (let i = 0; i < nSmp; i++) {
    const env = i < atk
      ? vol * (i / atk)
      : vol * Math.pow(0.0001 / vol, (i - atk) / (nSmp - atk));
    out[dSmp + i] += filtered[i] * env;
  }
  return out;
}

/** Mix multiple sample arrays (same as all calling .connect(destination)). */
function mix(...arrays) {
  const len = Math.max(0, ...arrays.map(a => a.length));
  const out = new Float32Array(len);
  for (const arr of arrays)
    for (let i = 0; i < arr.length; i++) out[i] += arr[i];
  return out;
}

// ─── Sound definitions ────────────────────────────────────────────────────────
// Each key becomes <key>.wav in OUT_DIR.
// Parameters match the original SoundEngine method bodies exactly.

const SOUNDS = {

  // ── Footsteps ───────────────────────────────────────────────────────────────
  step_grass:  mix(makeNoise(0.08, 0.16, 480,  'bandpass', 1.4),
                   makeTone( 78,  0.06, 'sine', 0.07)),
  step_stone:  mix(makeNoise(0.05, 0.20, 1800, 'highpass', 0.8),
                   makeTone( 115, 0.04, 'sine', 0.09)),
  step_wood:   mix(makeNoise(0.07, 0.17, 860,  'bandpass', 1.8),
                   makeTone( 175, 0.05, 'sine', 0.11)),
  step_sand:   makeNoise(0.14, 0.13, 290, 'lowpass', 0.9),
  step_gravel: mix(makeNoise(0.09, 0.18, 380, 'bandpass', 0.8),
                   makeNoise(0.04, 0.11, 750, 'bandpass', 1,   0.025)),

  // ── Player movement ─────────────────────────────────────────────────────────
  player_jump: mix(makeTone( 190, 0.11, 'sine', 0.11, 270),
                   makeNoise(0.05, 0.09, 580, 'highpass', 1)),
  player_land: mix(makeNoise(0.11, 0.26, 280, 'lowpass',  1),
                   makeTone(  85, 0.09, 'sine', 0.17)),

  // ── Player combat ───────────────────────────────────────────────────────────
  player_swing: makeNoise(0.06, 0.14, 1900, 'highpass', 0.8),
  player_hit:   mix(makeNoise(0.05, 0.22, 780, 'bandpass', 1.8),
                    makeTone( 155, 0.06, 'sine', 0.13)),
  player_hurt:  mix(makeNoise(0.07, 0.28, 580, 'bandpass', 1),
                    makeTone( 195, 0.13, 'sawtooth', 0.13, 75)),

  // ── Block break ─────────────────────────────────────────────────────────────
  block_break_stone:  mix(makeNoise(0.14, 0.30, 780,  'bandpass', 1),
                          makeTone( 145, 0.12, 'sine', 0.17, 75)),
  block_break_dirt:   mix(makeNoise(0.12, 0.26, 380,  'bandpass', 1.1),
                          makeTone(  95, 0.10, 'sine', 0.11)),
  block_break_wood:   mix(makeNoise(0.10, 0.26, 680,  'bandpass', 1.8),
                          makeTone( 215, 0.08, 'sine', 0.13, 155)),
  block_break_sand:   mix(makeNoise(0.12, 0.20, 270,  'lowpass',  0.9),
                          makeTone(  80, 0.08, 'sine', 0.10)),
  block_break_gravel: mix(makeNoise(0.12, 0.20, 270,  'lowpass',  0.9),
                          makeTone(  80, 0.08, 'sine', 0.10)),
  block_break_glass:  mix(makeNoise(0.07, 0.26, 3800, 'highpass', 2),
                          makeTone( 780, 0.05, 'sine', 0.09, 380)),
  block_break_leaves: makeNoise(0.10, 0.16, 560, 'bandpass', 0.7),

  // ── Block place ─────────────────────────────────────────────────────────────
  block_place_stone:  mix(makeNoise(0.06, 0.22, 1150, 'bandpass', 1.4),
                          makeTone( 195, 0.05, 'sine', 0.11)),
  block_place_dirt:   mix(makeNoise(0.07, 0.20, 560,  'bandpass', 1),
                          makeTone( 115, 0.06, 'sine', 0.09)),
  block_place_wood:   mix(makeNoise(0.06, 0.20, 860,  'bandpass', 1.8),
                          makeTone( 270, 0.05, 'sine', 0.11)),
  block_place_sand:   makeNoise(0.08, 0.17, 320, 'lowpass', 0.9),
  block_place_gravel: makeNoise(0.08, 0.17, 320, 'lowpass', 0.9),
  block_place_glass:  mix(makeNoise(0.05, 0.20, 2800, 'highpass', 1.8),
                          makeTone( 580, 0.04, 'sine', 0.08)),
  block_place_leaves: mix(makeNoise(0.05, 0.19, 750,  'bandpass', 1.1),
                          makeTone( 155, 0.05, 'sine', 0.09)),

  // ── UI ──────────────────────────────────────────────────────────────────────
  ui_pickup:          mix(makeTone(660, 0.07, 'sine', 0.17),
                          makeTone(880, 0.07, 'sine', 0.15, undefined, 0.07)),
  ui_inventory_open:  mix(makeNoise(0.08, 0.16, 480, 'bandpass', 1.4),
                          makeTone( 290, 0.08, 'sine', 0.09)),
  ui_inventory_close: mix(makeNoise(0.06, 0.14, 380, 'bandpass', 1.4),
                          makeTone( 230, 0.06, 'sine', 0.07)),

  // ── Mob: Zombie ─────────────────────────────────────────────────────────────
  mob_zombie_idle:   mix(makeTone(135, 0.55, 'sawtooth', 0.20, 115),
                         makeTone(140, 0.32, 'sawtooth', 0.08, 122,  0.16)),
  mob_zombie_hurt:   mix(makeNoise(0.06, 0.26, 480, 'bandpass', 1),
                         makeTone( 175, 0.15, 'sawtooth', 0.17, 75)),
  mob_zombie_death:  mix(makeTone( 140, 0.65, 'sawtooth', 0.21, 45),
                         makeNoise(0.22, 0.18, 280, 'lowpass',  1, 0.12)),
  mob_zombie_attack: mix(makeNoise(0.04, 0.20, 780, 'bandpass', 2),
                         makeTone( 175, 0.07, 'sawtooth', 0.15)),

  // ── Mob: Creeper ────────────────────────────────────────────────────────────
  mob_creeper_idle:   makeNoise(0.35, 0.17, 1300, 'highpass', 0.7, 0, 0.28),
  mob_creeper_attack: mix(makeNoise(0.45, 0.48, 180,  'lowpass',  0.8),
                          makeTone(  55, 0.38, 'sawtooth', 0.26, 28),
                          makeNoise(0.22, 0.32, 2200, 'highpass', 1, 0.06)),
  mob_creeper_hurt:   makeNoise(0.05, 0.18, 1000, 'highpass', 1),
  mob_creeper_death:  makeNoise(0.55, 0.38, 280, 'lowpass', 0.8, 0, 0.18),

  // ── Mob: Skeleton ───────────────────────────────────────────────────────────
  mob_skeleton_idle:   mix(makeNoise(0.035, 0.20, 3100, 'highpass', 2),
                           makeNoise(0.028, 0.16, 2600, 'highpass', 2, 0.055),
                           makeNoise(0.030, 0.13, 3500, 'highpass', 2, 0.100)),
  mob_skeleton_attack: mix(makeNoise(0.13, 0.16, 2100, 'highpass', 0.5, 0, 0.01),
                           makeTone( 580, 0.10, 'sine', 0.07, 190)),
  mob_skeleton_hurt:   mix(makeNoise(0.05, 0.18, 2100, 'highpass', 1.4),
                           makeTone( 390, 0.07, 'sine', 0.09, 190)),
  mob_skeleton_death:  mix(makeNoise(0.07, 0.26, 1600, 'highpass', 1),
                           makeNoise(0.05, 0.19, 2600, 'highpass', 1, 0.06),
                           makeNoise(0.05, 0.14, 3200, 'highpass', 1, 0.11)),

  // ── Mob: Cow ────────────────────────────────────────────────────────────────
  mob_cow_idle:  mix(makeTone(128, 0.65, 'sawtooth', 0.21, 108),
                     makeTone(192, 0.32, 'sawtooth', 0.07, 183, 0.06)),
  mob_cow_hurt:  makeTone(155, 0.32, 'sawtooth', 0.19, 85),
  mob_cow_death: makeTone(118, 0.65, 'sawtooth', 0.21, 55),

  // ── Mob: Pig ────────────────────────────────────────────────────────────────
  mob_pig_idle:  mix(makeTone(375, 0.10, 'sine', 0.17, 295),
                     makeTone(315, 0.10, 'sine', 0.13, 275, 0.14)),
  mob_pig_hurt:  makeTone(490, 0.15, 'sine', 0.19, 195),
  mob_pig_death: makeTone(390, 0.42, 'sine', 0.19, 145),

  // ── Mob: Sheep ──────────────────────────────────────────────────────────────
  mob_sheep_idle:  mix(makeTone(315, 0.19, 'triangle', 0.15, 295),
                       makeTone(285, 0.32, 'triangle', 0.17, 275, 0.13)),
  mob_sheep_hurt:  makeTone(370, 0.21, 'triangle', 0.17, 275),
  mob_sheep_death: makeTone(295, 0.48, 'triangle', 0.17, 195),

  // ── Mob: Chicken ────────────────────────────────────────────────────────────
  mob_chicken_idle:  mix(makeTone(740, 0.055, 'sine', 0.13, 670),
                         makeTone(810, 0.048, 'sine', 0.11, 740, 0.09)),
  mob_chicken_hurt:  makeTone(880, 0.10, 'sine', 0.17, 390),
  mob_chicken_death: mix(makeTone( 690, 0.26, 'sine', 0.17, 290),
                         makeNoise(0.12, 0.11, 1600, 'bandpass', 1, 0.06)),
};

// ─── Write WAV files ──────────────────────────────────────────────────────────

fs.mkdirSync(OUT_DIR, { recursive: true });

// Remove any old files
for (const f of fs.readdirSync(OUT_DIR)) fs.rmSync(path.join(OUT_DIR, f));

let written = 0;
for (const [name, samples] of Object.entries(SOUNDS)) {
  const file = path.join(OUT_DIR, `${name}.wav`);
  fs.writeFileSync(file, encodeWAV(samples));
  const ms = Math.round(samples.length / SR * 1000);
  console.log(`  ${name}.wav  (${ms} ms)`);
  written++;
}

console.log(`\n✓ ${written} WAV files written to ${OUT_DIR}`);
