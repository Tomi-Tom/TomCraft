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

// ─── All sound file names (must match generate-sounds.js) ────────────────────

const ALL_SOUNDS: readonly string[] = [
  'step_grass', 'step_stone', 'step_wood', 'step_sand', 'step_gravel',
  'player_jump', 'player_land', 'player_swing', 'player_hit', 'player_hurt',
  'block_break_stone', 'block_break_dirt', 'block_break_wood',
  'block_break_sand',  'block_break_gravel', 'block_break_glass', 'block_break_leaves',
  'block_place_stone', 'block_place_dirt', 'block_place_wood',
  'block_place_sand',  'block_place_gravel', 'block_place_glass', 'block_place_leaves',
  'ui_pickup', 'ui_inventory_open', 'ui_inventory_close',
  'mob_zombie_idle',   'mob_zombie_hurt',   'mob_zombie_death',   'mob_zombie_attack',
  'mob_creeper_idle',  'mob_creeper_attack','mob_creeper_hurt',   'mob_creeper_death',
  'mob_skeleton_idle', 'mob_skeleton_attack','mob_skeleton_hurt', 'mob_skeleton_death',
  'mob_cow_idle',    'mob_cow_hurt',    'mob_cow_death',
  'mob_pig_idle',    'mob_pig_hurt',    'mob_pig_death',
  'mob_sheep_idle',  'mob_sheep_hurt',  'mob_sheep_death',
  'mob_chicken_idle','mob_chicken_hurt','mob_chicken_death',
];

// ─── SoundEngine ──────────────────────────────────────────────────────────────

export class SoundEngine {
  private ctx:     AudioContext | null = null;
  private master:  GainNode    | null = null;
  private _vol = 0.85;

  /** Decoded AudioBuffers: undefined = not loaded yet, null = failed. */
  private buffers = new Map<string, AudioBuffer | null>();
  private pending = new Map<string, Promise<void>>();

  // ── AudioContext (lazy init after first user interaction) ─────────────────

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

  // ── Buffer loading ────────────────────────────────────────────────────────

  private loadBuffer(name: string): Promise<void> {
    if (this.pending.has(name)) return this.pending.get(name)!;
    const p = fetch(`/assets/sounds/${name}.wav`)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
      .then(ab => this.ac.decodeAudioData(ab))
      .then(buf => { this.buffers.set(name, buf); })
      .catch(() => {
        console.warn(`[sound] ${name}.wav failed to load`);
        this.buffers.set(name, null);
      });
    this.pending.set(name, p);
    return p;
  }

  /** Kick off loading of all sound files in the background (call once at game start). */
  preload(): void {
    for (const name of ALL_SOUNDS) this.loadBuffer(name);
  }

  // ── Playback ──────────────────────────────────────────────────────────────

  private play(name: string, vol = 1, rate = 1): void {
    const buf = this.buffers.get(name);
    if (buf === undefined) {
      // Still loading — trigger if not already, play will succeed on next call
      this.loadBuffer(name);
      return;
    }
    if (buf === null) return; // failed to load — silent fallback

    const ac  = this.ac;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = ac.createGain();
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(this.master!);
    src.start();
  }

  // ── Player movement ──────────────────────────────────────────────────────

  playFootstep(mat: FootstepMaterial): void {
    // Slight pitch variation per step (same as the old runtime randomisation)
    this.play(`step_${mat}`, 1, 0.88 + Math.random() * 0.24);
  }

  playJump(): void { this.play('player_jump'); }
  playLand(): void { this.play('player_land'); }

  // ── Block interaction ────────────────────────────────────────────────────

  playBlockBreak(mat: BlockMaterial): void { this.play(`block_break_${mat}`); }
  playBlockPlace(mat: BlockMaterial): void { this.play(`block_place_${mat}`); }

  // ── UI ────────────────────────────────────────────────────────────────────

  playPickup():         void { this.play('ui_pickup'); }
  playInventoryOpen():  void { this.play('ui_inventory_open'); }
  playInventoryClose(): void { this.play('ui_inventory_close'); }

  // ── Combat ────────────────────────────────────────────────────────────────

  playSwing():       void { this.play('player_swing'); }
  playHit():         void { this.play('player_hit'); }
  playPlayerHurt():  void { this.play('player_hurt'); }

  // ── Mobs ─────────────────────────────────────────────────────────────────

  playMob(kind: string, event: MobSoundEvent): void {
    this.play(`mob_${kind}_${event}`);
  }
}

/** Singleton — one AudioContext for the whole game. */
export const sound = new SoundEngine();
