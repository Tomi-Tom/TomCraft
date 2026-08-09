/**
 * @file entity.ts
 * @description Entity id manager: allocation, recycling of destroyed ids and liveness tracking
 * @author Tomi-Tom
 */

export type Entity = number;

export interface EntityManager {
  create(): Entity;
  destroy(entity: Entity): void;
  isAlive(entity: Entity): boolean;
  all(): ReadonlySet<Entity>;
  /** Kill every entity and restart id allocation from zero. */
  clear(): void;
}

export function createEntityManager(): EntityManager {
  let nextId = 0;
  const alive = new Set<Entity>();
  const recycled: Entity[] = [];

  return {
    create(): Entity {
      const id = recycled.length > 0 ? (recycled.pop() as Entity) : nextId++;
      alive.add(id);
      return id;
    },
    destroy(entity: Entity): void {
      if (alive.delete(entity)) {
        recycled.push(entity);
      }
    },
    isAlive(entity: Entity): boolean {
      return alive.has(entity);
    },
    all(): ReadonlySet<Entity> {
      return alive;
    },
    clear(): void {
      alive.clear();
      recycled.length = 0;
      nextId = 0;
    },
  };
}
