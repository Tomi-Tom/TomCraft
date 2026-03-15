import type { System } from '../../core/ecs/system';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { mobTags } from '../components/mobTag';
import { aiStates } from '../components/aiState';
import { getIsNight } from './spawnSystem';
import {
  PREY_MAP,
  PREDATOR_MAP,
  isPredator,
  getHungerRate,
  isNocturnal,
  SYMBIOSES,
  PREY_DETECTION_MULTIPLIER,
} from '../data/foodChain';

const TICK_INTERVAL = 1.0;
const SYMBIOSIS_RANGE = 12;

function hDistSq(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function tickHungerFatigue(entities: number[], night: boolean): void {
  for (const e of entities) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    if (!mob || !ai) continue;
    mob.hunger = clamp(mob.hunger + getHungerRate(mob.mobType) / 60, 0, 100);
    const nocturnal = isNocturnal(mob.mobType);
    if (ai.state === 'sleep') mob.fatigue -= 5 / 60;
    else if ((nocturnal && night) || (!nocturnal && !night)) mob.fatigue -= 2 / 60;
    else mob.fatigue += 1.5 / 60;
    mob.fatigue = clamp(mob.fatigue, 0, 100);
  }
}

function scanPredators(entities: number[]): void {
  for (const e of entities) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    if (!mob || !ai) continue;
    ai.nearestPrey = null;
    if (!isPredator(mob.mobType) || mob.hunger <= 40) continue;
    const tf = transforms.get(e);
    const preyTypes = PREY_MAP[mob.mobType];
    if (!tf || !preyTypes) continue;
    const rangeSq = mob.detectionRange * mob.detectionRange;
    let bestDist = Infinity;
    for (const other of entities) {
      if (other === e) continue;
      const om = mobTags.get(other);
      const ot = transforms.get(other);
      if (!om || !ot || !preyTypes.includes(om.mobType)) continue;
      const dSq = hDistSq(tf, ot);
      if (dSq < rangeSq && dSq < bestDist) {
        bestDist = dSq;
        ai.nearestPrey = other;
      }
    }
  }
}

function scanPrey(entities: number[]): void {
  for (const e of entities) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    if (!mob || !ai) continue;
    ai.nearestPredator = null;
    const predTypes = PREDATOR_MAP[mob.mobType];
    if (!predTypes) continue;
    const tf = transforms.get(e);
    if (!tf) continue;
    const rangeSq = (mob.detectionRange * PREY_DETECTION_MULTIPLIER) ** 2;
    let bestDist = Infinity;
    for (const other of entities) {
      if (other === e) continue;
      const om = mobTags.get(other);
      const ot = transforms.get(other);
      if (!om || !ot || !predTypes.includes(om.mobType)) continue;
      const dSq = hDistSq(tf, ot);
      if (dSq < rangeSq && dSq < bestDist) {
        bestDist = dSq;
        ai.nearestPredator = other;
      }
    }
  }
}

function scanTerritories(entities: number[]): void {
  for (const e of entities) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    if (!mob || !ai) continue;
    ai.territoryIntruder = null;
    if (mob.mobType !== 'wolf' && mob.mobType !== 'bear') continue;
    const rSq = mob.territoryRadius * mob.territoryRadius;
    for (const other of entities) {
      if (other === e) continue;
      const om = mobTags.get(other);
      const ot = transforms.get(other);
      if (!om || !ot || om.mobType !== mob.mobType || om.packId === mob.packId) continue;
      if (hDistSq({ x: mob.homeX, z: mob.homeZ }, ot) < rSq) {
        ai.territoryIntruder = other;
        break;
      }
    }
  }
}

function scanSymbiosis(entities: number[]): void {
  for (const e of entities) {
    const mob = mobTags.get(e);
    const ai = aiStates.get(e);
    if (!mob || !ai) continue;
    ai.symbiosisTarget = null;
    if (ai.state !== 'idle' && ai.state !== 'wander') continue;
    const matching = SYMBIOSES.filter((s) => s.mobA === mob.mobType);
    if (matching.length === 0) continue;
    const tf = transforms.get(e);
    if (!tf) continue;
    for (const sym of matching) {
      if (sym.targetType === 'mob' && sym.targetMob) {
        const rSq = SYMBIOSIS_RANGE * SYMBIOSIS_RANGE;
        for (const other of entities) {
          if (other === e) continue;
          const om = mobTags.get(other);
          const ot = transforms.get(other);
          if (!om || !ot || om.mobType !== sym.targetMob) continue;
          if (hDistSq(tf, ot) < rSq) {
            ai.symbiosisTarget = { type: sym.behavior, entity: other, block: null };
            break;
          }
        }
      } else if (sym.targetType === 'block') {
        ai.symbiosisTarget = {
          type: sym.behavior,
          entity: null,
          block: {
            x: tf.x + (Math.random() - 0.5) * SYMBIOSIS_RANGE,
            y: tf.y,
            z: tf.z + (Math.random() - 0.5) * SYMBIOSIS_RANGE,
          },
        };
      }
      if (ai.symbiosisTarget) break;
    }
  }
}

export function createEcosystemSystem(): System {
  let accumulator = 0;
  return {
    name: 'ecosystem',
    update(dt: number): void {
      accumulator += dt;
      if (accumulator < TICK_INTERVAL) return;
      accumulator -= TICK_INTERVAL;
      const entities = queryEntities([transforms, mobTags, aiStates]);
      tickHungerFatigue(entities, getIsNight());
      scanPredators(entities);
      scanPrey(entities);
      scanTerritories(entities);
      scanSymbiosis(entities);
    },
  };
}
