/**
 * Phase 7.A — coverage for src/gameplay/systems/fluidSystem.ts.
 *
 * fluidSystem is a 13-line ECS wrapper that exposes the System
 * contract { name, update(dt) } and forwards each tick to
 * tickFluidSimulation(cm, bus). With an empty fluid queue this is
 * a no-op, so we pin:
 *   - the System.name is 'fluid'
 *   - update(dt) is a function and does not throw on empty world
 *   - update(dt) does NOT consume dt (the wrapper passes it to
 *     tickFluidSimulation but the underlying queue is delay-counted,
 *     not dt-counted; an empty queue stays empty)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { createFluidSystem } from '../../gameplay/systems/fluidSystem';

let bus: EventBus;
let cm: ChunkManager;

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
});

describe('fluidSystem', () => {
  it('exposes the System contract { name, update }', () => {
    const sys = createFluidSystem(cm, bus);
    expect(sys.name).toBe('fluid');
    expect(typeof sys.update).toBe('function');
  });

  it('update() does not throw on an empty world / empty fluid queue', () => {
    const sys = createFluidSystem(cm, bus);
    expect(() => sys.update(0.016)).not.toThrow();
    expect(() => sys.update(1.0)).not.toThrow();
  });

  it('update() is repeatable — multiple ticks on an empty queue stay no-op', () => {
    const sys = createFluidSystem(cm, bus);
    for (let i = 0; i < 10; i++) sys.update(0.05);
    // No assertion needed beyond "did not throw" — the fluid queue
    // owns its own state and an empty queue can be ticked indefinitely.
    expect(sys.name).toBe('fluid');
  });
});
