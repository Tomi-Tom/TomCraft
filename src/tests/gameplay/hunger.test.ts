/**
 * @file hunger.test.ts
 * @description Tests exhaustion accumulation, saturation/food depletion, regeneration, starvation and mining
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { hungers } from '../../gameplay/components/hunger';
import { healths } from '../../gameplay/components/health';
import { inputState } from '../../gameplay/components/inputState';
import { createHungerSystem, notifyBlockMined } from '../../gameplay/systems/hungerSystem';
import { EcsWorld } from '../../core/ecs/world';
import {
  EXHAUSTION_THRESHOLD,
  REGEN_FOOD_MIN,
  REGEN_INTERVAL,
  EXHAUSTION_MINE,
} from '../../gameplay/data/gameplayConstants';

describe('HungerSystem', () => {
  let world: EcsWorld;
  let system: ReturnType<typeof createHungerSystem>;

  beforeEach(() => {
    transforms.clear();
    playerTags.clear();
    hungers.clear();
    healths.clear();
    // Reset inputState to known defaults
    inputState.sprint = false;
    inputState.forward = false;
    inputState.jump = false;
    world = new EcsWorld();
    system = createHungerSystem();
  });

  it('does not crash with no entities', () => {
    expect(() => system.update(1 / 60)).not.toThrow();
  });

  it('skips creative mode players — food unchanged', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: true });
    hungers.set(player, { food: 20, saturation: 5, exhaustion: 0, tickTimer: 0 });
    healths.set(player, { current: 20, max: 20 });

    // Trigger sprint exhaustion — should be ignored for creative players
    inputState.sprint = true;
    inputState.forward = true;

    system.update(1 / 60);

    const hunger = hungers.get(player);
    expect(hunger?.food).toBe(20);
    expect(hunger?.exhaustion).toBe(0);
  });

  it('accumulates exhaustion without depleting food below threshold', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    // Set exhaustion just below threshold so one sprint tick won't cross it
    hungers.set(player, {
      food: 20,
      saturation: 0,
      exhaustion: EXHAUSTION_THRESHOLD - 0.5,
      tickTimer: 0,
    });
    healths.set(player, { current: 20, max: 20 });

    // Don't sprint or jump — no extra exhaustion added
    system.update(1 / 60);

    const hunger = hungers.get(player);
    // exhaustion should still be below threshold, food unchanged
    expect(hunger?.food).toBe(20);
    expect(hunger?.exhaustion).toBeLessThan(EXHAUSTION_THRESHOLD);
  });

  it('depletes food (via saturation) when exhaustion exceeds threshold', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    // Set exhaustion so that sprinting one tick pushes it over the threshold
    // EXHAUSTION_SPRINT = 0.04, set exhaustion to threshold - 0.02
    hungers.set(player, {
      food: 20,
      saturation: 5,
      exhaustion: EXHAUSTION_THRESHOLD - 0.02,
      tickTimer: 0,
    });
    healths.set(player, { current: 20, max: 20 });

    inputState.sprint = true;
    inputState.forward = true;

    system.update(1 / 60);

    const hunger = hungers.get(player);
    // Saturation should have been decremented (used before food)
    expect(hunger?.saturation).toBeLessThan(5);
  });

  it('depletes food directly when saturation is zero and exhaustion exceeds threshold', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    hungers.set(player, {
      food: 20,
      saturation: 0,
      exhaustion: EXHAUSTION_THRESHOLD - 0.02,
      tickTimer: 0,
    });
    healths.set(player, { current: 20, max: 20 });

    inputState.sprint = true;
    inputState.forward = true;

    system.update(1 / 60);

    const hunger = hungers.get(player);
    expect(hunger?.food).toBeLessThan(20);
  });

  it('regenerates health when food >= REGEN_FOOD_MIN after enough ticks', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    hungers.set(player, {
      food: REGEN_FOOD_MIN,
      saturation: 5,
      exhaustion: 0,
      tickTimer: 0,
    });
    healths.set(player, { current: 18, max: 20 });

    // Run REGEN_INTERVAL ticks to trigger regeneration
    for (let i = 0; i < REGEN_INTERVAL; i++) {
      system.update(1 / 60);
    }

    const health = healths.get(player);
    expect(health?.current).toBeGreaterThan(18);
  });

  it('does not regenerate health when food is below REGEN_FOOD_MIN', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    hungers.set(player, {
      food: REGEN_FOOD_MIN - 1,
      saturation: 0,
      exhaustion: 0,
      tickTimer: 0,
    });
    healths.set(player, { current: 18, max: 20 });

    for (let i = 0; i < REGEN_INTERVAL; i++) {
      system.update(1 / 60);
    }

    const health = healths.get(player);
    expect(health?.current).toBe(18);
  });

  it('starves player (reduces health) when food is zero after enough ticks', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    hungers.set(player, {
      food: 0,
      saturation: 0,
      exhaustion: 0,
      tickTimer: 0,
    });
    healths.set(player, { current: 20, max: 20 });

    for (let i = 0; i < REGEN_INTERVAL; i++) {
      system.update(1 / 60);
    }

    const health = healths.get(player);
    expect(health?.current).toBeLessThan(20);
  });

  it('notifyBlockMined() adds mining exhaustion on next update', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    hungers.set(player, {
      food: 20,
      saturation: 0,
      exhaustion: 0,
      tickTimer: 0,
    });
    healths.set(player, { current: 20, max: 20 });

    notifyBlockMined();
    system.update(1 / 60);

    const hunger = hungers.get(player);
    // EXHAUSTION_MINE = 0.005 added for one mine action
    expect(hunger?.exhaustion).toBeCloseTo(EXHAUSTION_MINE, 6);
  });

  it('notifyBlockMined() exhaustion is reset after each update tick', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });
    hungers.set(player, {
      food: 20,
      saturation: 0,
      exhaustion: 0,
      tickTimer: 0,
    });
    healths.set(player, { current: 20, max: 20 });

    notifyBlockMined();
    system.update(1 / 60);

    // Second tick without notifyBlockMined — exhaustion should not grow further by EXHAUSTION_MINE
    const exhaustionAfterFirstTick = hungers.get(player)?.exhaustion ?? 0;
    system.update(1 / 60);
    const exhaustionAfterSecondTick = hungers.get(player)?.exhaustion ?? 0;

    expect(exhaustionAfterSecondTick).toBeCloseTo(exhaustionAfterFirstTick, 6);
  });
});
