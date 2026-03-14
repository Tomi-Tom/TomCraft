import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { aiStates, type AiStateName } from '../components/aiState';
import { mobTags, type MobTag } from '../components/mobTag';
import { playerTags } from '../components/playerTag';
import { groundedMap } from './collisionSystem';
import { getIsNight } from './spawnSystem';

type Pos = { x: number; y: number; z: number };
type Pos2 = { x: number; z: number };
const JUMP_V = 6.5;
const PASSIVE_MOBS = new Set(['cow', 'pig', 'sheep', 'chicken', 'rabbit', 'fox']);
const NEUTRAL_MOBS = new Set(['wolf', 'bear']);
const PACK_ALERT_RANGE = 16;

export function createAiSystem(): System {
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
function hDist(a: Pos2, b: Pos2): number {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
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
  const ai = aiStates.get(entity);
  const mob = mobTags.get(entity);
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!ai || !mob || !tf || !vel) return;
  ai.timer = Math.max(0, ai.timer - dt);
  const dist = pp ? hDist(tf, pp) : Infinity;
  updateTransitions(ai, mob, dist, classifyMob(mob));
  checkStuck(entity, ai, vel, dt, mob);
  execBehavior(ai, mob, tf, vel, pp, dist, entity, allMobs);
}

function enterIdle(ai: { state: AiStateName; timer: number }): void {
  ai.state = 'idle';
  ai.timer = 1 + Math.random() * 3;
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
  ai: { state: AiStateName; timer: number; target: number },
  mob: MobTag,
  tf: Pos & { ry: number },
  vel: { dx: number; dy: number; dz: number },
  pp: Pos | null,
  dist: number,
  entity: number,
  allMobs: number[],
): void {
  switch (ai.state) {
    case 'idle':
      doIdle(ai, vel, mob);
      break;
    case 'wander':
      doWander(ai, tf, vel, mob, entity, allMobs);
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

function doIdle(
  ai: { state: AiStateName; timer: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    ai.state = 'wander';
    ai.timer = (2 + Math.random() * 4) * (mob.personality === 'lazy' ? 2.0 : 1.0);
  }
}

function doWander(
  ai: { state: AiStateName; timer: number; target: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
  allMobs: number[],
): void {
  let angle = ai.target;
  if (mob.personality === 'social') angle = biasToAlly(angle, entity, mob, allMobs);
  const sm = mob.personality === 'lazy' ? 0.5 : 1.0;
  vel.dx = Math.cos(angle) * mob.moveSpeed * 0.45 * sm;
  vel.dz = Math.sin(angle) * mob.moveSpeed * 0.45 * sm;
  tf.ry = Math.atan2(-vel.dx, -vel.dz);
  if (ai.timer <= 0) enterIdle(ai);
}

function biasToAlly(angle: number, entity: number, mob: MobTag, allMobs: number[]): number {
  let closest = Infinity,
    allyAng = angle;
  const tf = transforms.get(entity);
  if (!tf) return angle;
  for (const o of allMobs) {
    if (o === entity) continue;
    const om = mobTags.get(o);
    if (!om || om.mobType !== mob.mobType) continue;
    const ot = transforms.get(o);
    if (!ot) continue;
    const d = hDist(tf, ot);
    if (d < closest && d > 1) {
      closest = d;
      allyAng = Math.atan2(ot.z - tf.z, ot.x - tf.x);
    }
  }
  return closest < 20 ? angle * 0.5 + allyAng * 0.5 : angle;
}

function doChase(
  tf: Pos2 & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  const dx = pp.x - tf.x,
    dz = pp.z - tf.z;
  const sm = mob.personality === 'aggressive' ? 1.25 : 1.0;
  vel.dx = (dx / dist) * mob.moveSpeed * sm;
  vel.dz = (dz / dist) * mob.moveSpeed * sm;
  tf.ry = Math.atan2(-dx, -dz);
}

function doAttack(
  ai: { state: AiStateName },
  tf: Pos2 & { ry: number },
  vel: { dx: number; dz: number },
  pp: Pos2 | null,
  dist: number,
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (pp && dist > 0.001) tf.ry = Math.atan2(-(pp.x - tf.x), -(pp.z - tf.z));
  if (dist > 3.0) ai.state = 'chase';
}

function doFlee(
  tf: Pos2 & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  const dx = pp.x - tf.x,
    dz = pp.z - tf.z;
  const fm = mob.personality === 'timid' ? 1.3 : 1.0;
  vel.dx = -(dx / dist) * mob.moveSpeed * 1.3 * fm;
  vel.dz = -(dz / dist) * mob.moveSpeed * 1.3 * fm;
  tf.ry = Math.atan2(dx, dz);
}

function doCurious(
  tf: Pos2 & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  const dx = pp.x - tf.x,
    dz = pp.z - tf.z;
  vel.dx = (dx / dist) * mob.moveSpeed * 0.3;
  vel.dz = (dz / dist) * mob.moveSpeed * 0.3;
  tf.ry = Math.atan2(-dx, -dz);
}

/** Alert nearby pack members when one neutral mob is hit. */
export function alertPack(hitEntity: number): void {
  const mob = mobTags.get(hitEntity);
  if (!mob || !NEUTRAL_MOBS.has(mob.mobType)) return;
  mob.retaliating = true;
  const tf = transforms.get(hitEntity);
  if (!tf) return;
  for (const o of queryEntities([transforms, mobTags])) {
    if (o === hitEntity) continue;
    const om = mobTags.get(o),
      ot = transforms.get(o);
    if (om && ot && om.mobType === mob.mobType && hDist(tf, ot) <= PACK_ALERT_RANGE)
      om.retaliating = true;
  }
}
