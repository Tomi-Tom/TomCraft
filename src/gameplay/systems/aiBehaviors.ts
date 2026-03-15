import { transforms } from '../components/transform';
import { mobTags, type MobTag } from '../components/mobTag';
import { type AiStateName } from '../components/aiState';
import { queryEntities } from '../../core/ecs/query';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { isSolid, isFluid } from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';
import { HUNT_STYLES, type HuntStyle } from '../data/foodChain';

type Pos = { x: number; y: number; z: number };
type Pos2 = { x: number; z: number };
type AiTimer = {
  state: AiStateName;
  timer: number;
  wanderChangeTimer: number;
  target: number;
  targetRy: number;
};
const NEUTRAL_MOBS = new Set(['wolf', 'bear', 'bee', 'golem', 'snake']);
const HOSTILE_MOBS = new Set([
  'zombie',
  'skeleton',
  'creeper',
  'spider',
  'enderman',
  'slime',
  'ghost',
]);
const PACK_ALERT_RANGE = 16;
let chunkMgr: ChunkManager | null = null;

export function setAiChunkManager(cm: ChunkManager): void {
  chunkMgr = cm;
}

export function hDist(a: Pos2, b: Pos2): number {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

export function enterIdle(ai: { state: AiStateName; timer: number }): void {
  ai.state = 'idle';
  ai.timer = 1.5 + Math.random() * 3;
}

function getBlock(wx: number, wy: number, wz: number): BlockType {
  if (!chunkMgr || wy < 0 || wy >= 64) return BlockType.AIR;
  const chunk = chunkMgr.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

function hasCliffAhead(tf: Pos, angle: number): boolean {
  const ax = Math.floor(tf.x + Math.cos(angle) * 1.5);
  const az = Math.floor(tf.z + Math.sin(angle) * 1.5);
  const by = Math.floor(tf.y);
  const below1 = isSolid(getBlock(ax, by - 1, az));
  const below2 = isSolid(getBlock(ax, by - 2, az));
  return !below1 && !below2;
}

function hasBlockAhead(tf: Pos, angle: number): boolean {
  const ax = Math.floor(tf.x + Math.cos(angle) * 0.8);
  const az = Math.floor(tf.z + Math.sin(angle) * 0.8);
  const by = Math.floor(tf.y);
  return isSolid(getBlock(ax, by, az)) || isFluid(getBlock(ax, by, az));
}

function findSafeAngle(
  tf: Pos,
  preferred: number,
  ai?: AiTimer & { avoidSide: 'left' | 'right' | null; avoidTimer: number },
): number {
  if (!hasCliffAhead(tf, preferred) && !hasBlockAhead(tf, preferred)) {
    if (ai) ai.avoidTimer = 0;
    return preferred;
  }

  // Side memory: continue same direction for 1.5s
  if (ai && ai.avoidSide && ai.avoidTimer > 0) {
    const sign = ai.avoidSide === 'left' ? 1 : -1;
    for (let i = 1; i <= 4; i++) {
      const a = preferred + (sign * (i * Math.PI)) / 4;
      if (!hasCliffAhead(tf, a) && !hasBlockAhead(tf, a)) return a;
    }
  }

  // Try both sides, pick whichever works first and remember
  for (let i = 1; i <= 4; i++) {
    const a1 = preferred + (i * Math.PI) / 4;
    if (!hasCliffAhead(tf, a1) && !hasBlockAhead(tf, a1)) {
      if (ai) {
        ai.avoidSide = 'left';
        ai.avoidTimer = 1.5;
      }
      return a1;
    }
    const a2 = preferred - (i * Math.PI) / 4;
    if (!hasCliffAhead(tf, a2) && !hasBlockAhead(tf, a2)) {
      if (ai) {
        ai.avoidSide = 'right';
        ai.avoidTimer = 1.5;
      }
      return a2;
    }
  }
  return preferred + Math.PI;
}

export function doIdle(ai: AiTimer, vel: { dx: number; dz: number }, mob: MobTag): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    ai.state = 'wander';
    ai.target = Math.random() * Math.PI * 2;
    ai.timer = (2 + Math.random() * 4) * (mob.personality === 'lazy' ? 2.0 : 1.0);
    ai.wanderChangeTimer = 1.5 + Math.random() * 3;
  }
}

