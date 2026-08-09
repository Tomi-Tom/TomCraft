/** Low-level Web Audio playback engine with procedural sound generation.
 *
 * @author Tomi-Tom
 */

let ctx: AudioContext | null = null;
const bufferCache = new Map<string, AudioBuffer>();
const pendingLoads = new Map<string, Promise<AudioBuffer | null>>();

let masterVolume = 1.0;
let sfxVolume = 1.0;

export function setMasterVolume(v: number): void {
  masterVolume = Math.max(0, Math.min(1, v));
}
export function setSfxVolume(v: number): void {
  sfxVolume = Math.max(0, Math.min(1, v));
}

export function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export async function loadBuffer(path: string): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(path);
  if (cached) return cached;
  const pending = pendingLoads.get(path);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const resp = await fetch(path);
      if (!resp.ok) return null;
      const buf = await getCtx().decodeAudioData(await resp.arrayBuffer());
      bufferCache.set(path, buf);
      return buf;
    } catch {
      return null;
    } finally {
      pendingLoads.delete(path);
    }
  })();

  pendingLoads.set(path, promise);
  return promise;
}

/** Tracks when each channel will be free (audioContext time). */
const channelBusy = new Map<string, number>();

/** Active source nodes — tracked so they can be stopped on game shutdown. */
const activeSources = new Set<AudioBufferSourceNode>();

function playBuffer(
  buf: AudioBuffer,
  volume: number,
  pitchVariation: number,
  channel?: string,
  basePitch = 1.0,
): void {
  const c = getCtx();
  if (channel) {
    const busyUntil = channelBusy.get(channel) ?? 0;
    if (c.currentTime < busyUntil) return;
    const rate = basePitch + (Math.random() * 2 - 1) * pitchVariation;
    channelBusy.set(channel, c.currentTime + buf.duration / rate);
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = basePitch + (Math.random() * 2 - 1) * pitchVariation;
  const gain = c.createGain();
  gain.gain.value = volume * sfxVolume * masterVolume;
  src.connect(gain).connect(c.destination);
  activeSources.add(src);
  src.onended = (): void => {
    activeSources.delete(src);
    src.disconnect();
    gain.disconnect();
  };
  src.start();
}

/** Suspend the audio context (e.g. on pause menu). Safe to call repeatedly. */
export async function pauseAudio(): Promise<void> {
  if (ctx && ctx.state === 'running') await ctx.suspend();
}

/** Resume the audio context (e.g. when leaving pause menu). */
export async function resumeAudio(): Promise<void> {
  if (ctx && ctx.state === 'suspended') await ctx.resume();
}

/** Stop and disconnect every active source — used on Game.stop() to release sources cleanly. */
export function disposeAllSources(): void {
  for (const src of activeSources) {
    try {
      src.stop();
    } catch {
      /* already stopped */
    }
    src.disconnect();
  }
  activeSources.clear();
  channelBusy.clear();
}

export async function playSound(
  paths: string[],
  volume = 1.0,
  pitchVariation = 0.05,
  channel?: string,
): Promise<void> {
  const path = paths[Math.floor(Math.random() * paths.length)];
  const buf = await loadBuffer(path);
  if (buf) playBuffer(buf, volume, pitchVariation, channel);
}

/** Play a procedurally generated AudioBuffer directly. */
export function playProceduralBuffer(
  buf: AudioBuffer,
  volume = 1.0,
  pitchVariation = 0.05,
  channel?: string,
  basePitch = 1.0,
): void {
  playBuffer(buf, volume, pitchVariation, channel, basePitch);
}

// ── Procedural sound generation ──

const proceduralCache = new Map<string, AudioBuffer>();

/** Generate a noise-based AudioBuffer (white noise filtered). */
export function generateNoise(duration: number, lowFreq = 200, highFreq = 8000): AudioBuffer {
  const key = `noise:${duration}:${lowFreq}:${highFreq}`;
  const cached = proceduralCache.get(key);
  if (cached) return cached;
  const c = getCtx();
  const rate = c.sampleRate;
  const len = Math.floor(rate * duration);
  const buf = c.createBuffer(1, len, rate);
  const data = buf.getChannelData(0);
  fillFilteredNoise(data, len, rate, highFreq);
  applyHighPass(data, len, rate, lowFreq);
  normalizeBuffer(data);
  proceduralCache.set(key, buf);
  return buf;
}

function fillFilteredNoise(data: Float32Array, len: number, rate: number, highFreq: number): void {
  const avgLen = Math.max(1, Math.floor(rate / highFreq));
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += Math.random() * 2 - 1;
    if (i >= avgLen) sum -= Math.random() * 2 - 1;
    data[i] = (sum / avgLen) * envelopeAt(i, len);
  }
}

function applyHighPass(data: Float32Array, len: number, rate: number, lowFreq: number): void {
  const hpLen = Math.max(1, Math.floor(rate / lowFreq));
  let hpSum = 0;
  for (let i = 0; i < len; i++) {
    hpSum += data[i];
    if (i >= hpLen) hpSum -= data[i - hpLen];
    data[i] -= hpSum / hpLen;
  }
}

/** Generate a tonal AudioBuffer. */
export function generateTone(
  duration: number,
  frequency: number,
  type: 'sine' | 'square' | 'triangle' = 'sine',
): AudioBuffer {
  const key = `tone:${duration}:${frequency}:${type}`;
  const cached = proceduralCache.get(key);
  if (cached) return cached;
  const c = getCtx();
  const rate = c.sampleRate;
  const len = Math.floor(rate * duration);
  const buf = c.createBuffer(1, len, rate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    const phase = t * frequency * Math.PI * 2;
    const sample =
      type === 'sine'
        ? Math.sin(phase)
        : type === 'square'
          ? Math.sin(phase) > 0
            ? 1
            : -1
          : 2 * Math.abs(((2 * (t * frequency)) % 2) - 1) - 1;
    data[i] = sample * envelopeAt(i, len);
  }
  proceduralCache.set(key, buf);
  return buf;
}

function envelopeAt(i: number, len: number): number {
  const attackLen = Math.min(len * 0.05, 200);
  const releaseLen = len * 0.3;
  if (i < attackLen) return i / attackLen;
  if (i > len - releaseLen) return (len - i) / releaseLen;
  return 1;
}

function normalizeBuffer(data: Float32Array): void {
  let max = 0;
  for (let i = 0; i < data.length; i++) {
    const a = Math.abs(data[i]);
    if (a > max) max = a;
  }
  if (max > 0.001) {
    const scale = 0.8 / max;
    for (let i = 0; i < data.length; i++) data[i] *= scale;
  }
}

export function range(from: number, to: number): number[] {
  const r: number[] = [];
  for (let i = from; i <= to; i++) r.push(i);
  return r;
}

export const BASE = '/assets/sounds/original';
