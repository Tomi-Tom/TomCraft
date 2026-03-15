import { transforms } from '../components/transform';
import { mobTags, type MobTag } from '../components/mobTag';
import { type AiStateName } from '../components/aiState';
import { queryEntities } from '../../core/ecs/query';

type Pos = { x: number; y: number; z: number };
type Pos2 = { x: number; z: number };
const NEUTRAL_MOBS = new Set(['wolf', 'bear']);
const PACK_ALERT_RANGE = 16;

export function hDist(a: Pos2, b: Pos2): number {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

export function enterIdle(ai: { state: AiStateName; timer: number }): void {
  ai.state = 'idle';
  ai.timer = 1 + Math.random() * 3;
}

export function doIdle(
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

export function doWander(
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

export function doChase(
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

export function doAttack(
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

export function doFlee(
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

export function doCurious(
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
