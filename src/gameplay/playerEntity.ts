import { PLAYER_WIDTH, PLAYER_HEIGHT } from '../core/utils/constants';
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

export function spawnPlayerEntity(ecs: EcsWorld, creative = false): number {
  const e = ecs.spawn();
  transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx: 0, dy: 0, dz: 0 });
  colliders.set(e, { width: PLAYER_WIDTH, height: PLAYER_HEIGHT, depth: PLAYER_WIDTH });
  healths.set(e, { current: 20, max: 20, iframeCooldown: 0 });
  inventories.set(e, { slots: new Array(36).fill(null) as null[], size: 36 });
  hungers.set(e, { food: 20, saturation: 5, exhaustion: 0, tickTimer: 0 });
  armorSlots.set(e, { helmet: null, chestplate: null, leggings: null, boots: null });
  experiences.set(e, { xp: 0, level: 0 });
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
