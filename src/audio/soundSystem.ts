/** SFX system: event wiring + per-frame updates (footsteps, mob idles).
 *
 * @author Tomi-Tom
 */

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
import {
  getCtx,
  loadBuffer,
  playSound,
  playProceduralBuffer,
  generateTone,
  generateNoise,
  BASE,
} from './audioEngine';
import {
  blockToMaterial,
  materialPitch,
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
import { updateBiomeAmbience } from './biomeAmbience';
import { updateAmbientMusic } from './ambientMusic';
import { updateMobIdles } from './mobIdleSounds';
import { getDaylightFactor } from '../gameplay/systems/dayNightSystem';
import { isRaining } from '../render/effects/weatherSystem';

export { setMasterVolume, setSfxVolume } from './audioEngine';

// ── Preload ──

const PRELOAD = [
  ...['grass', 'stone', 'wood', 'sand', 'gravel'].flatMap(digPaths),
  ...['grass', 'stone', 'wood'].flatMap(stepPaths),
  ...[
    `${BASE}/random/pop.ogg`,
    `${BASE}/random/door_open.ogg`,
    `${BASE}/random/door_close.ogg`,
    `${BASE}/random/chestopen.ogg`,
    `${BASE}/damage/hit1.ogg`,
    `${BASE}/damage/fallbig.ogg`,
    `${BASE}/damage/fallsmall.ogg`,
  ],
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

async function playSoundOrProcedural(
  paths: string[],
  vol: number,
  pitch: number,
  channel: string,
  fallback: () => void,
  basePitch = 1.0,
): Promise<void> {
  const buf = await loadBuffer(paths[Math.floor(Math.random() * paths.length)]);
  if (buf) playProceduralBuffer(buf, vol, pitch, channel, basePitch);
  else fallback();
}

function wireBlockEvents(bus: EventBus): void {
  bus.on<{ blockType: BlockType }>('BlockBroken', (d) => {
    const m = blockToMaterial(d.blockType);
    const paths = m === 'glass' ? GLASS_PATHS : digPaths(m);
    const bp = materialPitch(m);
    playSoundOrProcedural(paths, 0.8, 0.05, 'dig', () => playProceduralDig(m), bp);
  });
  bus.on<{ blockType: number }>('BlockPlaced', (d) => {
    const m = blockToMaterial(d.blockType as BlockType);
    const paths = m === 'glass' ? GLASS_PATHS : digPaths(m);
    const bp = materialPitch(m) + 0.15;
    playSoundOrProcedural(paths, 0.6, 0.08, 'dig', () => playProceduralPlace(), bp);
  });
}

function wireEntityEvents(bus: EventBus): void {
  bus.on<{ entity: number }>('EntityDied', (d) => {
    const s = MOB_SOUND_MAP[mobTags.get(d.entity)?.mobType as MobType]?.death;
    if (s) playSound(s, 0.7);
  });
  bus.on('PlayerHurt', () =>
    playSoundOrProcedural(HIT_PATHS, 0.8, 0.05, 'hurt', () => playProceduralHit()),
  );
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
  bus.on('ItemPickedUp', () => playSound([`${BASE}/random/pop.ogg`], 0.5, 0.2, 'pickup'));
  // No 'DoorToggled' handler: there is no door block yet, so nothing emits it.
  // Re-add alongside the block, not before.
  bus.on('OpenCraftingTable', () =>
    playProceduralBuffer(generateTone(0.1, 200, 'triangle'), 0.5, 0.05, 'uiOpen'),
  );
  bus.on('OpenFurnace', () =>
    playProceduralBuffer(generateNoise(0.08, 300, 600), 0.5, 0.05, 'uiOpen'),
  );
  bus.on('OpenEnchant', () =>
    playProceduralBuffer(generateTone(0.15, 800, 'sine'), 0.4, 0.08, 'uiOpen'),
  );
  bus.on('OpenChest', () => playSound([`${BASE}/random/chestopen.ogg`], 0.5, 0.05, 'uiOpen'));
}

export function updateSoundSystem(dt: number): void {
  if (!initialized || !chunksRef) return;
  updateFootsteps(dt);
  updateMobIdles(dt);
  updateBiomeAmbience(dt, guessPlayerBiome(), getDaylightFactor() < 0.3);
  updateAmbientMusic(dt);
}

const BIOME_BLOCKS: ReadonlyMap<BlockType, string> = new Map([
  [BlockType.SAND, 'DESERT'],
  [BlockType.RED_SAND, 'DESERT'],
  [BlockType.SNOW_GRASS, 'SNOW'],
  [BlockType.SNOW, 'SNOW'],
  [BlockType.ICE, 'SNOW'],
  [BlockType.PODZOL, 'TAIGA'],
  [BlockType.STONE, 'MOUNTAIN'],
  [BlockType.GRAVEL, 'MOUNTAIN'],
]);

function guessPlayerBiome(): string {
  const block = blockUnderPlayer();
  if (block === null) return 'PLAINS';
  return BIOME_BLOCKS.get(block) ?? 'PLAINS';
}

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
  const rawMat = blockToMaterial(block);
  const mat = isRaining() && (rawMat === 'grass' || rawMat === 'sand') ? 'wet_grass' : rawMat;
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
