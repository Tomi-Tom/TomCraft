/**
 * @file ecs.test.ts
 * @description Tests EntityManager id recycling, ComponentStore, queryEntities and EcsWorld system lifecycle
 * @author Tomi-Tom
 */

import { describe, it, expect, vi } from 'vitest';
import { createEntityManager } from '../../core/ecs/entity';
import { ComponentStore } from '../../core/ecs/component';
import { queryEntities } from '../../core/ecs/query';
import { EcsWorld } from '../../core/ecs/world';

describe('EntityManager', () => {
  it('creates unique entities', () => {
    const em = createEntityManager();
    const a = em.create();
    const b = em.create();
    expect(a).not.toBe(b);
  });

  it('tracks alive entities', () => {
    const em = createEntityManager();
    const e = em.create();
    expect(em.isAlive(e)).toBe(true);
    em.destroy(e);
    expect(em.isAlive(e)).toBe(false);
  });

  it('recycles destroyed IDs', () => {
    const em = createEntityManager();
    const a = em.create();
    em.destroy(a);
    const b = em.create();
    expect(b).toBe(a);
  });

  it('returns all alive entities', () => {
    const em = createEntityManager();
    const a = em.create();
    const b = em.create();
    em.destroy(a);
    const alive = em.all();
    expect(alive.has(b)).toBe(true);
    expect(alive.has(a)).toBe(false);
    expect(alive.size).toBe(1);
  });
});

describe('ComponentStore', () => {
  it('stores and retrieves components', () => {
    const store = new ComponentStore<{ hp: number }>();
    store.set(1, { hp: 100 });
    expect(store.get(1)).toEqual({ hp: 100 });
    expect(store.has(1)).toBe(true);
    expect(store.size).toBe(1);
  });

  it('removes components', () => {
    const store = new ComponentStore<number>();
    store.set(5, 42);
    expect(store.remove(5)).toBe(true);
    expect(store.has(5)).toBe(false);
    expect(store.remove(5)).toBe(false);
  });

  it('clears all components', () => {
    const store = new ComponentStore<string>();
    store.set(1, 'a');
    store.set(2, 'b');
    store.clear();
    expect(store.size).toBe(0);
  });
});

describe('queryEntities', () => {
  it('returns empty for no stores', () => {
    expect(queryEntities([])).toEqual([]);
  });

  it('returns entities present in all stores', () => {
    const pos = new ComponentStore<{ x: number }>();
    const vel = new ComponentStore<{ v: number }>();
    pos.set(1, { x: 0 });
    pos.set(2, { x: 1 });
    vel.set(2, { v: 5 });
    vel.set(3, { v: 3 });

    const result = queryEntities([pos, vel]);
    expect(result).toEqual([2]);
  });

  it('uses smallest store for iteration', () => {
    const big = new ComponentStore<number>();
    const small = new ComponentStore<number>();
    for (let i = 0; i < 100; i++) big.set(i, i);
    small.set(50, 50);

    const result = queryEntities([big, small]);
    expect(result).toEqual([50]);
  });
});

describe('EcsWorld', () => {
  it('spawns and despawns entities', () => {
    const world = new EcsWorld();
    const e = world.spawn();
    expect(world.isAlive(e)).toBe(true);
    world.despawn(e);
    expect(world.isAlive(e)).toBe(false);
  });

  it('runs registered systems', () => {
    const world = new EcsWorld();
    let called = false;
    world.registerSystem({
      name: 'test',
      update() {
        called = true;
      },
    });
    world.update(1 / 60);
    expect(called).toBe(true);
  });

  it('passes dt to systems', () => {
    const world = new EcsWorld();
    let receivedDt = 0;
    world.registerSystem({
      name: 'dtCheck',
      update(dt: number) {
        receivedDt = dt;
      },
    });
    world.update(0.016);
    expect(receivedDt).toBeCloseTo(0.016);
  });

  it('calls system.init() at registerSystem and cleanup() on world.clear()', () => {
    const world = new EcsWorld();
    const initSpy = vi.fn();
    const cleanupSpy = vi.fn();
    world.registerSystem({
      name: 'lifecycle-sys',
      update: () => {},
      init: initSpy,
      cleanup: cleanupSpy,
    });
    expect(initSpy).toHaveBeenCalledTimes(1);
    expect(cleanupSpy).not.toHaveBeenCalled();
    world.clear();
    expect(cleanupSpy).toHaveBeenCalledTimes(1);
  });

  it('clear() empties the system list (next update is no-op)', () => {
    const world = new EcsWorld();
    const updateSpy = vi.fn();
    world.registerSystem({ name: 's', update: updateSpy });
    world.update(0.016);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    world.clear();
    world.update(0.016);
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  it('clear() swallows errors from cleanup hooks (other systems still cleaned)', () => {
    const world = new EcsWorld();
    const goodCleanup = vi.fn();
    world.registerSystem({
      name: 'bad',
      update: () => {},
      cleanup: () => {
        throw new Error('boom');
      },
    });
    world.registerSystem({
      name: 'good',
      update: () => {},
      cleanup: goodCleanup,
    });
    expect(() => world.clear()).not.toThrow();
    expect(goodCleanup).toHaveBeenCalledTimes(1);
  });
});
