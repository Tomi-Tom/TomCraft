/**
 * @file component.ts
 * @description Sparse per-entity component storage.
 *
 * Stores are module-level singletons, so they outlive any single play session.
 * Every instance registers itself here, which lets {@link clearAllComponentStores}
 * wipe per-session state without anyone maintaining a list of stores by hand —
 * a list that silently rots each time a component type is added.
 *
 * @author Tomi-Tom
 */

import type { Entity } from './entity';

/** Minimal view of a store, enough to reset it. */
interface ClearableStore {
  clear(): void;
}

const allStores = new Set<ClearableStore>();

/**
 * Empty every component store ever created.
 *
 * Used when tearing a world down so a following session starts clean instead of
 * inheriting the previous world's mobs, drops and projectiles.
 */
export function clearAllComponentStores(): void {
  for (const store of allStores) store.clear();
}

/** Number of registered stores. Exposed for tests. */
export function componentStoreCount(): number {
  return allStores.size;
}

export class ComponentStore<T> {
  private data = new Map<Entity, T>();

  constructor() {
    allStores.add(this);
  }

  set(entity: Entity, value: T): void {
    this.data.set(entity, value);
  }

  get(entity: Entity): T | undefined {
    return this.data.get(entity);
  }

  has(entity: Entity): boolean {
    return this.data.has(entity);
  }

  remove(entity: Entity): boolean {
    return this.data.delete(entity);
  }

  entries(): IterableIterator<[Entity, T]> {
    return this.data.entries();
  }

  values(): IterableIterator<T> {
    return this.data.values();
  }

  get size(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }
}
