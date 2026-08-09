/**
 * @file aiSystem.ts
 * @description Mob AI system: need evaluation, priority state transitions, unstuck jumps, distance throttling
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { aiStates, type AiStateName, type AiState } from '../components/aiState';
import { mobTags, type MobTag } from '../components/mobTag';
import { playerTags } from '../components/playerTag';
import { groundedMap } from './collisionSystem';
import { getIsNight } from './spawnSystem';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { isPredator } from '../data/foodChain';
import { AI_SLEEP_DISTANCE } from '../data/gameplayConstants';
import { generateNoise, playProceduralBuffer } from '../../audio/audioEngine';
import { hDist, enterIdle, setAiChunkManager } from './aiBehaviors';
// Imported from the leaf module rather than the aiBehaviors hub so that
// classifyMob and alertPack read the very same Set: a second local copy is how
// iron_golem ended up classified neutral here but ignored by alertPack.
import { NEUTRAL_MOBS, GUARDIAN_MOBS } from './behaviors/aiUtils';
import { getNearbyEntities } from './entitySpatialIndex';
import { villagerTags } from '../components/villagerTag';
import { updateVillagerSchedule, updateChildGrowth } from './villagerAI';
import { dispatchBehavior } from './behaviorRegistry';

export { alertPack } from './aiBehaviors';

type Pos = { x: number; y: number; z: number };
const JUMP_V = 6.5;
const PASSIVE_MOBS = new Set([
  'cow',
  'pig',
  'sheep',
  'chicken',
  'rabbit',
  'fox',
  'bat',
  'frog',
  'turtle',
  'fish',
  'bird',
  'mushroom',
  'villager',
  // Passive animals (P4-1: #448-#499)
  'horse',
  'donkey',
  'mule',
  'llama',
  'cat',
]);

// Track creepers that have already hissed for their current chase
const creeperHissed = new Set<number>();

function playCreeperHiss(): void {
  const buf = generateNoise(0.3, 2000, 8000);
  playProceduralBuffer(buf, 0.6, 0.05, 'mob');
}

const PRIORITY: Record<AiStateName, number> = {
  flee: 100,
  attack: 90,
  retaliate: 90,
  chase: 85,
  teleport: 85,
  sleep: 70,
  hunt: 60,
  eat: 60,
  go_home: 55,
  return_home: 50,
  guard_territory: 50,
  work: 40,
  trade: 35,
  breed: 35,
  socialize: 30,
  symbiosis: 30,
  perch: 30,
  hop: 20,
  defend: 20,
  curious: 15,
  wander: 10,
  idle: 0,
  // Dragon flight states (P3-5) — the dragon is filtered out of updateMobAI
  // before tryTransition runs, so these priorities are never consulted; the
  // Record<AiStateName, number> just needs to be exhaustive for tsc.
  circle: 0,
  charge: 80,
  perch_dragon: 0,
  land: 0,
  fireball: 80,
};

// Counter for evaluateNeeds throttle (0.5s interval)
let needsAccum = 0;

// Tick counter for AI sleep throttling of distant mobs
let aiTickCount = 0;

/** Drop a creeper from the per-session "already hissed" set. Called from the
 *  EntityDied bus listener in registerCoreSystems so that respawning a creeper
 *  with a recycled entity ID does not silently inherit the previous hiss state. */
export function clearCreeperHissed(entity: number): void {
  creeperHissed.delete(entity);
}

export function createAiSystem(cm?: ChunkManager): System {
  if (cm) setAiChunkManager(cm);
  return {
    name: 'ai',
    update(dt: number): void {
      needsAccum += dt;
      const runNeeds = needsAccum >= 0.5;
      if (runNeeds) needsAccum -= 0.5;

      aiTickCount++;
      const pp = getPlayerPos();
      const mobs = queryEntities([transforms, velocities, aiStates, mobTags]);
      for (const e of mobs) updateMobAI(e, dt, pp, runNeeds, aiTickCount);
    },
    cleanup(): void {
      creeperHissed.clear();
      needsAccum = 0;
      aiTickCount = 0;
    },
  };
}

