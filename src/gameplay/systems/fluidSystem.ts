/**
 * @file fluidSystem.ts
 * @description Thin ECS wrapper ticking the world fluid simulation each frame
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { tickFluidSimulation } from '../../world/fluid/fluidSimulation';

export function createFluidSystem(cm: ChunkManager, bus: EventBus): System {
  return {
    name: 'fluid',
    update(_dt: number): void {
      tickFluidSimulation(cm, bus);
    },
  };
}
