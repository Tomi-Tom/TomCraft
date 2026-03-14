import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { healths } from '../components/health';
import { aiStates } from '../components/aiState';
import { mobTags, type MobType } from '../components/mobTag';
import { playerTags } from '../components/playerTag';

const MAX_MOBS = 30;
const SPAWN_INTERVAL = 5.0;
const MIN_SPAWN_DIST = 24;
const MAX_SPAWN_DIST = 64;

const HOSTILE_TYPES: MobType[] = ['zombie', 'skeleton', 'creeper'];
const PASSIVE_TYPES: MobType[] = ['cow', 'pig', 'sheep', 'chicken'];

interface MobPreset {
  hp: number;
  width: number;
  height: number;
  damage: number;
  detection: number;
  speed: number;
}

const PRESETS: Record<MobType, MobPreset> = {
  zombie:   { hp: 20, width: 0.6, height: 1.9, damage: 3, detection: 16, speed: 3.5 },
  skeleton: { hp: 20, width: 0.6, height: 1.9, damage: 2, detection: 16, speed: 3.5 },
  creeper:  { hp: 20, width: 0.6, height: 1.7, damage: 8, detection: 12, speed: 3.0 },
  cow:      { hp: 10, width: 0.9, height: 1.4, damage: 0, detection: 8,  speed: 2.5 },
  pig:      { hp: 10, width: 0.9, height: 0.9, damage: 0, detection: 8,  speed: 2.5 },
  sheep:    { hp: 8,  width: 0.9, height: 1.3, damage: 0, detection: 8,  speed: 2.5 },
  chicken:  { hp: 4,  width: 0.4, height: 0.7, damage: 0, detection: 6,  speed: 2.0 },
};

let spawnTimer = 0;
let isNightTime = false;

export function setIsNight(night: boolean): void {
  isNightTime = night;
}

export function createSpawnSystem(world: EcsWorld): System {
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

function trySpawn(world: EcsWorld): void {
  const currentCount = queryEntities([mobTags]).length;
  if (currentCount >= MAX_MOBS) return;

  const playerPos = getPlayerPos();
  if (!playerPos) return;

  const types = isNightTime ? HOSTILE_TYPES : PASSIVE_TYPES;
  const mobType = types[Math.floor(Math.random() * types.length)];
  const pos = randomSpawnPos(playerPos);

  spawnMob(world, mobType, pos.x, pos.y, pos.z);
}

function getPlayerPos(): { x: number; y: number; z: number } | null {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return null;
  return transforms.get(players[0]) ?? null;
}

function randomSpawnPos(
  center: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  const angle = Math.random() * Math.PI * 2;
  const dist = MIN_SPAWN_DIST + Math.random() * (MAX_SPAWN_DIST - MIN_SPAWN_DIST);
  return {
    x: center.x + Math.cos(angle) * dist,
    y: center.y + 10,
    z: center.z + Math.sin(angle) * dist,
  };
}

function spawnMob(
  world: EcsWorld,
  mobType: MobType,
  x: number, y: number, z: number,
): void {
  const entity = world.spawn();
  const preset = PRESETS[mobType];

  transforms.set(entity, { x, y, z, rx: 0, ry: 0, rz: 0 });
  velocities.set(entity, { dx: 0, dy: 0, dz: 0 });
  colliders.set(entity, {
    width: preset.width,
    height: preset.height,
    depth: preset.width,
  });
  healths.set(entity, { current: preset.hp, max: preset.hp });
  aiStates.set(entity, {
    state: 'idle',
    target: Math.random() * Math.PI * 2,
    timer: 1 + Math.random() * 3,
    stuckTimer: 0,
  });
  mobTags.set(entity, {
    mobType,
    attackCooldown: 0,
    detectionRange: preset.detection,
    attackDamage: preset.damage,
    moveSpeed: preset.speed,
  });
}
