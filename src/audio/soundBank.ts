// ─── SoundBank — load & cache WAV buffers with LRU eviction ──────────────────

import { getAudioContext } from './audioManager';

const MAX_CACHED = 50;
const cache = new Map<string, AudioBuffer>();
const pending = new Map<string, Promise<AudioBuffer | null>>();
const lruOrder: string[] = [];

function touchLru(name: string): void {
  const idx = lruOrder.indexOf(name);
  if (idx !== -1) lruOrder.splice(idx, 1);
  lruOrder.push(name);
}

function evictIfNeeded(): void {
  while (cache.size > MAX_CACHED && lruOrder.length > 0) {
    const oldest = lruOrder.shift();
    if (oldest !== undefined) cache.delete(oldest);
  }
}

export function loadSound(name: string): Promise<AudioBuffer | null> {
  if (cache.has(name)) {
    touchLru(name);
    return Promise.resolve(cache.get(name) ?? null);
  }
  if (pending.has(name)) return pending.get(name) ?? Promise.resolve(null);

  const promise = fetchAndDecode(name);
  pending.set(name, promise);
  return promise;
}

async function fetchAndDecode(name: string): Promise<AudioBuffer | null> {
  try {
    const resp = await fetch(`/assets/sounds/${name}.wav`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const ab = await resp.arrayBuffer();
    const buf = await getAudioContext().decodeAudioData(ab);
    cache.set(name, buf);
    touchLru(name);
    evictIfNeeded();
    return buf;
  } catch {
    console.warn(`[sound] ${name}.wav failed to load`);
    return null;
  } finally {
    pending.delete(name);
  }
}

export function getBuffer(name: string): AudioBuffer | null {
  const buf = cache.get(name);
  if (buf) touchLru(name);
  return buf ?? null;
}

/** Preload a list of sounds in the background. */
export function preloadSounds(names: readonly string[]): void {
  for (const n of names) loadSound(n);
}

export const ALL_SOUNDS: readonly string[] = [
  'step_grass',
  'step_stone',
  'step_wood',
  'step_sand',
  'step_gravel',
  'player_jump',
  'player_land',
  'player_swing',
  'player_hit',
  'player_hurt',
  'block_break_stone',
  'block_break_dirt',
  'block_break_wood',
  'block_break_sand',
  'block_break_gravel',
  'block_break_glass',
  'block_break_leaves',
  'block_place_stone',
  'block_place_dirt',
  'block_place_wood',
  'block_place_sand',
  'block_place_gravel',
  'block_place_glass',
  'block_place_leaves',
  'ui_pickup',
  'ui_inventory_open',
  'ui_inventory_close',
  'mob_zombie_idle',
  'mob_zombie_hurt',
  'mob_zombie_death',
  'mob_zombie_attack',
  'mob_creeper_idle',
  'mob_creeper_attack',
  'mob_creeper_hurt',
  'mob_creeper_death',
  'mob_skeleton_idle',
  'mob_skeleton_attack',
  'mob_skeleton_hurt',
  'mob_skeleton_death',
  'mob_cow_idle',
  'mob_cow_hurt',
  'mob_cow_death',
  'mob_pig_idle',
  'mob_pig_hurt',
  'mob_pig_death',
  'mob_sheep_idle',
  'mob_sheep_hurt',
  'mob_sheep_death',
  'mob_chicken_idle',
  'mob_chicken_hurt',
  'mob_chicken_death',
];
