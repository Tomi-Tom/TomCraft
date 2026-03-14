import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { aiStates, type AiStateName } from '../components/aiState';
import { mobTags } from '../components/mobTag';
import { playerTags } from '../components/playerTag';
import { groundedMap } from './collisionSystem';

const JUMP_V = 6.5;
const PASSIVE_MOBS = new Set(['cow', 'pig', 'sheep', 'chicken']);

export function createAiSystem(): System {
  return {
    name: 'ai',
    update(dt: number): void {
      const playerPos = getPlayerPos();
      const mobs = queryEntities([transforms, velocities, aiStates, mobTags]);
      for (const entity of mobs) {
        updateMobAI(entity, dt, playerPos);
      }
    },
  };
}

function getPlayerPos(): { x: number; y: number; z: number } | null {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return null;
  const tf = transforms.get(players[0]);
  return tf ?? null;
}

function updateMobAI(
  entity: number,
  dt: number,
  playerPos: { x: number; y: number; z: number } | null,
): void {
  const ai = aiStates.get(entity)!;
  const mob = mobTags.get(entity)!;
  const tf = transforms.get(entity)!;
  const vel = velocities.get(entity)!;

  ai.timer = Math.max(0, ai.timer - dt);

  const dist = playerPos ? horizontalDist(tf, playerPos) : Infinity;
  const isPassive = PASSIVE_MOBS.has(mob.mobType);

  updateTransitions(ai, mob, dist, isPassive);
  checkStuck(entity, ai, vel, dt);
  executeBehavior(ai, mob, tf, vel, playerPos, dist);
}

function updateTransitions(
  ai: { state: AiStateName; timer: number },
  mob: { detectionRange: number; moveSpeed: number },
  dist: number,
  isPassive: boolean,
): void {
  if (isPassive) {
    if (dist < mob.detectionRange) ai.state = 'flee';
    else if (ai.state === 'flee' && dist > mob.detectionRange * 1.5) enterIdle(ai);
  } else {
    if (dist <= 2.0) ai.state = 'attack';
    else if (dist <= mob.detectionRange) ai.state = 'chase';
    else if (ai.state === 'chase' && dist > mob.detectionRange * 1.5) enterIdle(ai);
  }
}

function enterIdle(ai: { state: AiStateName; timer: number }): void {
  ai.state = 'idle';
  ai.timer = 1 + Math.random() * 3;
}

function checkStuck(
  entity: number,
  ai: { stuckTimer: number },
  vel: { dx: number; dy: number; dz: number },
  dt: number,
): void {
  const speed = Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz);
  if (speed < 0.3) {
    ai.stuckTimer += dt;
    if (ai.stuckTimer > 0.5 && (groundedMap.get(entity) ?? false)) {
      vel.dy = JUMP_V;
      ai.stuckTimer = 0;
    }
  } else {
    ai.stuckTimer = 0;
  }
}

function executeBehavior(
  ai: { state: AiStateName; timer: number; target: number },
  mob: { moveSpeed: number; attackCooldown: number; attackDamage: number },
  tf: { x: number; y: number; z: number; ry: number },
  vel: { dx: number; dy: number; dz: number },
  playerPos: { x: number; y: number; z: number } | null,
  dist: number,
): void {
  switch (ai.state) {
    case 'idle': handleIdle(ai, vel); break;
    case 'wander': handleWander(ai, tf, vel, mob); break;
    case 'chase': handleChase(tf, vel, mob, playerPos, dist); break;
    case 'attack': handleAttack(ai, tf, vel, playerPos, dist); break;
    case 'flee': handleFlee(tf, vel, mob, playerPos, dist); break;
  }
}

function handleIdle(
  ai: { state: AiStateName; timer: number },
  vel: { dx: number; dz: number },
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    ai.state = 'wander';
    ai.timer = 2 + Math.random() * 4;
  }
}

function handleWander(
  ai: { state: AiStateName; timer: number; target: number },
  tf: { ry: number },
  vel: { dx: number; dz: number },
  mob: { moveSpeed: number },
): void {
  const angle = ai.target;
  vel.dx = Math.cos(angle) * mob.moveSpeed * 0.45;
  vel.dz = Math.sin(angle) * mob.moveSpeed * 0.45;
  tf.ry = Math.atan2(-vel.dx, -vel.dz);
  if (ai.timer <= 0) enterIdle(ai);
}

function handleChase(
  tf: { x: number; z: number; ry: number },
  vel: { dx: number; dz: number },
  mob: { moveSpeed: number },
  playerPos: { x: number; z: number } | null,
  dist: number,
): void {
  if (!playerPos || dist < 0.001) return;
  const dx = playerPos.x - tf.x;
  const dz = playerPos.z - tf.z;
  vel.dx = (dx / dist) * mob.moveSpeed;
  vel.dz = (dz / dist) * mob.moveSpeed;
  tf.ry = Math.atan2(-dx, -dz);
}

function handleAttack(
  ai: { state: AiStateName; timer: number },
  tf: { x: number; z: number; ry: number },
  vel: { dx: number; dz: number },
  playerPos: { x: number; z: number } | null,
  dist: number,
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (playerPos && dist > 0.001) {
    tf.ry = Math.atan2(-(playerPos.x - tf.x), -(playerPos.z - tf.z));
  }
  if (dist > 3.0) ai.state = 'chase';
}

function handleFlee(
  tf: { x: number; z: number; ry: number },
  vel: { dx: number; dz: number },
  mob: { moveSpeed: number },
  playerPos: { x: number; z: number } | null,
  dist: number,
): void {
  if (!playerPos || dist < 0.001) return;
  const dx = playerPos.x - tf.x;
  const dz = playerPos.z - tf.z;
  vel.dx = -(dx / dist) * mob.moveSpeed * 1.3;
  vel.dz = -(dz / dist) * mob.moveSpeed * 1.3;
  tf.ry = Math.atan2(dx, dz);
}

function horizontalDist(
  a: { x: number; z: number },
  b: { x: number; z: number },
): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}