export function getPlayerPos(): Pos | null {
  const p = queryEntities([transforms, playerTags]);
  return p.length ? (transforms.get(p[0]) ?? null) : null;
}

function classifyMob(mob: MobTag): 'passive' | 'hostile' | 'neutral' {
  if (mob.mobType === 'spider') return getIsNight() ? 'hostile' : 'neutral';
  if (NEUTRAL_MOBS.has(mob.mobType)) return 'neutral';
  return PASSIVE_MOBS.has(mob.mobType) ? 'passive' : 'hostile';
}

function effDetection(mob: MobTag, _ai: AiState): number {
  let r = mob.detectionRange;
  if (mob.personality === 'timid') r *= 1.5;
  if (mob.personality === 'aggressive') r *= 0.8;
  // Fatigue reduces detection
  if (mob.fatigue > 90) r /= 2;
  // Hungry predators are more alert
  if (mob.hunger > 60 && isPredator(mob.mobType)) r *= 1.3;
  return r;
}

function tryTransition(ai: AiState, newState: AiStateName): boolean {
  if (PRIORITY[newState] > PRIORITY[ai.state]) {
    ai.state = newState;
    return true;
  }
  return false;
}

function evaluateNeeds(ai: AiState, mob: MobTag, dist: number, cls: string, entity: number): void {
  const r = effDetection(mob, ai);

  // 1. Predator nearby → flee
  if (ai.nearestPredator !== null) {
    tryTransition(ai, 'flee');
    return;
  }

  // 2. Retaliating
  if (mob.retaliating) {
    if (dist <= 2.0) tryTransition(ai, 'attack');
    else if (dist <= r) tryTransition(ai, 'retaliate');
    else if (dist > r * 2) {
      mob.retaliating = false;
      enterIdle(ai);
    }
    return;
  }

  // 3. High fatigue → sleep (not in combat)
  if (
    mob.fatigue > 80 &&
    ai.state !== 'attack' &&
    ai.state !== 'retaliate' &&
    ai.state !== 'flee'
  ) {
    tryTransition(ai, 'sleep');
  }

  // 4. Hunger
  if (mob.hunger > 60) {
    if (isPredator(mob.mobType)) tryTransition(ai, 'hunt');
    else if (tryTransition(ai, 'eat')) ai.timer = 3;
  }

  // 5. Too far from home
  evaluateHomeDistance(ai, mob, entity);

  // 6. Territory intruder
  if (ai.territoryIntruder !== null) tryTransition(ai, 'guard_territory');

  // 7. Symbiosis
  if (ai.symbiosisTarget !== null && Math.random() < 0.15) {
    if (tryTransition(ai, 'symbiosis')) ai.symbiosisTimer = 5 + Math.random() * 10;
  }

  // 8. Socialize with same-species mob nearby
  trySocialize(ai, mob, entity);

  // 9-10. Special mob behaviors
  evaluateSpecialMobs(ai, mob);

  // 11. Fallback hostile/passive/neutral transitions
  if (cls === 'passive') passiveTransitions(ai, mob, dist, r);
  else if (cls === 'neutral') neutralTransitions(ai, mob, dist, r);
  else hostileTransitions(ai, mob, dist, r, entity);
}

function evaluateHomeDistance(ai: AiState, mob: MobTag, entity: number): void {
  const homeDx = mob.homeX - (transforms.get(entity)?.x ?? 0);
  const homeDz = mob.homeZ - (transforms.get(entity)?.z ?? 0);
  const homeDist = Math.sqrt(homeDx * homeDx + homeDz * homeDz);
  if (homeDist > mob.territoryRadius * 1.5) tryTransition(ai, 'return_home');
}

