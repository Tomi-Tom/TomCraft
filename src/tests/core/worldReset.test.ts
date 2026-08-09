/**
 * @file worldReset.test.ts
 * @description Regression cover for the "second world is frozen" bug.
 *
 * Game.stop() used to call ecsWorld.clear() (and eventBus.clear()), dropping
 * every system and every subscription. Both are wired once, at construction
 * and boot, while one Game instance serves every session — so quitting to the
 * menu and playing again left an ECS with no input, physics or AI: the player
 * could not move at all. stop() must reset the world, not unwire the game.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EcsWorld } from '../../core/ecs/world';
import { ComponentStore, clearAllComponentStores } from '../../core/ecs/component';
import type { System } from '../../core/ecs/system';

function countingSystem(name: string, counter: { ticks: number }): System {
  return {
    name,
    update() {
      counter.ticks++;
    },
  };
}

describe('EcsWorld.reset', () => {
  let world: EcsWorld;

  beforeEach(() => {
    world = new EcsWorld();
    clearAllComponentStores();
  });

  it('keeps registered systems running across a reset', () => {
    const counter = { ticks: 0 };
    world.registerSystem(countingSystem('input', counter));

    world.update(0.016);
    expect(counter.ticks).toBe(1);

    world.reset();

    world.update(0.016);
    expect(counter.ticks).toBe(2);
  });

  it('despawns every entity', () => {
    world.spawn();
    world.spawn();
    expect(world.allEntities().size).toBe(2);

    world.reset();

    expect(world.allEntities().size).toBe(0);
  });

  it('drops entities left behind by the previous session', () => {
    const store = new ComponentStore<{ hp: number }>();
    const mob = world.spawn();
    store.set(mob, { hp: 20 });
    expect(store.size).toBe(1);

    world.reset();

    expect(store.size).toBe(0);
    expect(store.get(mob)).toBeUndefined();
  });

  it('reuses ids from zero so a fresh session starts clean', () => {
    world.spawn();
    world.spawn();
    world.reset();
    expect(world.spawn()).toBe(0);
  });

  it('is safe to call twice', () => {
    world.spawn();
    world.reset();
    expect(() => world.reset()).not.toThrow();
    expect(world.allEntities().size).toBe(0);
  });

  it('does not resurrect entities: isAlive is false after reset', () => {
    const e = world.spawn();
    expect(world.isAlive(e)).toBe(true);
    world.reset();
    expect(world.isAlive(e)).toBe(false);
  });
});

describe('clearAllComponentStores', () => {
  it('clears every store created, with no manual registration', () => {
    const a = new ComponentStore<number>();
    const b = new ComponentStore<string>();
    a.set(1, 42);
    b.set(1, 'x');

    clearAllComponentStores();

    expect(a.size).toBe(0);
    expect(b.size).toBe(0);
  });
});
