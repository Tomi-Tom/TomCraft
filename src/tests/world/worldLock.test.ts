/**
 * @file worldLock.test.ts
 * @description Tests claimWorld single-tab locking over a faked BroadcastChannel, release and fallback
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

interface MockChannel {
  name: string;
  listeners: Set<(ev: { data: unknown }) => void>;
  closed: boolean;
}

const channels: MockChannel[] = [];

class FakeBroadcastChannel {
  name: string;
  private listeners = new Set<(ev: { data: unknown }) => void>();
  private channel: MockChannel;

  constructor(name: string) {
    this.name = name;
    this.channel = { name, listeners: this.listeners, closed: false };
    channels.push(this.channel);
  }

  addEventListener(_type: 'message', cb: (ev: { data: unknown }) => void): void {
    this.listeners.add(cb);
  }

  removeEventListener(_type: 'message', cb: (ev: { data: unknown }) => void): void {
    this.listeners.delete(cb);
  }

  postMessage(data: unknown): void {
    for (const ch of channels) {
      if (ch.name !== this.name || ch === this.channel || ch.closed) continue;
      for (const l of ch.listeners) l({ data });
    }
  }

  close(): void {
    this.channel.closed = true;
    this.listeners.clear();
  }
}

describe('claimWorld', () => {
  beforeEach(() => {
    channels.length = 0;
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('succeeds when no other tab is listening', async () => {
    const { claimWorld } = await import('../../world/storage/worldLock');
    const lock = await claimWorld('w1');
    expect(lock.release).toBeTypeOf('function');
    lock.release();
  });

  it('rejects with WorldAlreadyOpenError when another tab already holds the world', async () => {
    const { claimWorld, WorldAlreadyOpenError } = await import('../../world/storage/worldLock');
    const first = await claimWorld('w-shared', 'tab-A');
    await expect(claimWorld('w-shared', 'tab-B')).rejects.toBeInstanceOf(WorldAlreadyOpenError);
    first.release();
  });

  it('after release, a new tab can claim the same world', async () => {
    const { claimWorld } = await import('../../world/storage/worldLock');
    const first = await claimWorld('w-recycled', 'tab-A');
    first.release();
    const second = await claimWorld('w-recycled', 'tab-B');
    expect(second.release).toBeTypeOf('function');
    second.release();
  });

  it('falls back when BroadcastChannel is unavailable', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const { claimWorld } = await import('../../world/storage/worldLock');
    const lock = await claimWorld('w-no-bc');
    expect(lock.release).toBeTypeOf('function');
  });
});