function trySocialize(ai: AiState, mob: MobTag, entity: number): void {
  if (Math.random() >= 0.15) return;
  const tf = transforms.get(entity);
  if (!tf) return;
  const nearby = getNearbyEntities(tf.x, tf.z, 8);
  for (const o of nearby) {
    if (o === entity) continue;
    const om = mobTags.get(o),
      ot = transforms.get(o);
    if (om && ot && om.mobType === mob.mobType && hDist(tf, ot) < 8) {
      if (tryTransition(ai, 'socialize')) {
        ai.targetEntity = o;
        ai.timer = 3 + Math.random() * 3;
      }
      break;
    }
  }
}

function evaluateSpecialMobs(ai: AiState, mob: MobTag): void {
  if (
    (mob.mobType === 'bird' || mob.mobType === 'frog') &&
    ai.state === 'idle' &&
    Math.random() < 0.1
  ) {
    if (tryTransition(ai, 'perch')) ai.timer = 5 + Math.random() * 5;
  }
  if (mob.mobType === 'frog' && (ai.state === 'wander' || ai.state === 'idle')) ai.state = 'hop';
  if (mob.mobType === 'golem' && ai.state !== 'retaliate' && ai.state !== 'attack')
    ai.state = 'defend';
}

function passiveTransitions(ai: AiState, mob: MobTag, d: number, r: number): void {
  if (mob.personality === 'curious' && d < r && d > 2.5) tryTransition(ai, 'curious');
  else if (d < Math.min(r, 2.5)) {
    // 30% chance passive mobs just watch curiously instead of fleeing
    if (Math.random() < 0.3) tryTransition(ai, 'curious');
    else tryTransition(ai, 'flee');
  } else if (ai.state === 'flee' && d > r * 1.5) enterIdle(ai);
  else if (ai.state === 'curious' && d <= 2.5) tryTransition(ai, 'flee');
}

function neutralTransitions(ai: AiState, mob: MobTag, d: number, r: number): void {
  if (mob.retaliating) {
    if (d <= 2.0) tryTransition(ai, 'attack');
    else if (d <= r) tryTransition(ai, 'retaliate');
    else if (d > r * 2) {
      mob.retaliating = false;
      enterIdle(ai);
    }
  } else if (!GUARDIAN_MOBS.has(mob.mobType)) {
    // Skittish neutrals (wolf, bear, bee, snake) give ground when the player
    // walks into the inner quarter of their detection radius.
    if (d < r * 0.25) tryTransition(ai, 'flee');
    else if (ai.state === 'flee' && d > r) enterIdle(ai);
  } else if (ai.state === 'flee') {
    // Guardians never flee the player: they exist to hold a position. The only
    // way one is in 'flee' here is the predator rule at the top of
    // evaluateNeeds, and that rule returns early while the predator is still
    // around — so reaching this point means the threat is gone and the guardian
    // must go back to its post rather than keep retreating.
    enterIdle(ai);
  }
}

function hostileTransitions(ai: AiState, mob: MobTag, d: number, r: number, entity: number): void {
  // Enderman: only chase when very close, teleports when losing target
  if (mob.mobType === 'enderman') {
    if (d <= 2.0) tryTransition(ai, 'attack');
    else if (d <= r * 0.5) tryTransition(ai, 'chase');
    else if (ai.state === 'chase' && d > r) {
      ai.state = 'teleport';
      ai.timer = 0.3;
    }
    return;
  }
  const wasChasing = ai.state === 'chase';
  if (d <= 2.0) tryTransition(ai, 'attack');
  else if (d <= r) tryTransition(ai, 'chase');
  else if (wasChasing && d > r * 1.5) {
    enterIdle(ai);
    creeperHissed.delete(entity);
  }
  // Creeper hiss warning on chase entry within 8 blocks
  if (mob.mobType === 'creeper' && ai.state === 'chase' && !wasChasing) {
    if (d <= 8 && !creeperHissed.has(entity)) {
      creeperHissed.add(entity);
      playCreeperHiss();
    }
  }
}