export function doWander(
  ai: AiTimer & { avoidSide: 'left' | 'right' | null; avoidTimer: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
  allMobs: number[],
  dt: number,
): void {
  ai.wanderChangeTimer -= dt;
  if (ai.avoidTimer > 0) ai.avoidTimer -= dt;
  if (ai.wanderChangeTimer <= 0) {
    ai.target += (Math.random() - 0.5) * Math.PI * 0.8;
    ai.wanderChangeTimer = 1.5 + Math.random() * 3;
  }
  let angle = ai.target;
  if (mob.personality === 'social') angle = biasToAlly(angle, entity, mob, allMobs);
  angle = findSafeAngle(tf, angle, ai);
  ai.target = angle;
  const sm = mob.personality === 'lazy' ? 0.5 : 1.0;
  vel.dx = Math.cos(angle) * mob.moveSpeed * 0.45 * sm;
  vel.dz = Math.sin(angle) * mob.moveSpeed * 0.45 * sm;
  ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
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

function steerToward(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  target: Pos2,
  speed: number,
  ai?: AiTimer,
): void {
  const dx = target.x - tf.x,
    dz = target.z - tf.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.001) return;
  let angle = Math.atan2(dz, dx);
  angle = findSafeAngle(tf, angle);
  vel.dx = Math.cos(angle) * speed;
  vel.dz = Math.sin(angle) * speed;
  const ry = Math.atan2(-vel.dx, -vel.dz);
  if (ai) {
    ai.targetRy = ry;
  } else {
    tf.ry = ry;
  }
}

export function doChase(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
  ai?: AiTimer,
): void {
  if (!pp || dist < 0.001) return;
  const sm = mob.personality === 'aggressive' ? 1.25 : 1.0;
  steerToward(tf, vel, pp, mob.moveSpeed * sm, ai);
}

export function doAttack(
  ai: { state: AiStateName; targetRy: number },
  tf: Pos2 & { ry: number },
  vel: { dx: number; dz: number },
  pp: Pos2 | null,
  dist: number,
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (pp && dist > 0.001) ai.targetRy = Math.atan2(-(pp.x - tf.x), -(pp.z - tf.z));
  if (dist > 3.0) ai.state = 'chase';
}

export function doFlee(
  ai: AiTimer & {
    avoidSide: 'left' | 'right' | null;
    avoidTimer: number;
    nearestPredator: number | null;
  },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  const fm = mob.personality === 'timid' ? 1.3 : 1.0;
  const threatAngle = Math.atan2(pp.z - tf.z, pp.x - tf.x);
  const homeAngle = Math.atan2(mob.homeZ - tf.z, mob.homeX - tf.x);

  // Score 8 candidate directions
  let bestAngle = threatAngle + Math.PI;
  let bestScore = -Infinity;
  for (let i = 0; i < 8; i++) {
    const candidate = (i * Math.PI * 2) / 8;
    // Away from threat: highest when candidate is opposite threat
    const awayFromThreat = Math.cos(candidate - threatAngle - Math.PI);
    // Toward home: mild bias
    const towardHome = Math.cos(candidate - homeAngle) * 0.5;
    // Safety check
    const cliff = hasCliffAhead(tf, candidate);
    const blocked = hasBlockAhead(tf, candidate);
    const safe = !cliff && !blocked ? 1 : -2;
    const score = awayFromThreat + towardHome + safe;
    if (score > bestScore) {
      bestScore = score;
      bestAngle = candidate;
    }
  }

  vel.dx = Math.cos(bestAngle) * mob.moveSpeed * 1.3 * fm;
  vel.dz = Math.sin(bestAngle) * mob.moveSpeed * 1.3 * fm;
  ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
}

export function doCurious(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
  ai?: AiTimer,
): void {
  if (!pp || dist < 0.001) return;
  steerToward(tf, vel, pp, mob.moveSpeed * 0.3, ai);
}

export function doHop(
  ai: AiTimer,
  _tf: Pos & { ry: number },
  vel: { dx: number; dy: number; dz: number },
  mob: MobTag,
): void {
  if (ai.timer <= 0) {
    vel.dy = 5;
    const angle = ai.target;
    vel.dx = Math.sin(angle) * mob.moveSpeed * 0.5;
    vel.dz = Math.cos(angle) * mob.moveSpeed * 0.5;
    ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
    ai.timer = 1 + Math.random();
    if (Math.random() < 0.3) ai.target = Math.random() * Math.PI * 2;
  }
}

export function doTeleport(ai: AiTimer, tf: Pos & { ry: number }): void {
  if (ai.timer <= 0) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 8 + Math.random() * 8;
    const nx = tf.x + Math.cos(angle) * dist;
    const nz = tf.z + Math.sin(angle) * dist;
    const bx = Math.floor(nx),
      by = Math.floor(tf.y),
      bz = Math.floor(nz);
    const blockAtFeet = getBlock(bx, by, bz);
    const blockAtHead = getBlock(bx, by + 1, bz);
    const blockBelow = getBlock(bx, by - 1, bz);
    if (
      !isSolid(blockAtFeet) &&
      !isSolid(blockAtHead) &&
      !isFluid(blockAtFeet) &&
      isSolid(blockBelow)
    ) {
      tf.x = nx;
      tf.z = nz;
    }
    ai.state = 'wander';
    ai.timer = 3 + Math.random() * 2;
  }
}

