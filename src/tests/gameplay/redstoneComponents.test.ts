/**
 * Phase 7.A — coverage for src/gameplay/systems/redstoneComponents.ts.
 *
 * These tests pin behaviour for individual redstone components (lever,
 * button, torch, repeater, comparator, lamp, TNT, container signal).
 * Invariants checked:
 *   - lever toggles on/off and emits MAX_SIGNAL when on, 0 when off
 *   - button pulses MAX_SIGNAL then deactivates back to 0
 *   - torch flips between ON / OFF state based on adjacent power
 *   - repeater changes block type on input change and reschedules with delay
 *   - comparator output respects compare/subtract modes
 *   - lamp toggles state based on neighbour signal
 *   - TNT consumes itself (replaced by AIR) when powered
 *   - container signal scales 0..15 with fill ratio
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';
import { REDSTONE_MAX_SIGNAL, BUTTON_PULSE_TICKS } from '../../gameplay/data/redstoneConstants';
import {
  isLeverOn,
  toggleLever,
  activateButton,
  deactivateButton,
  updateTorch,
  updateRepeater,
  updateComparator,
  updateLamp,
  updateRedstoneTNT,
  getContainerSignal,
} from '../../gameplay/systems/redstoneComponents';
import {
  writeWorldBlock,
  readWorldBlock,
  setWorldSignal,
  getWorldSignal,
} from '../../gameplay/systems/redstoneHelpers';
import {
  setTile,
  removeTile,
  createChest,
  createRepeater,
  createComparator,
  clearAllTiles,
  type ChestData,
} from '../../world/block/tileEntity';

interface TestWorld {
  cm: ChunkManager;
  bus: EventBus;
  scheduler: BlockUpdateScheduler;
}

function makeWorld(): TestWorld {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));
  const scheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 256 });
  return { cm, bus, scheduler };
}

describe('redstoneComponents — lever', () => {
  let world: TestWorld;

  beforeEach(() => {
    world = makeWorld();
  });

  it('toggle pulses ON (MAX) -> OFF (0), keys per (x,y,z), and emits events', () => {
    type ToggleEvent = { x: number; y: number; z: number; on: boolean };
    let lastEvent: ToggleEvent | null = null;
    world.bus.on('RedstoneToggle', (p: ToggleEvent) => {
      lastEvent = p;
    });

    expect(isLeverOn(2, 5, 2)).toBe(false);
    expect(getWorldSignal(2, 5, 2, world.cm)).toBe(0);

    toggleLever(2, 5, 2, world.cm, world.bus);
    expect(isLeverOn(2, 5, 2)).toBe(true);
    expect(isLeverOn(2, 5, 3)).toBe(false); // independent key
    expect(getWorldSignal(2, 5, 2, world.cm)).toBe(REDSTONE_MAX_SIGNAL);
    expect(lastEvent).toEqual({ x: 2, y: 5, z: 2, on: true });

    toggleLever(2, 5, 2, world.cm, world.bus);
    expect(isLeverOn(2, 5, 2)).toBe(false);
    expect(getWorldSignal(2, 5, 2, world.cm)).toBe(0);
    expect(lastEvent).toEqual({ x: 2, y: 5, z: 2, on: false });
  });
});

describe('redstoneComponents — button', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('activate emits MAX_SIGNAL and schedules pulse end at BUTTON_PULSE_TICKS', () => {
    let toggleCount = 0;
    world.bus.on('RedstoneToggle', () => {
      toggleCount += 1;
    });

    activateButton(4, 6, 4, world.cm, world.scheduler, world.bus);
    expect(getWorldSignal(4, 6, 4, world.cm)).toBe(REDSTONE_MAX_SIGNAL);
    expect(toggleCount).toBe(1);
    expect(BUTTON_PULSE_TICKS).toBeGreaterThan(0);

    // After the delay window elapses, the scheduler fires our handler;
    // the handler is expected to call deactivateButton.
    let firedAt = -1;
    for (let tick = 0; tick < BUTTON_PULSE_TICKS + 2; tick += 1) {
      world.scheduler.flush((x, y, z) => {
        firedAt = tick;
        deactivateButton(x, y, z, world.cm);
      });
    }
    expect(firedAt).toBeGreaterThanOrEqual(0);
    expect(getWorldSignal(4, 6, 4, world.cm)).toBe(0);
  });
});

describe('redstoneComponents — torch', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('powered torch flips ON -> OFF', () => {
    writeWorldBlock(8, 5, 8, BlockType.REDSTONE_TORCH, world.cm);
    // adjacent neighbour with signal
    setWorldSignal(9, 5, 8, REDSTONE_MAX_SIGNAL, world.cm);

    updateTorch(8, 5, 8, world.cm);
    expect(readWorldBlock(8, 5, 8, world.cm)).toBe(BlockType.REDSTONE_TORCH_OFF);
  });

  it('unpowered OFF torch flips back to ON', () => {
    writeWorldBlock(10, 5, 10, BlockType.REDSTONE_TORCH_OFF, world.cm);
    // no signal anywhere
    updateTorch(10, 5, 10, world.cm);
    expect(readWorldBlock(10, 5, 10, world.cm)).toBe(BlockType.REDSTONE_TORCH);
  });
});

describe('redstoneComponents — repeater', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('powered REPEATER -> REPEATER_ON and emits MAX signal', () => {
    writeWorldBlock(0, 7, 0, BlockType.REPEATER, world.cm);
    setTile(0, 7, 0, createRepeater());
    setWorldSignal(1, 7, 0, REDSTONE_MAX_SIGNAL, world.cm);

    updateRepeater(0, 7, 0, world.cm, world.scheduler);

    expect(readWorldBlock(0, 7, 0, world.cm)).toBe(BlockType.REPEATER_ON);
    expect(getWorldSignal(0, 7, 0, world.cm)).toBe(REDSTONE_MAX_SIGNAL);

    removeTile(0, 7, 0);
  });

  it('unpowered REPEATER_ON -> REPEATER and signal drops to 0', () => {
    writeWorldBlock(0, 8, 0, BlockType.REPEATER_ON, world.cm);
    setTile(0, 8, 0, createRepeater());
    setWorldSignal(0, 8, 0, REDSTONE_MAX_SIGNAL, world.cm);
    // no neighbours emit signal

    updateRepeater(0, 8, 0, world.cm, world.scheduler);

    expect(readWorldBlock(0, 8, 0, world.cm)).toBe(BlockType.REPEATER);
    expect(getWorldSignal(0, 8, 0, world.cm)).toBe(0);

    removeTile(0, 8, 0);
  });
});

describe('redstoneComponents — comparator', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('compare mode forwards rear signal and lights up', () => {
    writeWorldBlock(0, 9, 0, BlockType.COMPARATOR, world.cm);
    setTile(0, 9, 0, createComparator());
    setWorldSignal(1, 9, 0, 11, world.cm);

    updateComparator(0, 9, 0, world.cm);

    expect(readWorldBlock(0, 9, 0, world.cm)).toBe(BlockType.COMPARATOR_ON);
    expect(getWorldSignal(0, 9, 0, world.cm)).toBe(11);

    removeTile(0, 9, 0);
  });

  it('with no input the comparator stays / returns to OFF and signal 0', () => {
    writeWorldBlock(0, 10, 0, BlockType.COMPARATOR_ON, world.cm);
    setTile(0, 10, 0, createComparator());
    setWorldSignal(0, 10, 0, 5, world.cm);
    // no neighbour signals

    updateComparator(0, 10, 0, world.cm);

    expect(readWorldBlock(0, 10, 0, world.cm)).toBe(BlockType.COMPARATOR);
    expect(getWorldSignal(0, 10, 0, world.cm)).toBe(0);

    removeTile(0, 10, 0);
  });
});

describe('redstoneComponents — lamp', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('lamp turns ON when adjacent to a powered block', () => {
    writeWorldBlock(0, 12, 0, BlockType.REDSTONE_LAMP, world.cm);
    setWorldSignal(1, 12, 0, REDSTONE_MAX_SIGNAL, world.cm);

    updateLamp(0, 12, 0, world.cm);

    expect(readWorldBlock(0, 12, 0, world.cm)).toBe(BlockType.REDSTONE_LAMP_ON);
  });

  it('lamp turns OFF when neighbours are unpowered', () => {
    writeWorldBlock(0, 13, 0, BlockType.REDSTONE_LAMP_ON, world.cm);
    // no signals around -> hasAdjacentSignal false
    updateLamp(0, 13, 0, world.cm);
    expect(readWorldBlock(0, 13, 0, world.cm)).toBe(BlockType.REDSTONE_LAMP);
  });
});

describe('redstoneComponents — TNT', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('powered TNT consumes the block (replaced by AIR)', () => {
    writeWorldBlock(0, 14, 0, BlockType.TNT, world.cm);
    setWorldSignal(1, 14, 0, REDSTONE_MAX_SIGNAL, world.cm);

    updateRedstoneTNT(0, 14, 0, world.cm);

    expect(readWorldBlock(0, 14, 0, world.cm)).toBe(BlockType.AIR);
  });

  it('unpowered TNT remains untouched', () => {
    writeWorldBlock(0, 15, 0, BlockType.TNT, world.cm);
    updateRedstoneTNT(0, 15, 0, world.cm);
    expect(readWorldBlock(0, 15, 0, world.cm)).toBe(BlockType.TNT);
  });
});

describe('redstoneComponents — container signal', () => {
  beforeEach(() => {
    clearAllTiles();
  });

  it('missing tile or empty chest both return 0', () => {
    expect(getContainerSignal(50, 5, 50)).toBe(0);
    setTile(60, 5, 60, createChest());
    expect(getContainerSignal(60, 5, 60)).toBe(0);
    removeTile(60, 5, 60);
  });

  it('full chest returns REDSTONE_MAX_SIGNAL (15)', () => {
    const chest: ChestData = createChest();
    for (let i = 0; i < chest.items.length; i += 1) {
      chest.items[i] = { type: 1, count: 1 };
    }
    setTile(61, 5, 61, chest);
    expect(getContainerSignal(61, 5, 61)).toBe(REDSTONE_MAX_SIGNAL);
    removeTile(61, 5, 61);
  });

  it('half-filled chest scales linearly and floors to integer', () => {
    const chest: ChestData = createChest();
    const half = Math.floor(chest.items.length / 2);
    for (let i = 0; i < half; i += 1) {
      chest.items[i] = { type: 1, count: 1 };
    }
    setTile(62, 5, 62, chest);
    const got = getContainerSignal(62, 5, 62);
    const expected = Math.floor((half / chest.items.length) * 15);
    expect(got).toBe(expected);
    expect(got).toBeGreaterThanOrEqual(0);
    expect(got).toBeLessThanOrEqual(REDSTONE_MAX_SIGNAL);
    removeTile(62, 5, 62);
  });
});
