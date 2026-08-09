/**
 * Lightweight archetype registry — Phase 2.1 foundation.
 *
 * Codifies "an entity of type X always has components A, B, C". Today the
 * codebase spawns entities by manually setting each component on its store
 * across `playerEntity.ts`, `gameSave.applyComponents`, `gameHelpers`,
 * `combatSystem.spawnMob`, etc. — easy to forget one and produce a
 * silently-broken entity.
 *
 * This module intentionally stays small (no spawn/despawn helpers) so it
 * can be adopted incrementally. Each existing factory can opt in to:
 *   1. Define an Archetype with its required components and an init fn.
 *   2. Call `registry.spawn(entityId, archetypeName)` instead of touching
 *      stores directly.
 *   3. Call `registry.validate(entityId, archetypeName)` in tests / debug
 *      to catch missing components.
 *
 * @author Tomi-Tom
 */

import type { ComponentStore } from './component';

export interface ComponentSpec<T> {
  store: ComponentStore<T>;
  init: () => T;
}

export interface Archetype {
  name: string;
  specs: Record<string, ComponentSpec<unknown>>;
}

/** Define an archetype. The result can be passed to ComponentRegistry.register. */
export function defineArchetype(
  name: string,
  specs: Record<string, ComponentSpec<unknown>>,
): Archetype {
  return { name, specs };
}

export class ComponentRegistry {
  private archetypes = new Map<string, Archetype>();

  /** Register an archetype. Replaces any existing one with the same name. */
  register(a: Archetype): void {
    this.archetypes.set(a.name, a);
  }

  /** Initialise every component this archetype requires on `entity`. Throws
   *  if the archetype is unknown. Returns the entity for chaining. */
  spawn(entity: number, name: string): number {
    const a = this.archetypes.get(name);
    if (!a) throw new Error(`unknown archetype "${name}"`);
    for (const spec of Object.values(a.specs)) spec.store.set(entity, spec.init());
    return entity;
  }

  /** Remove every component this archetype declares from `entity`. Silent
   *  no-op if the archetype is unknown (caller may have already been torn
   *  down). */
  despawn(entity: number, name: string): void {
    const a = this.archetypes.get(name);
    if (!a) return;
    for (const spec of Object.values(a.specs)) spec.store.remove(entity);
  }

  /** True iff the entity has every component the archetype requires. Useful
   *  in tests / debug to detect "I forgot to set component X on my new
   *  factory" bugs. */
  validate(entity: number, name: string): boolean {
    const a = this.archetypes.get(name);
    if (!a) return false;
    return Object.values(a.specs).every((s) => s.store.has(entity));
  }

  /** List the names of registered archetypes. */
  knownArchetypes(): string[] {
    return [...this.archetypes.keys()];
  }
}