function updateLookTarget(ai: AiState, dt: number): void {
  // Priority look targets
  if (ai.nearestPredator !== null) {
    const predTf = transforms.get(ai.nearestPredator);
    if (predTf) {
      ai.lookTarget = { x: predTf.x, z: predTf.z };
      return;
    }
  }

  if ((ai.state === 'hunt' || ai.state === 'chase') && ai.nearestPrey !== null) {
    const preyTf = transforms.get(ai.nearestPrey);
    if (preyTf) {
      ai.lookTarget = { x: preyTf.x, z: preyTf.z };
      return;
    }
  }

  if (ai.state === 'socialize' && ai.targetEntity !== null) {
    const otherTf = transforms.get(ai.targetEntity);
    if (otherTf) {
      ai.lookTarget = { x: otherTf.x, z: otherTf.z };
      return;
    }
  }

  // Default: random head look
  ai.lookTarget = null;
  ai.lookTimer -= dt;
  if (ai.lookTimer <= 0) {
    ai.lookTimer = 2 + Math.random() * 3;
    ai.headYaw = (Math.random() - 0.5) * 1.2;
  }
}

function updateMobAI(
  entity: number,
  dt: number,
  pp: Pos | null,
  runNeeds: boolean,
  tickCount: number,
): void {
  const ai = aiStates.get(entity),
    mob = mobTags.get(entity);
  const tf = transforms.get(entity),
    vel = velocities.get(entity);
  if (!ai || !mob || !tf || !vel) return;
  // Boss dragon is driven exclusively by dragonBossSystem (P3-5) — skip generic
  // AI to avoid double-update (terrestrial transitions + checkStuck would
  // corrupt the 3D flight). The dragon keeps its AiState for the boss system.
  if (mob.isBoss && mob.mobType === 'ender_dragon') return;
  ai.timer = Math.max(0, ai.timer - dt);
  const dist = pp ? hDist(tf, pp) : Infinity;

  // Throttle AI for mobs beyond AI_SLEEP_DISTANCE: only update every 10th tick
  // Only throttle when player position is known; skip throttle if no player exists
  if (pp !== null && dist > AI_SLEEP_DISTANCE && entity % 10 !== tickCount % 10) return;

  // Villager-specific schedule and child growth
  const vt = villagerTags.get(entity);
  if (vt) {
    updateChildGrowth(entity, dt);
    if (runNeeds) updateVillagerSchedule(ai, vt);
  }

  // Evaluate needs every 0.5s
  if (runNeeds && !vt) {
    evaluateNeeds(ai, mob, dist, classifyMob(mob), entity);
  }

  // Update look target each frame
  updateLookTarget(ai, dt);

  if (!mob.isFlying) checkStuck(entity, ai, vel, dt, mob);

  // Fatigue speed effect
  const fatigueSpeedMult = mob.fatigue > 60 ? 0.8 : 1.0;

  execBehavior(ai, mob, tf, vel, pp, dist, entity, dt);

  // Apply fatigue speed multiplier
  if (fatigueSpeedMult < 1.0) {
    vel.dx *= fatigueSpeedMult;
    vel.dz *= fatigueSpeedMult;
  }

  // Smooth body rotation
  const delta = ((ai.targetRy - tf.ry + Math.PI) % (Math.PI * 2)) - Math.PI;
  tf.ry += delta * Math.min(6 * dt, 1);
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
  ai: AiState,
  mob: MobTag,
  tf: Pos & { ry: number },
  vel: { dx: number; dy: number; dz: number },
  pp: Pos | null,
  dist: number,
  entity: number,
  dt: number,
): void {
  dispatchBehavior({ ai, mob, tf, vel, pp, dist, entity, dt });
}
