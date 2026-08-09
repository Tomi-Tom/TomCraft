/** @vitest-environment jsdom */
/**
 * Phase 7.A — coverage for src/gameplay/systems/inputSystem.ts.
 *
 * The input system attaches global document listeners on creation and
 * mutates the shared `inputState` singleton on each `update(dt)` call,
 * mirroring what keys are currently pressed (WASD/Space/Shift), what
 * mouse button is held, and which hotbar slot is selected.
 *
 * Tests use vi.resetModules + dynamic import per case so the module-
 * level `keysDown` Set, `sprintActive`, and `isLocked` flags start
 * fresh. Sibling modules (`blockInteraction`, `bowSystem`,
 * `settingsUI`) are mocked to keep the tests focused on key→state
 * mapping.
 *
 * What we pin:
 *   - keydown sets the matching inputState flag after one update tick
 *   - keyup clears the flag
 *   - state persists across multiple update() calls while the key is held
 *   - WASD + Space + Shift map to the standard QWERTY actions
 *   - digit 1..9 selects the hotbar slot (0-indexed)
 *   - V / Digit0 toggles third-person on a fresh keydown only
 *   - mouse movement only accumulates while pointer is locked
 *   - createInputSystem returns a System named 'input'
 *   - the same system instance can be created twice without re-binding
 *     (idempotent listener registration)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../gameplay/systems/blockInteraction', () => ({
  requestPlace: vi.fn(),
  setAttackHeld: vi.fn(),
  setActiveHotbarSlot: vi.fn(),
}));

vi.mock('../../gameplay/systems/bowSystem', () => ({
  releaseBow: vi.fn(),
  isBowCharging: () => false,
}));

vi.mock('../../ui/settingsUI', () => {
  const map: Record<string, string> = {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    jump: 'Space',
    crouch: 'ShiftLeft',
    attack: 'Mouse0',
    place: 'Mouse2',
  };
  return {
    getKeyForAction: (action: string) => map[action] ?? '',
  };
});

beforeEach(() => {
  vi.resetModules();
});

async function load() {
  const sys = await import('../../gameplay/systems/inputSystem');
  const state = await import('../../gameplay/components/inputState');
  return { sys, state: state.inputState };
}

function press(code: string): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { code }));
}

function release(code: string): void {
  document.dispatchEvent(new KeyboardEvent('keyup', { code }));
}

describe('inputSystem — system creation', () => {
  it('createInputSystem returns a System named "input"', async () => {
    const { sys } = await load();
    const s = sys.createInputSystem();
    expect(s.name).toBe('input');
    expect(typeof s.update).toBe('function');
  });

  it('createInputSystem is idempotent re: listener attachment (calling twice does not throw)', async () => {
    const { sys, state } = await load();
    const a = sys.createInputSystem();
    const b = sys.createInputSystem();
    press('KeyW');
    a.update(0.016);
    expect(state.forward).toBe(true);
    b.update(0.016);
    expect(state.forward).toBe(true);
    release('KeyW');
  });
});

describe('inputSystem — keyboard → state mapping (WASD/Space/Shift)', () => {
  it('KeyW (forward) sets inputState.forward after update()', async () => {
    const { sys, state } = await load();
    const s = sys.createInputSystem();
    expect(state.forward).toBe(false);
    press('KeyW');
    s.update(0.016);
    expect(state.forward).toBe(true);
    release('KeyW');
  });

  it('keyup clears the flag on the next update tick', async () => {
    const { sys, state } = await load();
    const s = sys.createInputSystem();
    press('KeyA');
    s.update(0.016);
    expect(state.left).toBe(true);
    release('KeyA');
    s.update(0.016);
    expect(state.left).toBe(false);
  });

  it('all four WASD + Space + ShiftLeft map to the right flags', async () => {
    const { sys, state } = await load();
    const s = sys.createInputSystem();
    press('KeyW');
    press('KeyS');
    press('KeyA');
    press('KeyD');
    press('Space');
    press('ShiftLeft');
    s.update(0.016);
    expect(state.forward).toBe(true);
    expect(state.backward).toBe(true);
    expect(state.left).toBe(true);
    expect(state.right).toBe(true);
    expect(state.jump).toBe(true);
    expect(state.crouch).toBe(true);
    release('KeyW');
    release('KeyS');
    release('KeyA');
    release('KeyD');
    release('Space');
    release('ShiftLeft');
  });

  it('held key persists across multiple frames without re-press', async () => {
    const { sys, state } = await load();
    const s = sys.createInputSystem();
    press('KeyD');
    for (let i = 0; i < 5; i++) {
      s.update(0.016);
      expect(state.right).toBe(true);
    }
    release('KeyD');
    s.update(0.016);
    expect(state.right).toBe(false);
  });
});

describe('inputSystem — hotbar + third-person toggles', () => {
  it('Digit1..Digit9 select hotbar slots 0..8', async () => {
    const { sys, state } = await load();
    const s = sys.createInputSystem();
    press('Digit3');
    s.update(0.016);
    expect(state.hotbarSlot).toBe(2);
    release('Digit3');

    press('Digit9');
    s.update(0.016);
    expect(state.hotbarSlot).toBe(8);
    release('Digit9');
  });

  it('KeyV toggles thirdPerson on fresh keydown only (no auto-repeat)', async () => {
    const { sys, state } = await load();
    sys.createInputSystem();
    const before = state.thirdPerson;
    press('KeyV');
    expect(state.thirdPerson).toBe(!before);
    // Repeated keydown without a keyup must NOT flip again.
    press('KeyV');
    expect(state.thirdPerson).toBe(!before);
    release('KeyV');
    press('KeyV');
    expect(state.thirdPerson).toBe(before);
    release('KeyV');
  });
});

describe('inputSystem — mouse movement only while pointer-locked', () => {
  function fakeMouseMove(movementX: number, movementY: number): MouseEvent {
    const ev = new MouseEvent('mousemove');
    Object.defineProperty(ev, 'movementX', { value: movementX });
    Object.defineProperty(ev, 'movementY', { value: movementY });
    return ev;
  }

  it('mousemove is ignored when pointer is not locked', async () => {
    const { sys, state } = await load();
    sys.createInputSystem();
    const x0 = state.mouseX;
    document.dispatchEvent(fakeMouseMove(50, 20));
    expect(state.mouseX).toBe(x0);
  });

  it('mousemove accumulates mouseX/mouseY when pointer is locked', async () => {
    const { sys, state } = await load();
    sys.createInputSystem();
    // Fake pointer lock.
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      get: () => document.body,
    });
    document.dispatchEvent(new Event('pointerlockchange'));

    const x0 = state.mouseX;
    document.dispatchEvent(fakeMouseMove(100, 0));
    expect(state.mouseX).toBeGreaterThan(x0);

    // Restore.
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      get: () => null,
    });
    document.dispatchEvent(new Event('pointerlockchange'));
  });
});
