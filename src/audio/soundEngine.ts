import { BlockType } from '../engine/chunk';

// ─── Types ────────────────────────────────────────────────────────────────────

export type FootstepMaterial = 'grass' | 'stone' | 'wood' | 'sand' | 'gravel';
export type BlockMaterial    = 'stone' | 'dirt'  | 'wood' | 'sand' | 'gravel' | 'glass' | 'leaves';
export type MobSoundEvent    = 'idle'  | 'hurt'  | 'death' | 'attack';

// ─── Block type → material helpers ───────────────────────────────────────────

export function blockToFootstep(bt: BlockType): FootstepMaterial {
  switch (bt) {
    case BlockType.GRASS: case BlockType.DIRT: case BlockType.PODZOL:
    case BlockType.SNOW_GRASS: case BlockType.LEAVES:
    case BlockType.BIRCH_LEAVES: case BlockType.SPRUCE_LEAVES:
      return 'grass';
    case BlockType.SAND: case BlockType.RED_SAND: case BlockType.CACTUS:
      return 'sand';
    case BlockType.GRAVEL:
      return 'gravel';
    case BlockType.WOOD: case BlockType.BIRCH_WOOD: case BlockType.SPRUCE_WOOD:
    case BlockType.OAK_PLANKS: case BlockType.CRAFTING_TABLE:
      return 'wood';
    default:
      return 'stone';
  }
}

export function blockToMaterial(bt: BlockType): BlockMaterial {
  switch (bt) {
    case BlockType.GRASS: case BlockType.DIRT: case BlockType.PODZOL:
    case BlockType.SNOW_GRASS:
      return 'dirt';
    case BlockType.SAND: case BlockType.RED_SAND: case BlockType.SANDSTONE:
      return 'sand';
    case BlockType.GRAVEL:
      return 'gravel';
    case BlockType.WOOD: case BlockType.BIRCH_WOOD: case BlockType.SPRUCE_WOOD:
    case BlockType.OAK_PLANKS: case BlockType.CRAFTING_TABLE:
      return 'wood';
    case BlockType.LEAVES: case BlockType.BIRCH_LEAVES: case BlockType.SPRUCE_LEAVES:
      return 'leaves';
    case BlockType.GLASS:
      return 'glass';
    default:
      return 'stone';
  }
}

// ─── SoundEngine ──────────────────────────────────────────────────────────────

/**
 * All game sounds synthesised via Web Audio API — no audio files required.
 * Initialises lazily on first use (satisfies browser autoplay policy once the
 * player has already interacted with the page via pointer-lock / menu click).
 */
export class SoundEngine {
  private ctx:    AudioContext | null = null;
  private master: GainNode    | null = null;
  private _vol = 0.85;

  // ── Init ──────────────────────────────────────────────────────────────────

