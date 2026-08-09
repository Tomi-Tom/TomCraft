/** Procedural sound generators for block interactions and movement.
 *
 * @author Tomi-Tom
 */

import type { SoundMaterial } from './soundMappings';
import { getCtx, generateNoise, generateTone, playProceduralBuffer } from './audioEngine';

// ── Material filter parameters ──

interface MaterialParams {
  lowFreq: number;
  highFreq: number;
  duration: number;
  toneFreq?: number;
  toneType?: 'sine' | 'square' | 'triangle';
  toneMix?: number;
}

const DIG_PARAMS: Record<string, MaterialParams> = {
  stone: { lowFreq: 300, highFreq: 4000, duration: 0.15 },
  wood: { lowFreq: 150, highFreq: 3000, duration: 0.12, toneFreq: 200, toneMix: 0.2 },
  grass: { lowFreq: 400, highFreq: 6000, duration: 0.1 },
  dirt: { lowFreq: 400, highFreq: 6000, duration: 0.1 },
  sand: { lowFreq: 1000, highFreq: 10000, duration: 0.08 },
  gravel: { lowFreq: 200, highFreq: 8000, duration: 0.13 },
  glass: { lowFreq: 2000, highFreq: 12000, duration: 0.2, toneFreq: 4000, toneMix: 0.3 },
  snow: { lowFreq: 600, highFreq: 8000, duration: 0.08 },
  cloth: { lowFreq: 300, highFreq: 5000, duration: 0.08 },
  wet_grass: { lowFreq: 500, highFreq: 7000, duration: 0.1 },
};

const STEP_PARAMS: Record<string, MaterialParams> = {
  stone: { lowFreq: 400, highFreq: 3000, duration: 0.06 },
  wood: { lowFreq: 200, highFreq: 2500, duration: 0.05, toneFreq: 150, toneMix: 0.15 },
  grass: { lowFreq: 500, highFreq: 5000, duration: 0.05 },
  dirt: { lowFreq: 500, highFreq: 5000, duration: 0.05 },
  sand: { lowFreq: 1500, highFreq: 10000, duration: 0.04 },
  gravel: { lowFreq: 300, highFreq: 6000, duration: 0.06 },
  glass: { lowFreq: 400, highFreq: 3000, duration: 0.06 },
  snow: { lowFreq: 800, highFreq: 8000, duration: 0.04 },
  cloth: { lowFreq: 400, highFreq: 4000, duration: 0.04 },
  wet_grass: { lowFreq: 600, highFreq: 6000, duration: 0.05 },
};

// ── Cached procedural buffers ──

const digCache = new Map<string, AudioBuffer>();
const stepCache = new Map<string, AudioBuffer>();
let placeBuffer: AudioBuffer | null = null;
let hitBuffer: AudioBuffer | null = null;

function getOrCreateBuffer(
  cache: Map<string, AudioBuffer>,
  material: string,
  params: Record<string, MaterialParams>,
): AudioBuffer {
  const cached = cache.get(material);
  if (cached) return cached;
  const p = params[material] ?? params['stone'];
  let buf = generateNoise(p.duration, p.lowFreq, p.highFreq);
  if (p.toneFreq && p.toneMix) {
    buf = mixBuffers(buf, generateTone(p.duration, p.toneFreq, p.toneType), p.toneMix);
  }
  cache.set(material, buf);
  return buf;
}

function mixBuffers(a: AudioBuffer, b: AudioBuffer, bMix: number): AudioBuffer {
  const c = getCtx();
  const len = Math.min(a.length, b.length);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const out = buf.getChannelData(0);
  const da = a.getChannelData(0);
  const db = b.getChannelData(0);
  const aMix = 1 - bMix;
  for (let i = 0; i < len; i++) out[i] = da[i] * aMix + db[i] * bMix;
  return buf;
}

// ── Public API ──

export function playProceduralDig(material: SoundMaterial): void {
  const buf = getOrCreateBuffer(digCache, material, DIG_PARAMS);
  playProceduralBuffer(buf, 0.7, 0.1, 'dig');
}

export function playProceduralStep(material: SoundMaterial): void {
  const buf = getOrCreateBuffer(stepCache, material, STEP_PARAMS);
  playProceduralBuffer(buf, 0.3, 0.12, 'step');
}

export function playProceduralPlace(): void {
  if (!placeBuffer) {
    placeBuffer = generateNoise(0.1, 100, 2000);
  }
  playProceduralBuffer(placeBuffer, 0.5, 0.08, 'dig');
}

export function playProceduralHit(): void {
  if (!hitBuffer) {
    hitBuffer = generateNoise(0.08, 200, 3000);
  }
  playProceduralBuffer(hitBuffer, 0.6, 0.1, 'hurt');
}
