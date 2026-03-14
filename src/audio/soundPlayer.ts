// ─── SoundPlayer — play sounds, positional audio, ambient loops ──────────────

import { getAudioContext, getMasterGain } from './audioManager';
import { getBuffer, loadSound } from './soundBank';

export interface PlayOptions {
  volume?: number;
  rate?: number;
  loop?: boolean;
}

export interface PositionalOptions extends PlayOptions {
  maxDist?: number;
  refDist?: number;
}

export function playSound(name: string, opts?: PlayOptions): void {
  const buf = getBuffer(name);
  if (!buf) {
    loadSound(name);
    return;
  }
  playSoundBuffer(buf, opts);
}

function playSoundBuffer(buf: AudioBuffer, opts?: PlayOptions): void {
  const ac = getAudioContext();
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = opts?.rate ?? 1;
  src.loop = opts?.loop ?? false;

  const gain = ac.createGain();
  gain.gain.value = opts?.volume ?? 1;
  src.connect(gain);
  gain.connect(getMasterGain());
  src.start();
}

export function playPositional(
  name: string,
  pos: { x: number; y: number; z: number },
  listenerPos: { x: number; y: number; z: number },
  opts?: PositionalOptions,
): void {
  const buf = getBuffer(name);
  if (!buf) {
    loadSound(name);
    return;
  }
  const vol = computeDistanceVolume(pos, listenerPos, opts);
  if (vol < 0.01) return;
  playSoundBuffer(buf, { ...opts, volume: vol * (opts?.volume ?? 1) });
}

function computeDistanceVolume(
  pos: { x: number; y: number; z: number },
  listener: { x: number; y: number; z: number },
  opts?: PositionalOptions,
): number {
  const dx = pos.x - listener.x;
  const dy = pos.y - listener.y;
  const dz = pos.z - listener.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const ref = opts?.refDist ?? 1;
  const max = opts?.maxDist ?? 32;
  if (dist <= ref) return 1;
  if (dist >= max) return 0;
  return 1 - (dist - ref) / (max - ref);
}

// ─── Ambient loop handle ─────────────────────────────────────────────────────

export interface AmbientHandle {
  stop: () => void;
  setVolume: (v: number) => void;
}

export function playAmbientLoop(
  name: string,
  volume = 0.3,
): AmbientHandle | null {
  const buf = getBuffer(name);
  if (!buf) {
    loadSound(name);
    return null;
  }

  const ac = getAudioContext();
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;

  const gain = ac.createGain();
  gain.gain.value = volume;
  src.connect(gain);
  gain.connect(getMasterGain());
  src.start();

  return {
    stop: () => { try { src.stop(); } catch { /* already stopped */ } },
    setVolume: (v: number) => { gain.gain.value = v; },
  };
}
