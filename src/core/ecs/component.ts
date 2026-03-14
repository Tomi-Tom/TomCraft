import type { Entity } from './entity';

export class ComponentStore<T> {
  private data = new Map<Entity, T>();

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
