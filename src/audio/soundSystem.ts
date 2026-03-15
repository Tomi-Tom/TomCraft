/** SFX system: event wiring + per-frame updates (footsteps, mob idles). */

import type { EventBus } from '../core/events/eventBus';
import type { ChunkManager } from '../world/chunk/chunkManager';
import { BlockType } from '../world/block/blockType';
import { transforms } from '../gameplay/components/transform';
import { velocities } from '../gameplay/components/velocity';
import { playerTags } from '../gameplay/components/playerTag';
import { mobTags, type MobType } from '../gameplay/components/mobTag';
import { groundedMap } from '../gameplay/systems/collisionSystem';
import { queryEntities } from '../core/ecs/query';
import { worldToChunk, worldToLocal } from '../world/chunk/chunkCoord';
import { getCtx, loadBuffer, playSound, playProceduralBuffer, BASE } from './audioEngine';
import {
  blockToMaterial,
  digPaths,
  stepPaths,
  GLASS_PATHS,
  HIT_PATHS,
  SWEEP_PATHS,
  EXPLODE_PATHS,
  MOB_SOUND_MAP,
} from './soundMappings';
import {
  playProceduralDig,
  playProceduralStep,
  playProceduralPlace,
  playProceduralHit,
} from './proceduralSounds';

export { setMasterVolume, setSfxVolume } from './audioEngine';

// ── Preload ──

const PRELOAD = [
  ...digPaths('grass'),
  ...digPaths('stone'),
  ...digPaths('wood'),
  ...digPaths('sand'),
  ...digPaths('gravel'),
  ...stepPaths('grass'),
  ...stepPaths('stone'),
  ...stepPaths('wood'),
  `${BASE}/random/pop.ogg`,
  `${BASE}/random/door_open.ogg`,
  `${BASE}/random/door_close.ogg`,
  `${BASE}/random/chestopen.ogg`,
  `${BASE}/damage/hit1.ogg`,
  `${BASE}/damage/fallbig.ogg`,
  `${BASE}/damage/fallsmall.ogg`,
  ...GLASS_PATHS,
];

let initialized = false;
let chunksRef: ChunkManager | null = null;

export function initSoundSystem(bus: EventBus, chunks: ChunkManager): void {
  if (initialized) return;
  initialized = true;
  chunksRef = chunks;
  const unlock = (): void => {
    getCtx();
    for (const p of PRELOAD) loadBuffer(p);
    document.removeEventListener('click', unlock);
    document.removeEventListener('keydown', unlock);
  };
  document.addEventListener('click', unlock);
  document.addEventListener('keydown', unlock);
  wireBlockEvents(bus);
  wireEntityEvents(bus);
  wireUIEvents(bus);
}

/** Try file-based sound, fall back to procedural. */
async function playSoundOrProcedural(
  paths: string[],
  vol: number,
  pitch: number,
  channel: string,
  fallback: () => void,
): Promise<void> {
  const path = paths[Math.floor(Math.random() * paths.length)];
  const buf = await loadBuffer(path);
  if (buf) {
    playProceduralBuffer(buf, vol, pitch, channel);
  } else {
    fallback();
  }
}

function wireBlockEvents(bus: EventBus): void {
  bus.on<{ blockType: BlockType }>('BlockBroken', (d) => {
    const m = blockToMaterial(d.blockType);
    const paths = m === 'glass' ? GLASS_PATHS : digPaths(m);
    playSoundOrProcedural(paths, 0.8, 0.05, 'dig', () => playProceduralDig(m));
  });
  bus.on<{ blockType: number }>('BlockPlaced', (d) => {
    const m = blockToMaterial(d.blockType as BlockType);
    const paths = m === 'glass' ? GLASS_PATHS : digPaths(m);
    playSoundOrProcedural(paths, 0.6, 0.08, 'dig', () => playProceduralPlace());
  });
}

