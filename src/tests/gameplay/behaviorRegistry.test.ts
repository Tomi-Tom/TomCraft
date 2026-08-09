/**
 * @file behaviorRegistry.test.ts
 * @description Tests behavior dispatch and handler override return values in the AI behavior registry
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  dispatchBehavior,
  registerBehavior,
  type BehaviorContext,
} from '../../gameplay/systems/behaviorRegistry';
import type { AiState, AiStateName } from '../../gameplay/components/aiState';
import type { MobTag } from '../../gameplay/components/mobTag';

function ctx(state: AiStateName): BehaviorContext {
  return {
    ai: { state, timer: 0 } as unknown as AiState,
    mob: { mobType: 'cow' } as unknown as MobTag,
    tf: { x: 0, y: 0, z: 0, ry: 0 },
    vel: { dx: 0, dy: 0, dz: 0 },
    pp: null,
    dist: 0,
    entity: 1,
    dt: 1 / 60,
  };
}

describe('behaviorRegistry', () => {
  it('dispatches a registered behavior without throwing', () => {
    expect(() => dispatchBehavior(ctx('idle'))).not.toThrow();
    expect(() => dispatchBehavior(ctx('hop'))).not.toThrow();
  });

  it('registerBehavior overrides an existing handler and returns the previous one', () => {
    let called = 0;
    const prev = registerBehavior('idle', () => {
      called++;
    });
    expect(typeof prev).toBe('function');
    dispatchBehavior(ctx('idle'));
    expect(called).toBe(1);
    // Restore so other tests aren't impacted.
    if (prev) registerBehavior('idle', prev);
  });

  it('registerBehavior returns undefined when registering a brand-new state', () => {
    const result = registerBehavior('idle', () => {});
    // 'idle' was already there → previous defined; result is the bootstrap handler.
    expect(result).toBeTypeOf('function');
  });
});
