import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { healths } from '../components/health';
import { aiStates } from '../components/aiState';
import { mobTags, type MobType, type Personality } from '../components/mobTag';
import { playerTags } from '../components/playerTag';
import { findSpawnY } from '../../world/spawnFinder';

const MAX_MOBS = 50;
const SPAWN_INTERVAL = 3.0;
const MIN_SPAWN_DIST = 16;
const MAX_SPAWN_DIST = 48;

const HOSTILE_TYPES: MobType[] = ['zombie', 'skeleton', 'creeper', 'spider'];
const PASSIVE_TYPES: MobType[] = ['cow', 'pig', 'sheep', 'chicken', 'rabbit', 'fox'];
const NEUTRAL_TYPES: MobType[] = ['wolf', 'bear'];

interface MobPreset {
  hp: number;
  width: number;
  height: number;
  damage: number;
  detection: number;
  speed: number;
}

const PRESETS: Record<MobType, MobPreset> = {
  zombie: { hp: 20, width: 0.6, height: 1.9, damage: 3, detection: 16, speed: 3.5 },
  skeleton: { hp: 20, width: 0.6, height: 1.9, damage: 2, detection: 16, speed: 3.5 },
  creeper: { hp: 20, width: 0.6, height: 1.7, damage: 8, detection: 12, speed: 3.0 },
  spider: { hp: 16, width: 0.8, height: 0.5, damage: 2, detection: 12, speed: 4.5 },
  cow: { hp: 10, width: 0.9, height: 1.4, damage: 0, detection: 8, speed: 2.5 },
  pig: { hp: 10, width: 0.9, height: 0.9, damage: 0, detection: 8, speed: 2.5 },
  sheep: { hp: 8, width: 0.9, height: 1.3, damage: 0, detection: 8, speed: 2.5 },
  chicken: { hp: 4, width: 0.4, height: 0.7, damage: 0, detection: 6, speed: 2.0 },
  rabbit: { hp: 3, width: 0.3, height: 0.35, damage: 0, detection: 10, speed: 5.0 },
  fox: { hp: 10, width: 0.5, height: 0.6, damage: 0, detection: 12, speed: 4.0 },
  wolf: { hp: 16, width: 0.6, height: 0.85, damage: 3, detection: 14, speed: 4.0 },
  bear: { hp: 30, width: 1.0, height: 1.5, damage: 6, detection: 10, speed: 2.8 },
};

const PERSONALITY_WEIGHTS: [Personality, number][] = [
  ['social', 0.3],
  ['lazy', 0.5],
  ['curious', 0.7],
  ['timid', 0.9],
  ['aggressive', 1.0],
];

let spawnTimer = 0;
let isNightTime = false;
let chunkMgr: ChunkManager | null = null;

export function setIsNight(night: boolean): void {
  isNightTime = night;
}
export function getIsNight(): boolean {
  return isNightTime;
}

export function createSpawnSystem(world: EcsWorld, cm?: ChunkManager): System {
  if (cm) chunkMgr = cm;
  return {
    name: 'spawn',
    update(dt: number): void {
      spawnTimer += dt;
      if (spawnTimer < SPAWN_INTERVAL) return;
      spawnTimer = 0;
      trySpawn(world);
    },
  };
}

function pickCategory(): MobType[] {
  const r = Math.random();
  if (isNightTime) {
    if (r < 0.6) return HOSTILE_TYPES;
    if (r < 0.85) return PASSIVE_TYPES;
    return NEUTRAL_TYPES;
  }
  if (r < 0.7) return PASSIVE_TYPES;
  if (r < 0.9) return HOSTILE_TYPES;
  return NEUTRAL_TYPES;
}

function pickPersonality(): Personality {
  const r = Math.random();
  for (const [p, threshold] of PERSONALITY_WEIGHTS) {
    if (r < threshold) return p;
  }
  return 'social';
}

function trySpawn(world: EcsWorld): void {
  const currentCount = queryEntities([mobTags]).length;
  if (currentCount >= MAX_MOBS) return;
  const playerPos = getPlayerPos();
  if (!playerPos) return;
  const types = pickCategory();
  const mobType = types[Math.floor(Math.random() * types.length)];
  const center = findSpawnPos(playerPos);
  if (!center) return;
  const groupSize = 2 + Math.floor(Math.random() * 4); // 2-5
  spawnGroup(world, mobType, center, groupSize, currentCount);
}

function spawnGroup(
  world: EcsWorld,
  mobType: MobType,
  center: { x: number; y: number; z: number },
  count: number,
  currentCount: number,
): void {
  for (let i = 0; i < count && currentCount + i < MAX_MOBS; i++) {
    const ox = (Math.random() - 0.5) * 6; // spread within ~3 blocks
    const oz = (Math.random() - 0.5) * 6;
    const sx = center.x + ox;
    const sz = center.z + oz;
    const sy = resolveY(sx, sz, center.y);
    spawnMob(world, mobType, sx, sy, sz);
  }
}

function resolveY(x: number, z: number, fallback: number): number {
  if (!chunkMgr) return fallback;
  const y = findSpawnY(chunkMgr, Math.floor(x), Math.floor(z));
  return y > 1 && y < 63 ? y + 0.1 : fallback;
}

function getPlayerPos(): { x: number; y: number; z: number } | null {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return null;
  return transforms.get(players[0]) ?? null;
}

function findSpawnPos(center: {
  x: number;
  y: number;
  z: number;
}): { x: number; y: number; z: number } | null {
  for (let attempt = 0; attempt < 5; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = MIN_SPAWN_DIST + Math.random() * (MAX_SPAWN_DIST - MIN_SPAWN_DIST);
    const wx = Math.floor(center.x + Math.cos(angle) * dist);
    const wz = Math.floor(center.z + Math.sin(angle) * dist);
    if (!chunkMgr) return { x: wx, y: center.y + 10, z: wz };
    const y = findSpawnY(chunkMgr, wx, wz);
    if (y > 1 && y < 63) return { x: wx + 0.5, y: y + 0.1, z: wz + 0.5 };
  }
  return null;
}

function spawnMob(world: EcsWorld, mobType: MobType, x: number, y: number, z: number): void {
  const entity = world.spawn();
  const p = PRESETS[mobType];
  transforms.set(entity, { x, y, z, rx: 0, ry: Math.random() * Math.PI * 2, rz: 0 });
  velocities.set(entity, { dx: 0, dy: 0, dz: 0 });
  colliders.set(entity, { width: p.width, height: p.height, depth: p.width });
  healths.set(entity, { current: p.hp, max: p.hp });
  aiStates.set(entity, {
    state: 'idle',
    target: Math.random() * Math.PI * 2,
    timer: 1 + Math.random() * 3,
    stuckTimer: 0,
    wanderChangeTimer: 2 + Math.random() * 4,
    headYaw: 0,
    lookTimer: 1 + Math.random() * 3,
    lastX: x,
    lastZ: z,
  });
  mobTags.set(entity, {
    mobType,
    attackCooldown: 0,
    detectionRange: p.detection,
    attackDamage: p.damage,
    moveSpeed: p.speed,
    personality: pickPersonality(),
    retaliating: false,
  });
}