export function doDefend(
  ai: AiTimer & { targetEntity: number | null },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
): void {
  let closestDist = Infinity;
  let closestPos: Pos | null = null;
  let closestEntity: number | null = null;
  for (const [e, m] of mobTags.entries()) {
    if (e === entity) continue;
    if (!HOSTILE_MOBS.has(m.mobType)) continue;
    const ot = transforms.get(e);
    if (!ot) continue;
    const d = hDist(tf, ot);
    if (d < mob.detectionRange && d < closestDist) {
      closestDist = d;
      closestPos = ot;
      closestEntity = e;
    }
  }
  if (closestPos && closestEntity !== null) {
    ai.targetEntity = closestEntity;
    if (closestDist <= 2.5) {
      vel.dx = 0;
      vel.dz = 0;
      ai.targetRy = Math.atan2(-(closestPos.x - tf.x), -(closestPos.z - tf.z));
    } else {
      steerToward(tf, vel, closestPos, mob.moveSpeed, ai);
    }
  } else {
    ai.targetEntity = null;
    ai.state = 'wander';
    ai.timer = 2 + Math.random() * 3;
    ai.target = Math.random() * Math.PI * 2;
    ai.wanderChangeTimer = 1.5 + Math.random() * 3;
  }
}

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

/* ─── New behaviors ──────────────────────────────────────────────── */

export function doSleep(
  ai: { state: AiStateName; timer: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  vel.dx = 0;
  vel.dz = 0;
  // Wake up when rested
  if (mob.fatigue < 20) {
    enterIdle(ai);
  }
}

export function doEat(
  ai: { state: AiStateName; timer: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  _dt: number,
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    mob.hunger = Math.max(0, mob.hunger - 30);
    enterIdle(ai);
  }
}

export function doHunt(
  ai: AiTimer & { nearestPrey: number | null; targetEntity: number | null; state: AiStateName },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
  _dt: number,
): void {
  if (ai.nearestPrey === null) {
    enterIdle(ai);
    return;
  }
  const preyTf = transforms.get(ai.nearestPrey);
  if (!preyTf) {
    ai.nearestPrey = null;
    enterIdle(ai);
    return;
  }

  const d = hDist(tf, preyTf);
  const style: HuntStyle = HUNT_STYLES[mob.mobType] ?? 'standard';

  // If prey within 2 blocks, transition to attack
  if (d < 2) {
    ai.state = 'attack';
    ai.targetEntity = ai.nearestPrey;
    return;
  }

  switch (style) {
    case 'stealth': {
      // Fox: slow approach at distance, sprint burst close
      const speed = d > 4 ? mob.moveSpeed * 0.3 : mob.moveSpeed * 1.5;
      steerToward(tf, vel, preyTf, speed, ai);
      break;
    }
    case 'pack': {
      // Wolf: flanking offset based on entity ID parity
      const flankSign = entity % 2 === 0 ? 1 : -1;
      const baseAngle = Math.atan2(preyTf.z - tf.z, preyTf.x - tf.x);
      const flankAngle = baseAngle + flankSign * (Math.PI / 4); // ±45 degrees
      const flankTarget: Pos2 = {
        x: preyTf.x + Math.cos(flankAngle + Math.PI) * 3,
        z: preyTf.z + Math.sin(flankAngle + Math.PI) * 3,
      };
      // If close enough to flanking position or close to prey, go direct
      const flankDist = hDist(tf, flankTarget);
      if (flankDist < 2 || d < 4) {
        steerToward(tf, vel, preyTf, mob.moveSpeed, ai);
      } else {
        steerToward(tf, vel, flankTarget, mob.moveSpeed, ai);
      }
      // Alert pack
      alertPack(entity);
      break;
    }
    case 'ambush': {
      // Snake: stay still until prey < 2.5 blocks, then burst
      if (d > 2.5) {
        vel.dx = 0;
        vel.dz = 0;
        ai.targetRy = Math.atan2(-(preyTf.x - tf.x), -(preyTf.z - tf.z));
      } else {
        steerToward(tf, vel, preyTf, mob.moveSpeed * 1.5, ai);
      }
      break;
    }
    case 'charge': {
      // Bear: direct at full speed
      steerToward(tf, vel, preyTf, mob.moveSpeed, ai);
      break;
    }
    default: {
      // Standard: direct chase
      steerToward(tf, vel, preyTf, mob.moveSpeed, ai);
      break;
    }
  }
}

export function doReturnHome(
  ai: AiTimer,
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  const home: Pos2 = { x: mob.homeX, z: mob.homeZ };
  const d = hDist(tf, home);
  if (d < mob.territoryRadius * 0.5) {
    enterIdle(ai);
    return;
  }
  steerToward(tf, vel, home, mob.moveSpeed * 0.6, ai);
}

export function doGuardTerritory(
  ai: AiTimer & {
    targetEntity: number | null;
    territoryIntruder: number | null;
    state: AiStateName;
  },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
): void {
  if (ai.territoryIntruder === null) {
    enterIdle(ai);
    return;
  }
  const intruderTf = transforms.get(ai.territoryIntruder);
  if (!intruderTf) {
    ai.territoryIntruder = null;
    enterIdle(ai);
    return;
  }
  const d = hDist(tf, intruderTf);
  if (d <= 2) {
    ai.state = 'attack';
    ai.targetEntity = ai.territoryIntruder;
  } else {
    steerToward(tf, vel, intruderTf, mob.moveSpeed, ai);
  }
}

export function doSocialize(
  ai: AiTimer & { targetEntity: number | null },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
): void {
  vel.dx = 0;
  vel.dz = 0;
  // Face target entity
  if (ai.targetEntity !== null) {
    const otherTf = transforms.get(ai.targetEntity);
    if (otherTf) {
      ai.targetRy = Math.atan2(-(otherTf.x - tf.x), -(otherTf.z - tf.z));
    }
  }
  if (ai.timer <= 0) {
    enterIdle(ai);
  }
}

export function doPerch(ai: AiTimer, vel: { dx: number; dz: number }): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    enterIdle(ai);
  }
}

