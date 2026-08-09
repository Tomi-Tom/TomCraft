/**
 * @file fluidEffectsSystem.ts
 * @description Fluid immersion effects: drag, damage over time, splash events, air supply and drowning
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { playerTags } from '../components/playerTag';
import { healths } from '../components/health';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../../world/block/blockType';
import { getFluidForBlock, type FluidDef } from '../../world/fluid/fluidType';

function getBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

const dmgTimers = new Map<number, number>();
export const inFluidMap = new Map<number, string | null>();
const wasInWater = new Map<number, boolean>();

const MAX_AIR = 10;
const airTimers = new Map<number, number>();
const drownTimers = new Map<number, number>();

export function getAirSupply(entity: number): number {
  return airTimers.get(entity) ?? MAX_AIR;
}

function updateDrowning(entity: number, dt: number, inWater: boolean): void {
  if (!inWater) {
    airTimers.set(entity, MAX_AIR);
    drownTimers.delete(entity);
    return;
  }
  let air = airTimers.get(entity) ?? MAX_AIR;
  air = Math.max(0, air - dt);
  airTimers.set(entity, air);
  if (air > 0) {
    drownTimers.delete(entity);
    return;
  }
  let t = drownTimers.get(entity) ?? 0;
  t += dt;
  if (t >= 1) {
    t -= 1;
    const hp = healths.get(entity);
    if (hp) hp.current = Math.max(0, hp.current - 1);
  }
  drownTimers.set(entity, t);
}

function applyFluidDamage(entity: number, dt: number, fluid: FluidDef): void {
  if (fluid.damagePerSecond <= 0) return;
  let t = dmgTimers.get(entity) ?? 0;
  t += dt;
  if (t >= 0.5) {
    t -= 0.5;
    const hp = healths.get(entity);
    if (hp) {
      hp.current -= fluid.damagePerSecond * 0.5;
      if (hp.current < 0) hp.current = 0;
    }
  }
  dmgTimers.set(entity, t);
}

function applyFluidMovement(vel: { dx: number; dy: number; dz: number }, fluid: FluidDef): void {
  vel.dx *= fluid.movementModifier;
  vel.dz *= fluid.movementModifier;
  if (vel.dy < -3) vel.dy = -3;
}

function update(entity: number, dt: number, cm: ChunkManager, bus: EventBus): void {
  const tf = transforms.get(entity),
    vel = velocities.get(entity);
  if (!tf || !vel) return;
  if (playerTags.get(entity)?.creative) {
    inFluidMap.set(entity, null);
    return;
  }
  const feet = getBlock(cm, Math.floor(tf.x), Math.floor(tf.y), Math.floor(tf.z));
  const body = getBlock(cm, Math.floor(tf.x), Math.floor(tf.y + 0.9), Math.floor(tf.z));
  const fluid = getFluidForBlock(feet) || getFluidForBlock(body);
  const inWater = fluid?.id === 'water';
  if (!wasInWater.get(entity) && inWater) {
    bus.emit('WaterSplash', { x: tf.x, y: tf.y, z: tf.z });
  }
  wasInWater.set(entity, inWater);
  if (fluid) {
    inFluidMap.set(entity, fluid.id);
    applyFluidMovement(vel, fluid);
    applyFluidDamage(entity, dt, fluid);
  } else {
    inFluidMap.set(entity, null);
    dmgTimers.delete(entity);
  }
  updateDrowning(entity, dt, inWater);
}

export function createFluidEffectsSystem(cm: ChunkManager, bus: EventBus): System {
  return {
    name: 'fluidEffects',
    update(dt: number): void {
      for (const e of queryEntities([transforms, velocities, playerTags])) update(e, dt, cm, bus);
    },
  };
}
