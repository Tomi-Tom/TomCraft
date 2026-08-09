/**
 * @file hungerSystem.ts
 * @description Hunger exhaustion accumulation, food/saturation drain, health regen and starvation
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { Entity } from '../../core/ecs/entity';
import type { Hunger } from '../components/hunger';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { playerTags } from '../components/playerTag';
import { hungers } from '../components/hunger';
import { healths } from '../components/health';
import { inputState } from '../components/inputState';
import {
  EXHAUSTION_SPRINT,
  EXHAUSTION_JUMP,
  EXHAUSTION_MINE,
  EXHAUSTION_THRESHOLD,
  REGEN_FOOD_MIN,
  REGEN_INTERVAL,
} from '../data/gameplayConstants';

let pendingMineActions = 0;

export function notifyBlockMined(): void {
  pendingMineActions += 1;
}

export function createHungerSystem(): System {
  return {
    name: 'hunger',
    update(dt: number): void {
      const entities = queryEntities([transforms, playerTags, hungers, healths]);
      for (const entity of entities) {
        if (playerTags.get(entity)?.creative) continue;
        const hunger = hungers.get(entity);
        if (!hunger) continue;
        accumulateExhaustion(hunger, dt);
        consumeExhaustion(hunger);
        hunger.tickTimer += 1;
        applyRegenOrStarve(entity, hunger);
      }
      pendingMineActions = 0;
    },
  };
}

function accumulateExhaustion(hunger: Hunger, _dt: number): void {
  if (inputState.sprint && inputState.forward) {
    hunger.exhaustion += EXHAUSTION_SPRINT;
  }
  if (inputState.jump) {
    hunger.exhaustion += EXHAUSTION_JUMP;
  }
  hunger.exhaustion += pendingMineActions * EXHAUSTION_MINE;
}

function consumeExhaustion(hunger: Hunger): void {
  while (hunger.exhaustion >= EXHAUSTION_THRESHOLD) {
    hunger.exhaustion -= EXHAUSTION_THRESHOLD;
    if (hunger.saturation > 0) {
      hunger.saturation = Math.max(0, hunger.saturation - 1);
    } else {
      hunger.food = Math.max(0, hunger.food - 1);
    }
  }
}

function applyRegenOrStarve(entity: Entity, hunger: Hunger): void {
  if (hunger.tickTimer < REGEN_INTERVAL) return;
  hunger.tickTimer = 0;

  const health = healths.get(entity);
  if (!health) return;

  if (hunger.food >= REGEN_FOOD_MIN && health.current < health.max) {
    health.current = Math.min(health.max, health.current + 1);
    drainSaturation(hunger, 0.5);
    return;
  }

  if (hunger.food <= 0) {
    health.current = Math.max(0, health.current - 1);
  }
}

function drainSaturation(hunger: Hunger, cost: number): void {
  if (hunger.saturation >= cost) {
    hunger.saturation -= cost;
  } else {
    hunger.food = Math.max(0, hunger.food - 1);
  }
}
