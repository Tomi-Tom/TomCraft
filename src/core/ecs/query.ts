/**
 * @file query.ts
 * @description Entity query joining component stores, iterating the smallest store first
 * @author Tomi-Tom
 */

import type { Entity } from './entity';
import type { ComponentStore } from './component';

export function queryEntities(stores: ComponentStore<unknown>[]): Entity[] {
  if (stores.length === 0) return [];

  let smallest = stores[0];
  for (let i = 1; i < stores.length; i++) {
    if (stores[i].size < smallest.size) {
      smallest = stores[i];
    }
  }

  const result: Entity[] = [];
  for (const [entity] of smallest.entries()) {
    let hasAll = true;
    for (const store of stores) {
      if (store === smallest) continue;
      if (!store.has(entity)) {
        hasAll = false;
        break;
      }
    }
    if (hasAll) result.push(entity);
  }

  return result;
}
