/**
 * @file componentRegistry.test.ts
 * @description Tests archetype spawn/despawn/validate and unknown-archetype handling in ComponentRegistry
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { ComponentStore } from '../../core/ecs/component';
import {
  ComponentRegistry,
  defineArchetype,
  type ComponentSpec,
} from '../../core/ecs/componentRegistry';

interface Pos {
  x: number;
  y: number;
}
interface Hp {
  current: number;
  max: number;
}

function fresh(): {
  reg: ComponentRegistry;
  pos: ComponentStore<Pos>;
  hp: ComponentStore<Hp>;
} {
  const pos = new ComponentStore<Pos>();
  const hp = new ComponentStore<Hp>();
  const reg = new ComponentRegistry();
  reg.register(
    defineArchetype('Player', {
      pos: { store: pos, init: () => ({ x: 0, y: 64 }) } as ComponentSpec<unknown>,
      hp: { store: hp, init: () => ({ current: 20, max: 20 }) } as ComponentSpec<unknown>,
    }),
  );
  return { reg, pos, hp };
}

describe('ComponentRegistry', () => {
  it('spawn() initialises every required component', () => {
    const { reg, pos, hp } = fresh();
    reg.spawn(7, 'Player');
    expect(pos.get(7)).toEqual({ x: 0, y: 64 });
    expect(hp.get(7)).toEqual({ current: 20, max: 20 });
  });

  it('despawn() removes every required component', () => {
    const { reg, pos, hp } = fresh();
    reg.spawn(7, 'Player');
    reg.despawn(7, 'Player');
    expect(pos.has(7)).toBe(false);
    expect(hp.has(7)).toBe(false);
  });

  it('validate() catches missing components after a partial setup', () => {
    const { reg, pos } = fresh();
    pos.set(7, { x: 0, y: 0 });
    // hp not set
    expect(reg.validate(7, 'Player')).toBe(false);
    reg.spawn(7, 'Player');
    expect(reg.validate(7, 'Player')).toBe(true);
  });

  it('spawn() throws for an unknown archetype', () => {
    const { reg } = fresh();
    expect(() => reg.spawn(1, 'Mob')).toThrow(/unknown archetype/);
  });

  it('despawn() is a silent no-op for an unknown archetype', () => {
    const { reg } = fresh();
    expect(() => reg.despawn(1, 'Mob')).not.toThrow();
  });

  it('validate() returns false for an unknown archetype', () => {
    const { reg } = fresh();
    expect(reg.validate(1, 'Mob')).toBe(false);
  });

  it('knownArchetypes() lists registered names', () => {
    const { reg } = fresh();
    expect(reg.knownArchetypes()).toContain('Player');
  });
});