function wireEntityEvents(bus: EventBus): void {
  bus.on<{ entity: number }>('EntityDied', (d) => {
    const mt = mobTags.get(d.entity);
    if (mt) {
      const s = MOB_SOUND_MAP[mt.mobType]?.death;
      if (s) playSound(s, 0.7);
    }
  });
  bus.on('PlayerHurt', () => {
    playSoundOrProcedural(HIT_PATHS, 0.8, 0.05, 'hurt', () => playProceduralHit());
  });
  bus.on<{ mobType: MobType }>('MobHurt', (d) => {
    const s = MOB_SOUND_MAP[d.mobType]?.hurt;
    if (s) playSound(s, 0.6, 0.05, 'mobHurt');
  });
  bus.on('PlayerJump', () => playSound(stepPaths('cloth'), 0.3, 0.1, 'jump'));
  bus.on<{ fallDist: number }>('PlayerLand', (d) => {
    if (d.fallDist > 3) playSound([`${BASE}/damage/fallbig.ogg`], 0.9, 0.05, 'land');
    else if (d.fallDist > 0.5) playSound([`${BASE}/damage/fallsmall.ogg`], 0.5, 0.05, 'land');
  });
  bus.on('PlayerSwing', () => playSound(SWEEP_PATHS, 0.4, 0.1, 'swing'));
  bus.on('Explosion', () => playSound(EXPLODE_PATHS, 1.0));
}

function wireUIEvents(bus: EventBus): void {
  bus.on('ItemPickedUp', () => playSound([`${BASE}/random/pop.ogg`], 0.4, 0.15, 'pickup'));
  bus.on<{ open: boolean }>('DoorToggled', (d) => {
    playSound([`${BASE}/random/door_${d.open ? 'open' : 'close'}.ogg`], 0.7);
  });
  bus.on('OpenCraftingTable', () => playSound([`${BASE}/random/chestopen.ogg`], 0.5));
}

// ── Per-frame update ──

export function updateSoundSystem(dt: number): void {
  if (!initialized || !chunksRef) return;
  updateFootsteps(dt);
  updateMobIdles(dt);
}

// ── Footsteps ──

let footstepTimer = 0;

function updateFootsteps(dt: number): void {
  const players = queryEntities([transforms, velocities, playerTags]);
  if (players.length === 0) return;
  const entity = players[0];
  const vel = velocities.get(entity);
  const grounded = groundedMap.get(entity) ?? false;
  if (!vel || !grounded || playerTags.get(entity)?.creative) {
    footstepTimer = 0;
    return;
  }
  const hSpd = Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz);
  if (hSpd < 0.5) {
    footstepTimer = 0;
    return;
  }
  const sprint = hSpd > 5.0;
  footstepTimer += dt;
  if (footstepTimer < (sprint ? 0.32 : 0.45)) return;
  footstepTimer = 0;
  const block = blockUnderPlayer();
  if (block === null || block === BlockType.AIR) return;
  const mat = blockToMaterial(block);
  const sMat = mat === 'glass' ? 'stone' : mat;
  const vol = sprint ? 0.5 : 0.35;
  playSoundOrProcedural(stepPaths(sMat), vol, 0.08, 'step', () => playProceduralStep(mat));
}

function blockUnderPlayer(): BlockType | null {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return null;
  const tf = transforms.get(players[0]);
  if (!tf) return null;
  const bx = Math.floor(tf.x),
    by = Math.floor(tf.y) - 1,
    bz = Math.floor(tf.z);
  if (by < 0) return null;
  const chunk = chunksRef?.get(worldToChunk(bx), worldToChunk(bz));
  return chunk ? (chunk.getBlock(worldToLocal(bx), by, worldToLocal(bz)) as BlockType) : null;
}

// ── Mob idle sounds ──

const idleTimers = new Map<number, number>();

function randomDelay(): number {
  return 4 + Math.random() * 8;
}

function updateMobIdles(dt: number): void {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return;
  const ptf = transforms.get(players[0]);
  if (!ptf) return;
  for (const [id] of idleTimers) if (!mobTags.has(id)) idleTimers.delete(id);
  for (const e of queryEntities([transforms, mobTags])) {
    const mt = mobTags.get(e),
      tf = transforms.get(e);
    if (!mt || !tf) continue;
    const dx = tf.x - ptf.x,
      dz = tf.z - ptf.z,
      d2 = dx * dx + dz * dz;
    if (d2 > 576) continue; // 24^2
    let t = idleTimers.get(e) ?? randomDelay();
    t -= dt;
    if (t <= 0) {
      const s = MOB_SOUND_MAP[mt.mobType]?.idle;
      if (s) playSound(s, Math.max(0.1, 1 - Math.sqrt(d2) / 24) * 0.5, 0.1, 'mobIdle');
      t = randomDelay();
    }
    idleTimers.set(e, t);
  }
}
