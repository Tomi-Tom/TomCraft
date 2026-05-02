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

  update(dt: number): void {
    this.scheduler.update(dt);
  }

  /**
   * Run cleanup() on every registered system and remove them. Does NOT despawn
   * entities — call despawn() per entity if needed.
   */
  clear(): void {
    this.scheduler.clear();
  }
}
