/** @vitest-environment jsdom */
/**
 * @file disposable.test.ts
 * @description Tests createDisposer LIFO teardown, DOM listener helper and idempotent disposal
 * @author Tomi-Tom
 */

import { describe, it, expect, vi } from 'vitest';
import { createDisposer } from '../../ui/utils/disposable';

describe('createDisposer', () => {
  it('runs all registered disposers in reverse order (LIFO)', () => {
    const order: string[] = [];
    const d = createDisposer();
    d.add(() => order.push('a'));
    d.add(() => order.push('b'));
    d.add(() => order.push('c'));
    d.dispose();
    expect(order).toEqual(['c', 'b', 'a']);
  });

  it('listen() registers + removes a DOM listener', () => {
    const el = document.createElement('div');
    const fn = vi.fn();
    const d = createDisposer();
    d.listen(el, 'click', fn);
    el.dispatchEvent(new Event('click'));
    expect(fn).toHaveBeenCalledTimes(1);
    d.dispose();
    el.dispatchEvent(new Event('click'));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not double-dispose (second call is a no-op)', () => {
    const fn = vi.fn();
    const d = createDisposer();
    d.add(fn);
    d.dispose();
    d.dispose();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('add() after dispose() is rejected silently', () => {
    const fn = vi.fn();
    const d = createDisposer();
    d.dispose();
    d.add(fn);
    expect(fn).not.toHaveBeenCalled();
  });

  it('swallows errors from individual disposers (others still run)', () => {
    const fn = vi.fn();
    const d = createDisposer();
    d.add(() => {
      throw new Error('boom');
    });
    d.add(fn);
    expect(() => d.dispose()).not.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('listen() forwards options like { passive: true }', () => {
    const el = document.createElement('div');
    const addSpy = vi.spyOn(el, 'addEventListener');
    const removeSpy = vi.spyOn(el, 'removeEventListener');
    const fn = vi.fn();
    const d = createDisposer();
    d.listen(el, 'wheel', fn, { passive: true });
    expect(addSpy).toHaveBeenCalledWith('wheel', fn, { passive: true });
    d.dispose();
    expect(removeSpy).toHaveBeenCalledWith('wheel', fn, { passive: true });
  });
});
