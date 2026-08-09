/**
 * @file world.ts
 * @description ECS world binding entity manager and system scheduler, with reset and dispose paths
 * @author Tomi-Tom
 */

import { clearAllComponentStores } from './component';
import { createEntityManager, type Entity, type EntityManager } from './entity';
import { SystemScheduler, type System } from './system';

export class EcsWorld {
  private entities: EntityManager;
  private scheduler: SystemScheduler;

  constructor() {
    this.entities = createEntityManager();
    this.scheduler = new SystemScheduler();
  }

  spawn(): Entity {
    return this.entities.create();
  }

  despawn(entity: Entity): void {
    this.entities.destroy(entity);
  }

  isAlive(entity: Entity): boolean {
    return this.entities.isAlive(entity);
  }

  allEntities(): ReadonlySet<Entity> {
    return this.entities.all();
  }

  registerSystem(system: System): void {
    this.scheduler.register(system);
  }

  /** How many systems are scheduled. Surfaced on the F3 overlay. */
  systemCount(): number {
    return this.scheduler.getAll().length;
  }

  update(dt: number): void {
    this.scheduler.update(dt);
  }

  /**
   * Drop the per-session world: every entity and every component.
   *
   * Systems are deliberately kept. They are registered once at construction
   * along with the event-bus wiring, so dropping them would leave the next
   * session with an empty scheduler — no input, no physics, no AI.
   */
  reset(): void {
    this.entities.clear();
    clearAllComponentStores();
  }

  /**
   * Run cleanup() on every registered system and remove them. Does NOT despawn
   * entities — call reset() for that.
   *
   * Only for disposing a world permanently; a Game that will start again must
   * use reset() instead.
   */
  clear(): void {
    this.scheduler.clear();
  }
}
