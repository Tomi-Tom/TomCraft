import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { aiStates, type AiStateName } from '../components/aiState';
import { mobTags, type MobTag } from '../components/mobTag';
import { playerTags } from '../components/playerTag';
import { groundedMap } from './collisionSystem';
import { getIsNight } from './spawnSystem';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import {
  hDist,
  enterIdle,
  doIdle,
  doWander,
  doChase,
  doAttack,
  doFlee,
  doCurious,
  setAiChunkManager,
} from './aiBehaviors';

export { alertPack } from './aiBehaviors';

type Pos = { x: number; y: number; z: number };
const JUMP_V = 6.5;
const PASSIVE_MOBS = new Set(['cow', 'pig', 'sheep', 'chicken', 'rabbit', 'fox']);
const NEUTRAL_MOBS = new Set(['wolf', 'bear']);

export function createAiSystem(cm?: ChunkManager): System {
  if (cm) setAiChunkManager(cm);
  return {
    name: 'ai',
    update(dt: number): void {
      const pp = getPlayerPos();
      const mobs = queryEntities([transforms, velocities, aiStates, mobTags]);
      for (const e of mobs) updateMobAI(e, dt, pp, mobs);
    },
  };
}

function getPlayerPos(): Pos | null {
  const p = queryEntities([transforms, playerTags]);
  return p.length ? (transforms.get(p[0]) ?? null) : null;
}

function classifyMob(mob: MobTag): 'passive' | 'hostile' | 'neutral' {
  if (mob.mobType === 'spider') return getIsNight() ? 'hostile' : 'neutral';
  if (NEUTRAL_MOBS.has(mob.mobType)) return 'neutral';
  return PASSIVE_MOBS.has(mob.mobType) ? 'passive' : 'hostile';
}

function effDetection(mob: MobTag): number {
  let r = mob.detectionRange;
  if (mob.personality === 'timid') r *= 1.5;
  if (mob.personality === 'aggressive') r *= 0.8;
  return r;
}

function updateMobAI(entity: number, dt: number, pp: Pos | null, allMobs: number[]): void {
  const ai = aiStates.get(entity),
    mob = mobTags.get(entity);
  const tf = transforms.get(entity),
    vel = velocities.get(entity);
  if (!ai || !mob || !tf || !vel) return;
  ai.timer = Math.max(0, ai.timer - dt);
  const dist = pp ? hDist(tf, pp) : Infinity;
  updateTransitions(ai, mob, dist, classifyMob(mob));
  updateHeadLook(ai, dt, dist);
  checkStuck(entity, ai, vel, dt, mob);
  execBehavior(ai, mob, tf, vel, pp, dist, entity, allMobs, dt);
}

function updateHeadLook(
  ai: { headYaw: number; lookTimer: number },
  dt: number,
  playerDist: number,
): void {
  ai.lookTimer -= dt;
  if (ai.lookTimer <= 0) {
    ai.lookTimer = 2 + Math.random() * 4;
    // Random look-around when player is far, look at player when close
    if (playerDist < 8) ai.headYaw = 0;
    else ai.headYaw = (Math.random() - 0.5) * 1.2;
  }
}

function updateTransitions(
  ai: { state: AiStateName; timer: number },
  mob: MobTag,
  dist: number,
  cls: string,
): void {
  const r = effDetection(mob);
  if (cls === 'passive') passiveTransitions(ai, mob, dist, r);
  else if (cls === 'neutral') neutralTransitions(ai, mob, dist, r);
  else hostileTransitions(ai, dist, r);
}

function passiveTransitions(
  ai: { state: AiStateName; timer: number },
  mob: MobTag,
  d: number,
  r: number,
): void {
  if (mob.personality === 'curious' && d < r && d > 4) ai.state = 'curious';
  else if (d < Math.min(r, 4)) ai.state = 'flee';
  else if (ai.state === 'flee' && d > r * 1.5) enterIdle(ai);
  else if (ai.state === 'curious' && d <= 4) ai.state = 'flee';
}

function neutralTransitions(
  ai: { state: AiStateName; timer: number },
  mob: MobTag,
  d: number,
  r: number,
): void {
  if (mob.retaliating) {
    if (d <= 2.0) ai.state = 'attack';
    else if (d <= r) ai.state = 'retaliate';
    else if (d > r * 2) {
      mob.retaliating = false;
      enterIdle(ai);
    }
  } else {
    if (d < r * 0.5) ai.state = 'flee';
    else if (ai.state === 'flee' && d > r) enterIdle(ai);
  }
}

function hostileTransitions(ai: { state: AiStateName; timer: number }, d: number, r: number): void {
  if (d <= 2.0) ai.state = 'attack';
  else if (d <= r) ai.state = 'chase';
  else if (ai.state === 'chase' && d > r * 1.5) enterIdle(ai);
}

function checkStuck(
  e: number,
  ai: { stuckTimer: number },
  vel: { dx: number; dy: number; dz: number },
  dt: number,
  mob: MobTag,
): void {
  const spd = Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz);
  const interval = mob.mobType === 'rabbit' ? 0.8 : 0.5;
  if (spd < 0.3) {
    ai.stuckTimer += dt;
    if (ai.stuckTimer > interval && (groundedMap.get(e) ?? false)) {
      vel.dy = JUMP_V;
      ai.stuckTimer = 0;
    }
  } else ai.stuckTimer = 0;
}

function execBehavior(
  ai: { state: AiStateName; timer: number; target: number; wanderChangeTimer: number },
  mob: MobTag,
  tf: Pos & { ry: number },
  vel: { dx: number; dy: number; dz: number },
  pp: Pos | null,
  dist: number,
  entity: number,
  allMobs: number[],
  dt: number,
): void {
  switch (ai.state) {
    case 'idle':
      doIdle(ai, vel, mob);
      break;
    case 'wander':
      doWander(ai, tf, vel, mob, entity, allMobs, dt);
      break;
    case 'chase':
    case 'retaliate':
      doChase(tf, vel, mob, pp, dist);
      break;
    case 'attack':
      doAttack(ai, tf, vel, pp, dist);
      break;
    case 'flee':
      doFlee(tf, vel, mob, pp, dist);
      break;
    case 'curious':
      doCurious(tf, vel, mob, pp, dist);
      break;
  }
}
