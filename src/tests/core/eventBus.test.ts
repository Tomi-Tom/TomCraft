/**
 * @file eventBus.test.ts
 * @description Tests EventBus emit, multi-handler dispatch, unsubscribe and clear semantics
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { EventBus } from '../../core/events/eventBus';

describe('EventBus', () => {
  it('calls handler on emit', () => {
    const bus = new EventBus();
    let received = '';
    bus.on<string>('test', (data) => {
      received = data;
    });
    bus.emit('test', 'hello');
    expect(received).toBe('hello');
  });

  it('supports multiple handlers', () => {
    const bus = new EventBus();
    const calls: number[] = [];
    bus.on<number>('num', (n) => calls.push(n * 2));
    bus.on<number>('num', (n) => calls.push(n * 3));
    bus.emit('num', 5);
    expect(calls).toEqual([10, 15]);
  });

  it('unsubscribes via returned function', () => {
    const bus = new EventBus();
    let count = 0;
    const unsub = bus.on('tick', () => {
      count++;
    });
    bus.emit('tick', null);
    expect(count).toBe(1);
    unsub();
    bus.emit('tick', null);
    expect(count).toBe(1);
  });

  it('does not throw on emit with no listeners', () => {
    const bus = new EventBus();
    expect(() => bus.emit('nope', 42)).not.toThrow();
  });

  it('clears all listeners', () => {
    const bus = new EventBus();
    let count = 0;
    bus.on('a', () => {
      count++;
    });
    bus.on('b', () => {
      count++;
    });
    bus.clear();
    bus.emit('a', null);
    bus.emit('b', null);
    expect(count).toBe(0);
  });
});
