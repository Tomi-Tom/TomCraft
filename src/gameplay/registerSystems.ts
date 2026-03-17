import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { EventBus } from '../core/events/eventBus';
import type { System } from '../core/ecs/system';
import type { BlockUpdateScheduler } from '../world/blockUpdateScheduler';
import { createInputSystem } from './systems/inputSystem';
import { createBlockInteractionSystem } from './systems/blockInteraction';
import { createAiSystem } from './systems/aiSystem';
import { createPlayerMovementSystem } from './systems/playerMovement';
import { createPhysicsSystem } from './systems/physicsSystem';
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
import { setEcsRef } from './systems/inputSystem';
import { createRedstoneSystem } from './systems/redstoneSystem';
import { setRedstoneScheduler } from './systems/blockInteractionHandlers';

export function registerAllSystems(
  w: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  scheduler: BlockUpdateScheduler,
): void {
  const r = (s: System): void => {
    w.registerSystem(s);
  };
  setEcsRef(w);
  r(createInputSystem());
  r(createBlockInteractionSystem(cm, bus));
  r(createAiSystem(cm));
  r(createEcosystemSystem());
  r(createPlayerMovementSystem(bus));
  r(createPhysicsSystem(cm));
  r(createCollisionSystem(cm));
  r(createFallingBlockSystem(w, cm, bus));
  r(createFluidSystem(cm, bus));
  r(createFluidEffectsSystem(cm));
  r(createFallDamageSystem(bus));
  r(createCombatSystem(w, bus));
  r(createItemPickupSystem(w, bus));
  r(createSpawnSystem(w, cm));
  r(createDayNightSystem(bus));

  r(createHungerSystem());
  r(createEatingSystem());
  r(createDurabilitySystem());
  r(createFurnaceSystem());
  r(createProjectileSystem(w, cm, bus));
  r(createBowSystem(w));
  r(createCropSystem(cm, bus));
  r(createSpawnerSystem(w, cm));
  r(createTNTSystem(w, cm, bus));
  r(createBoatSystem(cm));
  r(createRedstoneSystem(cm, scheduler, bus));
  setRedstoneScheduler(scheduler);
}
