// ─── AudioManager — lazy AudioContext lifecycle ──────────────────────────────

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let volume = 0.85;

export function initAudio(): void {
  if (ctx) return;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  ctx = new Ctor();
  masterGain = ctx.createGain();
  masterGain.gain.value = volume;
  masterGain.connect(ctx.destination);
}

export function getAudioContext(): AudioContext {
  if (!ctx) initAudio();
  const c = ctx as AudioContext;
  if (c.state === 'suspended') c.resume().catch(() => {});
  return c;
}

export function getMasterGain(): GainNode {
  if (!masterGain) initAudio();
  return masterGain as GainNode;
}

export function setMasterVolume(v: number): void {
  volume = Math.max(0, Math.min(1, v));
  if (masterGain) masterGain.gain.value = volume;
}

export function getMasterVolume(): number {
  return volume;
}
