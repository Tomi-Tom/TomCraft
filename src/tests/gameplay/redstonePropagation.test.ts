/**
 * Phase 7.A — coverage for src/gameplay/systems/redstonePropagation.ts.
 *
 * The existing redstone.test.ts focuses on end-to-end behaviour
 * (lever -> wire decrement, junction strongest-wins). This file
 * pins the BFS-level invariants of the propagation module itself:
 *
 *   - getSourceSignal returns MAX for active sources, 0 for inert blocks
 *   - signal decrements by exactly 1 per wire block during BFS
 *   - signal is clamped at REDSTONE_MAX_SIGNAL (15) at the seed
 *   - BFS terminates when signal reaches 0 (no further writes)
 *   - non-conductor blocks (STONE, AIR) interrupt wire propagation
 *   - clearFrom zeros every wire reachable from origin
 *   - clearFrom collects bordering sources for re-propagation
 *   - updateRedstoneAt is the two-pass clear+repropagate cycle
 *   - REDSTONE_BUDGET_PER_TICK is respected (no infinite loops on cycles)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { worldToLocal } from '../../world/chunk/chunkCoord';
import {
  REDSTONE_MAX_SIGNAL,
  REDSTONE_BUDGET_PER_TICK,
} from '../../gameplay/data/redstoneConstants';
import {
  getSourceSignal,
  clearFrom,
  propagateFrom,
  updateRedstoneAt,
} from '../../gameplay/systems/redstonePropagation';
import { setWorldSignal, getWorldSignal } from '../../gameplay/systems/redstoneHelpers';

interface TestWorld {
  cm: ChunkManager;
  setBlock: (x: number, y: number, z: number, t: BlockType) => void;
}

function makeWorld(): TestWorld {
  const bus = new EventBus();
  const cm = new ChunkManager(bus);
  const chunk = new Chunk(0, 0);
  cm.set(0, 0, chunk);
  const setBlock = (wx: number, wy: number, wz: number, type: BlockType): void => {
    chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), type);
  };
  return { cm, setBlock };
}

describe('redstonePropagation — getSourceSignal', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('REDSTONE_TORCH always reports MAX_SIGNAL regardless of metadata', () => {
    world.setBlock(3, 5, 3, BlockType.REDSTONE_TORCH);
    // Even with no stored signal, the torch is a hard-coded source.
    expect(getSourceSignal(3, 5, 3, world.cm)).toBe(REDSTONE_MAX_SIGNAL);
  });

  it('REPEATER_ON and COMPARATOR_ON report MAX_SIGNAL', () => {
    world.setBlock(1, 5, 1, BlockType.REPEATER_ON);
    world.setBlock(2, 5, 1, BlockType.COMPARATOR_ON);
    expect(getSourceSignal(1, 5, 1, world.cm)).toBe(REDSTONE_MAX_SIGNAL);
    expect(getSourceSignal(2, 5, 1, world.cm)).toBe(REDSTONE_MAX_SIGNAL);
  });

  it('LEVER reports its stored signal (acts as a soft source)', () => {
    world.setBlock(4, 5, 4, BlockType.LEVER);
    expect(getSourceSignal(4, 5, 4, world.cm)).toBe(0);
    setWorldSignal(4, 5, 4, REDSTONE_MAX_SIGNAL, world.cm);
    expect(getSourceSignal(4, 5, 4, world.cm)).toBe(REDSTONE_MAX_SIGNAL);
  });

  it('non-source blocks (STONE, AIR, plain DUST) report 0', () => {
    world.setBlock(5, 5, 5, BlockType.STONE);
    world.setBlock(6, 5, 5, BlockType.REDSTONE_DUST);
    // AIR is the default — no setBlock needed at (7,5,5)
    expect(getSourceSignal(5, 5, 5, world.cm)).toBe(0);
    expect(getSourceSignal(6, 5, 5, world.cm)).toBe(0);
    expect(getSourceSignal(7, 5, 5, world.cm)).toBe(0);
  });

  it('REDSTONE_TORCH_OFF reports 0 even with stored metadata', () => {
    world.setBlock(8, 5, 8, BlockType.REDSTONE_TORCH_OFF);
    setWorldSignal(8, 5, 8, REDSTONE_MAX_SIGNAL, world.cm);
    expect(getSourceSignal(8, 5, 8, world.cm)).toBe(0);
  });
});

describe('redstonePropagation — propagateFrom BFS invariants', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('signal decrements by exactly 1 per wire block from a torch source', () => {
    world.setBlock(0, 6, 0, BlockType.REDSTONE_TORCH);
    for (let i = 1; i <= 5; i += 1) {
      world.setBlock(i, 6, 0, BlockType.REDSTONE_DUST);
    }
    propagateFrom(0, 6, 0, world.cm);
    // Source is 15 -> neighbour wire receives 14, then -1 each step.
    expect(getWorldSignal(1, 6, 0, world.cm)).toBe(14);
    expect(getWorldSignal(2, 6, 0, world.cm)).toBe(13);
    expect(getWorldSignal(3, 6, 0, world.cm)).toBe(12);
    expect(getWorldSignal(4, 6, 0, world.cm)).toBe(11);
    expect(getWorldSignal(5, 6, 0, world.cm)).toBe(10);
  });

  it('BFS stops at signal 0 — the 16th wire is never written', () => {
    world.setBlock(0, 7, 0, BlockType.LEVER);
    setWorldSignal(0, 7, 0, REDSTONE_MAX_SIGNAL, world.cm);
    for (let i = 1; i <= 16; i += 1) {
      world.setBlock(i, 7, 0, BlockType.REDSTONE_DUST);
    }
    propagateFrom(0, 7, 0, world.cm);
    // Wire 14 = 15 - 14 = 1 (the last positive signal).
    expect(getWorldSignal(14, 7, 0, world.cm)).toBe(1);
    // Wire 15 would be 15 - 15 = 0, never written. Wire 16 is unreachable.
    expect(getWorldSignal(15, 7, 0, world.cm)).toBe(0);
    expect(getWorldSignal(16, 7, 0, world.cm)).toBe(0);
  });

  it('all written wire signals are within [1, REDSTONE_MAX_SIGNAL]', () => {
    world.setBlock(0, 8, 0, BlockType.REDSTONE_TORCH);
    for (let i = 1; i <= 10; i += 1) {
      world.setBlock(i, 8, 0, BlockType.REDSTONE_DUST);
    }
    propagateFrom(0, 8, 0, world.cm);
    for (let i = 1; i <= 10; i += 1) {
      const s = getWorldSignal(i, 8, 0, world.cm);
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThanOrEqual(REDSTONE_MAX_SIGNAL);
    }
  });

  it('non-conductor blocks (STONE) break the wire chain', () => {
    world.setBlock(0, 9, 0, BlockType.LEVER);
    setWorldSignal(0, 9, 0, REDSTONE_MAX_SIGNAL, world.cm);
    world.setBlock(1, 9, 0, BlockType.REDSTONE_DUST);
    world.setBlock(2, 9, 0, BlockType.STONE); // wall
    world.setBlock(3, 9, 0, BlockType.REDSTONE_DUST);
    propagateFrom(0, 9, 0, world.cm);
    expect(getWorldSignal(1, 9, 0, world.cm)).toBe(14);
    // STONE blocks the BFS — wire after the wall stays unpowered.
    expect(getWorldSignal(3, 9, 0, world.cm)).toBe(0);
  });

  it('AIR gaps also break propagation (BFS only crosses wire)', () => {
    world.setBlock(0, 10, 0, BlockType.LEVER);
    setWorldSignal(0, 10, 0, REDSTONE_MAX_SIGNAL, world.cm);
    world.setBlock(1, 10, 0, BlockType.REDSTONE_DUST);
    // (2,10,0) is AIR by default
    world.setBlock(3, 10, 0, BlockType.REDSTONE_DUST);
    propagateFrom(0, 10, 0, world.cm);
    expect(getWorldSignal(1, 10, 0, world.cm)).toBe(14);
    expect(getWorldSignal(3, 10, 0, world.cm)).toBe(0);
  });

  it('inert source (lever with stored 0) emits nothing', () => {
    world.setBlock(0, 11, 0, BlockType.LEVER);
    // No setWorldSignal call — stored signal is 0.
    world.setBlock(1, 11, 0, BlockType.REDSTONE_DUST);
    const writes = propagateFrom(0, 11, 0, world.cm);
    expect(writes).toBe(0);
    expect(getWorldSignal(1, 11, 0, world.cm)).toBe(0);
  });
});

describe('redstonePropagation — clearFrom', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('zeros every reachable wire signal from the origin', () => {
    world.setBlock(0, 5, 0, BlockType.LEVER);
    setWorldSignal(0, 5, 0, REDSTONE_MAX_SIGNAL, world.cm);
    for (let i = 1; i <= 4; i += 1) {
      world.setBlock(i, 5, 0, BlockType.REDSTONE_DUST);
    }
    propagateFrom(0, 5, 0, world.cm);
    expect(getWorldSignal(1, 5, 0, world.cm)).toBe(14);

    // Now clear from the wire end.
    clearFrom(4, 5, 0, world.cm);
    for (let i = 1; i <= 4; i += 1) {
      expect(getWorldSignal(i, 5, 0, world.cm)).toBe(0);
    }
  });

  it('returns the bordering sources so they can be re-propagated', () => {
    world.setBlock(0, 6, 0, BlockType.LEVER);
    setWorldSignal(0, 6, 0, REDSTONE_MAX_SIGNAL, world.cm);
    world.setBlock(1, 6, 0, BlockType.REDSTONE_DUST);
    world.setBlock(2, 6, 0, BlockType.REDSTONE_DUST);
    propagateFrom(0, 6, 0, world.cm);

    const sources = clearFrom(2, 6, 0, world.cm);
    // The lever is the only source bordering the cleared wire chain.
    const found = sources.some((p) => p.x === 0 && p.y === 6 && p.z === 0);
    expect(found).toBe(true);
  });
});

describe('redstonePropagation — updateRedstoneAt', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('two-pass: removing a lever de-energises the whole chain', () => {
    world.setBlock(0, 5, 5, BlockType.LEVER);
    setWorldSignal(0, 5, 5, REDSTONE_MAX_SIGNAL, world.cm);
    for (let i = 1; i <= 3; i += 1) {
      world.setBlock(i, 5, 5, BlockType.REDSTONE_DUST);
    }
    propagateFrom(0, 5, 5, world.cm);
    expect(getWorldSignal(3, 5, 5, world.cm)).toBe(12);

    // Remove lever.
    world.setBlock(0, 5, 5, BlockType.AIR);
    setWorldSignal(0, 5, 5, 0, world.cm);
    updateRedstoneAt(0, 5, 5, world.cm);

    for (let i = 1; i <= 3; i += 1) {
      expect(getWorldSignal(i, 5, 5, world.cm)).toBe(0);
    }
  });

  it('placing a torch lights the adjacent wire after the two-pass', () => {
    world.setBlock(1, 6, 1, BlockType.REDSTONE_DUST);
    world.setBlock(2, 6, 1, BlockType.REDSTONE_DUST);
    // Initially nothing is powered.
    expect(getWorldSignal(1, 6, 1, world.cm)).toBe(0);

    // Place a torch then trigger an update at the torch position.
    world.setBlock(0, 6, 1, BlockType.REDSTONE_TORCH);
    updateRedstoneAt(0, 6, 1, world.cm);

    expect(getWorldSignal(1, 6, 1, world.cm)).toBe(14);
    expect(getWorldSignal(2, 6, 1, world.cm)).toBe(13);
  });
});

describe('redstonePropagation — budget & termination', () => {
  let world: TestWorld;
  beforeEach(() => {
    world = makeWorld();
  });

  it('does not loop forever on a closed wire ring (budget bounds work)', () => {
    // 4-wire ring on y=5 around (1..2, 1..2), powered by a torch at (0,5,1).
    world.setBlock(1, 5, 1, BlockType.REDSTONE_DUST);
    world.setBlock(2, 5, 1, BlockType.REDSTONE_DUST);
    world.setBlock(2, 5, 2, BlockType.REDSTONE_DUST);
    world.setBlock(1, 5, 2, BlockType.REDSTONE_DUST);
    world.setBlock(0, 5, 1, BlockType.REDSTONE_TORCH);

    const writes = propagateFrom(0, 5, 1, world.cm);
    // Must terminate — and within the per-tick budget.
    expect(writes).toBeGreaterThan(0);
    expect(writes).toBeLessThanOrEqual(REDSTONE_BUDGET_PER_TICK);
    // The wire directly adjacent to the torch is powered.
    expect(getWorldSignal(1, 5, 1, world.cm)).toBe(14);
  });

  it('REDSTONE_BUDGET_PER_TICK is a finite, positive integer (sanity)', () => {
    expect(REDSTONE_BUDGET_PER_TICK).toBeGreaterThan(0);
    expect(Number.isFinite(REDSTONE_BUDGET_PER_TICK)).toBe(true);
    expect(Number.isInteger(REDSTONE_BUDGET_PER_TICK)).toBe(true);
  });
});