export function doSymbiosis(
  ai: AiTimer & {
    symbiosisTarget: {
      type: string;
      entity: number | null;
      block: { x: number; y: number; z: number } | null;
    } | null;
    symbiosisTimer: number;
    state: AiStateName;
  },
  tf: Pos & { ry: number },
  vel: { dx: number; dy: number; dz: number },
  dt: number,
): void {
  vel.dx = 0;
  vel.dz = 0;

  if (!ai.symbiosisTarget) {
    enterIdle(ai);
    return;
  }

  ai.symbiosisTimer -= dt;
  if (ai.symbiosisTimer <= 0) {
    enterIdle(ai);
    return;
  }

  const st = ai.symbiosisTarget;

  switch (st.type) {
    case 'ride': {
      // Follow partner mob position, y offset +1.0
      if (st.entity !== null) {
        const partnerTf = transforms.get(st.entity);
        if (partnerTf) {
          tf.x = partnerTf.x;
          tf.z = partnerTf.z;
          tf.y = partnerTf.y + 1.0;
        } else {
          enterIdle(ai);
        }
      }
      break;
    }
    case 'pollinate': {
      // Orbit target block (circular path, radius 1.5)
      if (st.block) {
        const elapsed = ai.symbiosisTimer; // use as phase
        const angle = elapsed * 2; // orbiting speed
        tf.x = st.block.x + 0.5 + Math.cos(angle) * 1.5;
        tf.z = st.block.z + 0.5 + Math.sin(angle) * 1.5;
        tf.y = st.block.y + 1.0;
        ai.targetRy = angle + Math.PI / 2;
      }
      break;
    }
    case 'school': {
      // Align direction with partner fish
      if (st.entity !== null) {
        const partnerTf = transforms.get(st.entity);
        if (partnerTf) {
          ai.targetRy = (partnerTf as Pos & { ry: number }).ry ?? 0;
          const angle = Math.atan2(partnerTf.z - tf.z, partnerTf.x - tf.x);
          const d = hDist(tf, partnerTf);
          if (d > 2) {
            vel.dx = Math.cos(angle) * 1.5;
            vel.dz = Math.sin(angle) * 1.5;
          }
        }
      }
      break;
    }
    default: {
      // Stop movement
      vel.dx = 0;
      vel.dz = 0;
      break;
    }
  }
}
