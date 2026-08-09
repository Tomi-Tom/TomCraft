/**
 * @file playerEntity.ts
 * @description Spawns the player entity from its archetype and strips all its components on cleanup
 * @author Tomi-Tom
 */

import type { EcsWorld } from '../core/ecs/world';
import { transforms } from './components/transform';
import { velocities } from './components/velocity';
import { colliders } from './components/collider';
import { healths } from './components/health';
import { inventories } from './components/inventory';
import { hungers } from './components/hunger';
import { playerTags } from './components/playerTag';
import { armorSlots } from './components/armor';
import { experiences } from './components/experience';
import { archetypes } from './archetypes';

export function spawnPlayerEntity(ecs: EcsWorld, creative = false): number {
  const e = ecs.spawn();
  // Initialize every Player component to its declared default. The
  // archetype guarantees nothing is forgotten — adding a future component
  // means updating one place, not touching every spawn factory.
  archetypes.spawn(e, 'Player');
  // Override the parts that depend on call-site arguments.
  playerTags.set(e, { creative });
  return e;
}

export function cleanupPlayerEntity(ecs: EcsWorld, entity: number): void {
  if (entity < 0) return;
  transforms.remove(entity);
  velocities.remove(entity);
  colliders.remove(entity);
  healths.remove(entity);
  inventories.remove(entity);
  playerTags.remove(entity);
  hungers.remove(entity);
  armorSlots.remove(entity);
  experiences.remove(entity);
  ecs.despawn(entity);
}
