/** Low-level Web Audio playback engine. */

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

function playBuffer(
  buf: AudioBuffer,
  volume: number,
  pitchVariation: number,
  channel?: string,
): void {
  const c = getCtx();
  if (channel) {
    const busyUntil = channelBusy.get(channel) ?? 0;
    if (c.currentTime < busyUntil) return;
    const rate = 1 + (Math.random() * 2 - 1) * pitchVariation;
    channelBusy.set(channel, c.currentTime + buf.duration / rate);
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchVariation;
  const gain = c.createGain();
  gain.gain.value = volume * sfxVolume * masterVolume;
  src.connect(gain).connect(c.destination);
  src.start();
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

export function range(from: number, to: number): number[] {
  const r: number[] = [];
  for (let i = from; i <= to; i++) r.push(i);
  return r;
}

export const BASE = '/assets/sounds/original';