  private get ac(): AudioContext {
    if (!this.ctx) {
      this.ctx   = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = this._vol;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  get volume(): number { return this._vol; }
  set volume(v: number) {
    this._vol = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this._vol;
  }

  // ── Primitive builders ───────────────────────────────────────────────────

  /**
   * Play an oscillator with a linear-ramp-to-silence envelope.
   * @param freqEnd  Optional end frequency for a glide/sweep effect.
   */
  private tone(
    freq:     number,
    dur:      number,
    type:     OscillatorType = 'sine',
    vol  = 0.25,
    freqEnd?: number,
    delay= 0,
  ): void {
    const ac  = this.ac;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const env = ac.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined)
      osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), now + dur);

    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(vol, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(env);
    env.connect(this.master!);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  /**
   * Play a band of white noise through an optional biquad filter.
   * @param attackTime  Fade-in time in seconds.
   */
  private noise(
    dur:      number,
    vol  = 0.25,
    filterHz?: number,
    filterType: BiquadFilterType = 'bandpass',
    filterQ= 1,
    delay= 0,
    attackTime = 0.005,
  ): void {
    const ac     = this.ac;
    const bufLen = Math.ceil(ac.sampleRate * (dur + 0.05));
    const buf    = ac.createBuffer(1, bufLen, ac.sampleRate);
    const data   = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

    const src = ac.createBufferSource();
    src.buffer = buf;

    const env = ac.createGain();
    const now = ac.currentTime + delay;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(vol, now + attackTime);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (filterHz !== undefined) {
      const f   = ac.createBiquadFilter();
      f.type    = filterType;
      f.frequency.value = filterHz;
      f.Q.value = filterQ;
      src.connect(f);
      f.connect(env);
    } else {
      src.connect(env);
    }
    env.connect(this.master!);
    src.start(now);
    src.stop(now + dur + 0.1);
  }

  // ── Player movement ──────────────────────────────────────────────────────

  playFootstep(mat: FootstepMaterial): void {
    const p = 0.88 + Math.random() * 0.24;  // pitch variation ±12%
    switch (mat) {
      case 'grass':
        this.noise(0.08, 0.16, 480 * p, 'bandpass', 1.4);
        this.tone(78 * p, 0.06, 'sine', 0.07);
        break;
      case 'stone':
        this.noise(0.05, 0.20, 1800 * p, 'highpass', 0.8);
        this.tone(115 * p, 0.04, 'sine', 0.09);
        break;
      case 'wood':
        this.noise(0.07, 0.17, 860 * p, 'bandpass', 1.8);
        this.tone(175 * p, 0.05, 'sine', 0.11);
        break;
      case 'sand':
        this.noise(0.14, 0.13, 290 * p, 'lowpass', 0.9);
        break;
      case 'gravel':
        this.noise(0.09, 0.18, 380 * p, 'bandpass', 0.8);
        this.noise(0.04, 0.11, 750 * p, 'bandpass', 1, 0.025);
        break;
    }
  }

  playJump(): void {
    this.tone(190, 0.11, 'sine', 0.11, 270);
    this.noise(0.05, 0.09, 580, 'highpass', 1);
  }

  playLand(): void {
    this.noise(0.11, 0.26, 280, 'lowpass', 1);
    this.tone(85, 0.09, 'sine', 0.17);
  }

  // ── Block interaction ────────────────────────────────────────────────────

  playBlockBreak(mat: BlockMaterial): void {
    switch (mat) {
      case 'stone':
        this.noise(0.14, 0.30, 780, 'bandpass', 1);
        this.tone(145, 0.12, 'sine', 0.17, 75);
        break;
      case 'dirt':
        this.noise(0.12, 0.26, 380, 'bandpass', 1.1);
        this.tone(95,  0.10, 'sine', 0.11);
        break;
      case 'wood':
        this.noise(0.10, 0.26, 680, 'bandpass', 1.8);
        this.tone(215, 0.08, 'sine', 0.13, 155);
        break;
      case 'sand': case 'gravel':
        this.noise(0.12, 0.20, 270, 'lowpass', 0.9);
        this.tone(80, 0.08, 'sine', 0.10);
        break;
      case 'glass':
        this.noise(0.07, 0.26, 3800, 'highpass', 2);
        this.tone(780, 0.05, 'sine', 0.09, 380);
        break;
      case 'leaves':
        this.noise(0.10, 0.16, 560, 'bandpass', 0.7);
        break;
    }
  }

  playBlockPlace(mat: BlockMaterial): void {
    switch (mat) {
      case 'stone':
        this.noise(0.06, 0.22, 1150, 'bandpass', 1.4);
        this.tone(195, 0.05, 'sine', 0.11);
        break;
      case 'dirt':
        this.noise(0.07, 0.20, 560,  'bandpass', 1);
        this.tone(115, 0.06, 'sine', 0.09);
        break;
      case 'wood':
        this.noise(0.06, 0.20, 860,  'bandpass', 1.8);
        this.tone(270, 0.05, 'sine', 0.11);
        break;
      case 'sand': case 'gravel':
        this.noise(0.08, 0.17, 320,  'lowpass', 0.9);
        break;
      case 'glass':
        this.noise(0.05, 0.20, 2800, 'highpass', 1.8);
        this.tone(580, 0.04, 'sine', 0.08);
        break;
      default:
        this.noise(0.05, 0.19, 750, 'bandpass', 1.1);
        this.tone(155, 0.05, 'sine', 0.09);
    }
  }

  // ── UI ────────────────────────────────────────────────────────────────────

  playPickup(): void {
    this.tone(660, 0.07, 'sine', 0.17);
    this.tone(880, 0.07, 'sine', 0.15, undefined, 0.07);
  }

  playInventoryOpen(): void {
    this.noise(0.08, 0.16, 480, 'bandpass', 1.4);
    this.tone(290, 0.08, 'sine', 0.09);
  }

  playInventoryClose(): void {
    this.noise(0.06, 0.14, 380, 'bandpass', 1.4);
    this.tone(230, 0.06, 'sine', 0.07);
  }

  // ── Combat ────────────────────────────────────────────────────────────────

  /** Swing / hit-air sound (when player punches) */
  playSwing(): void {
    this.noise(0.06, 0.14, 1900, 'highpass', 0.8);
  }

  /** Fist/sword connects with a mob */
  playHit(): void {
    this.noise(0.05, 0.22, 780, 'bandpass', 1.8);
    this.tone(155, 0.06, 'sine', 0.13);
  }

  /** Player takes damage */
  playPlayerHurt(): void {
    this.noise(0.07, 0.28, 580, 'bandpass', 1);
    this.tone(195, 0.13, 'sawtooth', 0.13, 75);
  }

  // ── Mob sounds ────────────────────────────────────────────────────────────

  playMob(kind: string, event: MobSoundEvent): void {
    switch (kind) {

      // ── Zombie ─────────────────────────────────────────────────────────────
      case 'zombie':
        if (event === 'idle') {
          this.tone(135, 0.55, 'sawtooth', 0.20, 115);
          this.tone(140, 0.32, 'sawtooth', 0.08, 122, 0.16);  // slight chorus
        } else if (event === 'hurt') {
          this.noise(0.06, 0.26, 480, 'bandpass', 1);
          this.tone(175, 0.15, 'sawtooth', 0.17, 75);
        } else if (event === 'death') {
          this.tone(140, 0.65, 'sawtooth', 0.21, 45);
          this.noise(0.22, 0.18, 280, 'lowpass', 1, 0.12);
        } else if (event === 'attack') {
          this.noise(0.04, 0.20, 780, 'bandpass', 2);
          this.tone(175, 0.07, 'sawtooth', 0.15);
        }
        break;

      // ── Creeper ────────────────────────────────────────────────────────────
      case 'creeper':
        if (event === 'idle') {
          // Hiss — slow attack noise swell
          this.noise(0.35, 0.17, 1300, 'highpass', 0.7, 0, 0.28);
        } else if (event === 'attack') {
          // Explosion
          this.noise(0.45, 0.48, 180, 'lowpass', 0.8);
          this.tone(55, 0.38, 'sawtooth', 0.26, 28);
          this.noise(0.22, 0.32, 2200, 'highpass', 1, 0.06);
        } else if (event === 'hurt') {
          this.noise(0.05, 0.18, 1000, 'highpass', 1);
        } else if (event === 'death') {
          this.noise(0.55, 0.38, 280, 'lowpass', 0.8, 0, 0.18);
        }
        break;

      // ── Skeleton ───────────────────────────────────────────────────────────
      case 'skeleton':
        if (event === 'idle') {
          // Bone rattle — rapid noise clicks
          this.noise(0.035, 0.20, 3100, 'highpass', 2);
          this.noise(0.028, 0.16, 2600, 'highpass', 2, 0.055);
          this.noise(0.030, 0.13, 3500, 'highpass', 2, 0.100);
        } else if (event === 'attack') {
          // Arrow whoosh
          this.noise(0.13, 0.16, 2100, 'highpass', 0.5, 0, 0.01);
          this.tone(580, 0.10, 'sine', 0.07, 190);
        } else if (event === 'hurt') {
          this.noise(0.05, 0.18, 2100, 'highpass', 1.4);
          this.tone(390, 0.07, 'sine', 0.09, 190);
        } else if (event === 'death') {
          this.noise(0.07, 0.26, 1600, 'highpass', 1);
          this.noise(0.05, 0.19, 2600, 'highpass', 1, 0.06);
          this.noise(0.05, 0.14, 3200, 'highpass', 1, 0.11);
        }
        break;

      // ── Cow ────────────────────────────────────────────────────────────────
      case 'cow':
        if (event === 'idle') {
          // Deep moo
          this.tone(128, 0.65, 'sawtooth', 0.21, 108);
          this.tone(192, 0.32, 'sawtooth', 0.07, 183, 0.06);  // octave harmonic
        } else if (event === 'hurt') {
          this.tone(155, 0.32, 'sawtooth', 0.19, 85);
        } else if (event === 'death') {
          this.tone(118, 0.65, 'sawtooth', 0.21, 55);
        }
        break;

      // ── Pig ────────────────────────────────────────────────────────────────
      case 'pig':
        if (event === 'idle') {
          // Oink — two quick bumps
          this.tone(375, 0.10, 'sine', 0.17, 295);
          this.tone(315, 0.10, 'sine', 0.13, 275, 0.14);
        } else if (event === 'hurt') {
          this.tone(490, 0.15, 'sine', 0.19, 195);
        } else if (event === 'death') {
          this.tone(390, 0.42, 'sine', 0.19, 145);
        }
        break;

      // ── Sheep ──────────────────────────────────────────────────────────────
      case 'sheep':
        if (event === 'idle') {
          // Baa — two overlapping triangle tones create a beating "b-a-a"
          this.tone(315, 0.19, 'triangle', 0.15, 295);
          this.tone(285, 0.32, 'triangle', 0.17, 275, 0.13);
        } else if (event === 'hurt') {
          this.tone(370, 0.21, 'triangle', 0.17, 275);
        } else if (event === 'death') {
          this.tone(295, 0.48, 'triangle', 0.17, 195);
        }
        break;

      // ── Chicken ────────────────────────────────────────────────────────────
      case 'chicken':
        if (event === 'idle') {
          // Cluck — two short chirps
          this.tone(740, 0.055, 'sine', 0.13, 670);
          this.tone(810, 0.048, 'sine', 0.11, 740, 0.09);
        } else if (event === 'hurt') {
          this.tone(880, 0.10,  'sine', 0.17, 390);
        } else if (event === 'death') {
          this.tone(690, 0.26,  'sine', 0.17, 290);
          this.noise(0.12, 0.11, 1600, 'bandpass', 1, 0.06);
        }
        break;
    }
  }
}

/** Singleton — one AudioContext for the whole game. */
export const sound = new SoundEngine();
