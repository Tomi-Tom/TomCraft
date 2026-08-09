/**
 * @file registerSystems.ts
 * @description Registers every gameplay system on the ECS world, in core then extended order
 * @author Tomi-Tom
 */

import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { EventBus } from '../core/events/eventBus';
import type { System } from '../core/ecs/system';
import type { BlockUpdateScheduler } from '../world/blockUpdateScheduler';
import { createInputSystem } from './systems/inputSystem';
import { createBlockInteractionSystem } from './systems/blockInteraction';
import { createAiSystem, clearCreeperHissed } from './systems/aiSystem';
import { createDragonBossSystem } from './systems/dragonBossSystem';
import { createPlayerMovementSystem } from './systems/playerMovement';
import { createPhysicsSystem, clearLadderState } from './systems/physicsSystem';
import { createCollisionSystem } from './systems/collisionSystem';
import { createCombatSystem } from './systems/combatSystem';
import { createItemPickupSystem } from './systems/itemPickupSystem';
import { createSpawnSystem } from './systems/spawnSystem';
import { createDayNightSystem } from './systems/dayNightSystem';
import { createHungerSystem } from './systems/hungerSystem';
import { createDurabilitySystem } from './systems/durabilitySystem';
import { createFallDamageSystem } from './systems/fallDamageSystem';
import { createFluidSystem } from './systems/fluidSystem';
import { createFallingBlockSystem } from './systems/fallingBlockSystem';
import { createFluidEffectsSystem } from './systems/fluidEffectsSystem';
import { createEcosystemSystem } from './systems/ecosystemSystem';
import { createFurnaceSystem } from './systems/furnaceSystem';
import { createEatingSystem } from './systems/eatingSystem';
import { createProjectileSystem } from './systems/projectileSystem';
import { createBowSystem } from './systems/bowSystem';
import { createCropSystem } from './systems/cropSystem';
import { createSpawnerSystem } from './systems/spawnerSystem';
import { createTNTSystem } from './systems/tntSystem';
import { createBoatSystem } from './systems/boatSystem';
import { createMinecartSystem } from './systems/minecartSystem';
import { setEcsRef } from './systems/inputSystem';
import { createRedstoneSystem } from './systems/redstoneSystem';
import { setRedstoneScheduler } from './systems/blockInteractionHandlers';
import { createVillagerSystem } from './systems/villagerSystem';
import { createIronGolemSystem } from './systems/ironGolemSystem';
import { createEntitySpatialIndexSystem } from './systems/entitySpatialIndex';

function registerCoreSystems(w: EcsWorld, cm: ChunkManager, bus: EventBus): void {
  const r = (s: System): void => {
    w.registerSystem(s);
  };
  r(createInputSystem());
  r(createBlockInteractionSystem(cm, bus));
  r(createEntitySpatialIndexSystem());
  r(createAiSystem(cm));
  // Dragon boss flight AI (P3-5/P3-6) — runs in the core phase right after
  // the generic AI so velocities are ready for the physics/collision pass.
  // Needs the world to spawn fireball entities from the ranged attack.
  r(createDragonBossSystem(w, cm));
  bus.on<{ entity: number }>('EntityDied', (ev) => {
    clearCreeperHissed(ev.entity);
    clearLadderState(ev.entity);
  });
  r(createEcosystemSystem());
  r(createPlayerMovementSystem(bus));
  r(createPhysicsSystem(cm));
  r(createCollisionSystem(cm));
  r(createFallingBlockSystem(w, cm, bus));
  r(createFluidSystem(cm, bus));
  r(createFluidEffectsSystem(cm, bus));
  r(createFallDamageSystem(bus));
  r(createCombatSystem(w, bus));
  r(createItemPickupSystem(w, bus));
  r(createSpawnSystem(w, cm, bus));
  r(createDayNightSystem(bus));
}

function registerExtendedSystems(
  w: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  scheduler: BlockUpdateScheduler,
): void {
  const r = (s: System): void => {
    w.registerSystem(s);
  };
  r(createHungerSystem());
  r(createEatingSystem(bus));
  r(createDurabilitySystem());
  r(createFurnaceSystem());
  r(createProjectileSystem(w, cm, bus));
  r(createBowSystem(w));
  r(createCropSystem(cm, bus));
  r(createSpawnerSystem(w, cm));
  r(createTNTSystem(w, cm, bus));
  r(createBoatSystem(cm));
  r(createMinecartSystem(cm));
  r(createRedstoneSystem(cm, scheduler, bus));
  setRedstoneScheduler(scheduler);
  r(createVillagerSystem(w));
  r(createIronGolemSystem(w));
}

export function registerAllSystems(
  w: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  scheduler: BlockUpdateScheduler,
): void {
  setEcsRef(w);
  registerCoreSystems(w, cm, bus);
  registerExtendedSystems(w, cm, bus, scheduler);
}
