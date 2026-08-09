/**
 * @file worldStorage.test.ts
 * @description Tests IndexedDB storage: store creation, meta/chunk/player round-trips and world deletion
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/**
 * Lightweight in-memory IndexedDB shim.
 *
 * Implements only the slice of the API that worldStorage.ts touches:
 *   indexedDB.open / onupgradeneeded / onsuccess / onerror
 *   db.transaction(stores, mode) → IDBTransaction { objectStore, oncomplete, onerror }
 *   store.put / get / getAll / getAllKeys / delete
 *   store.createObjectStore (with optional { keyPath })
 *
 * No real async, no real isolation between transactions — fine for our
 * single-tab unit-test purposes.
 */
interface MockStore {
  records: Map<unknown, unknown>;
  keyPath: string | null;
}

interface MockDatabase {
  name: string;
  version: number;
  stores: Map<string, MockStore>;
}

const databases = new Map<string, MockDatabase>();

class MockObjectStore {
  constructor(
    private readonly store: MockStore,
    private readonly tx: MockTransaction,
  ) {}

  put(value: unknown, key?: unknown): MockRequest<unknown> {
    const effectiveKey = this.store.keyPath
      ? (value as Record<string, unknown>)[this.store.keyPath]
      : key;
    this.store.records.set(effectiveKey, value);
    return this.tx.queueRequest(effectiveKey);
  }

  get(key: unknown): MockRequest<unknown> {
    return this.tx.queueRequest(this.store.records.get(key));
  }

  getAll(): MockRequest<unknown[]> {
    return this.tx.queueRequest(Array.from(this.store.records.values()));
  }

  getAllKeys(): MockRequest<unknown[]> {
    return this.tx.queueRequest(Array.from(this.store.records.keys()));
  }

  delete(key: unknown): MockRequest<undefined> {
    this.store.records.delete(key);
    return this.tx.queueRequest(undefined);
  }
}

class MockRequest<T> {
  result: T | undefined;
  error: Error | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;
}

class MockTransaction {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  error: Error | null = null;
  private pending: MockRequest<unknown>[] = [];
  private settled = false;

  constructor(private readonly db: MockDatabase) {}

  objectStore(name: string): MockObjectStore {
    const store = this.db.stores.get(name);
    if (!store) throw new Error(`No store named ${name}`);
    return new MockObjectStore(store, this);
  }

  queueRequest<T>(result: T): MockRequest<T> {
    const req = new MockRequest<T>();
    req.result = result;
    this.pending.push(req as MockRequest<unknown>);
    queueMicrotask(() => {
      req.onsuccess?.();
      this.maybeComplete();
    });
    return req;
  }

  private maybeComplete(): void {
    if (this.settled) return;
    // Defer one more microtask so additional requests queued in the success
    // handler get a chance to register first.
    queueMicrotask(() => {
      if (this.settled) return;
      this.settled = true;
      this.oncomplete?.();
    });
  }
}

class MockDatabaseHandle {
  constructor(private readonly db: MockDatabase) {}

  get objectStoreNames(): { contains: (name: string) => boolean } {
    return { contains: (name) => this.db.stores.has(name) };
  }

  createObjectStore(name: string, options?: { keyPath?: string }): MockObjectStore {
    const store: MockStore = { records: new Map(), keyPath: options?.keyPath ?? null };
    this.db.stores.set(name, store);
    // Return something store-shaped; worldStorage doesn't use the return value.
    return new MockObjectStore(store, new MockTransaction(this.db));
  }

  transaction(stores: string | string[], _mode: string): MockTransaction {
    void stores;
    void _mode;
    return new MockTransaction(this.db);
  }

  close(): void {
    // No-op: real IndexedDB closes the handle, but our shim shares state
    // through the `databases` map keyed by name.
  }
}

class MockOpenRequest {
  result!: MockDatabaseHandle;
  error: Error | null = null;
  onupgradeneeded: (() => void) | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(name: string, version: number) {
    queueMicrotask(() => {
      let existing = databases.get(name);
      const isUpgrade = !existing || existing.version < version;
      if (!existing) {
        existing = { name, version, stores: new Map() };
        databases.set(name, existing);
      } else if (existing.version < version) {
        existing.version = version;
      }
      this.result = new MockDatabaseHandle(existing);
      if (isUpgrade && this.onupgradeneeded) this.onupgradeneeded();
      this.onsuccess?.();
    });
  }
}

const mockIndexedDB = {
  open(name: string, version: number): MockOpenRequest {
    return new MockOpenRequest(name, version);
  },
};

beforeEach(() => {
  databases.clear();
  vi.stubGlobal('indexedDB', mockIndexedDB);
  // Clear module cache so worldStorage picks up the fresh global each test.
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('worldStorage', () => {
  it('opens the DB and creates all expected stores on first open', async () => {
    const { listWorlds } = await import('../../world/storage/worldStorage');
    // listWorlds triggers openDB with onupgradeneeded.
    const result = await listWorlds();
    expect(result).toEqual([]);

    const db = databases.get('TomCraftV2');
    expect(db).toBeDefined();
    if (!db) return;
    expect(db.version).toBe(4);
    for (const name of ['chunks', 'worlds', 'players', 'fluids', 'meta', 'tiles']) {
      expect(db.stores.has(name)).toBe(true);
    }
  });

  it('saveWorldMeta + loadWorldMeta round-trip preserves fields and stamps the version', async () => {
    const { saveWorldMeta, loadWorldMeta } = await import('../../world/storage/worldStorage');
    const { CURRENT_SAVE_VERSION } = await import('../../world/storage/migrations');

    const meta = {
      id: 'w-alpha',
      name: 'Alpha',
      seed: 1234,
      createdAt: 100,
      lastPlayed: 200,
      gameMode: 'creative' as const,
    };
    await saveWorldMeta(meta);
    const loaded = await loadWorldMeta('w-alpha');
    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe('w-alpha');
    expect(loaded?.seed).toBe(1234);
    expect(loaded?.gameMode).toBe('creative');
    expect(loaded?.version).toBe(CURRENT_SAVE_VERSION);
  });

  it('loadWorldMeta returns null for an unknown id (no-op)', async () => {
    const { loadWorldMeta } = await import('../../world/storage/worldStorage');
    expect(await loadWorldMeta('does-not-exist')).toBeNull();
  });

  it('listWorlds returns every saved world', async () => {
    const { saveWorldMeta, listWorlds } = await import('../../world/storage/worldStorage');
    await saveWorldMeta({ id: 'w1', name: 'One', seed: 1, createdAt: 0, lastPlayed: 0 });
    await saveWorldMeta({ id: 'w2', name: 'Two', seed: 2, createdAt: 0, lastPlayed: 0 });
    const list = await listWorlds();
    expect(list).toHaveLength(2);
    expect(list.map((w) => w.id).sort()).toEqual(['w1', 'w2']);
  });

  it('saveChunk + loadChunk round-trips block data', async () => {
    const { saveChunk, loadChunk } = await import('../../world/storage/worldStorage');
    const { Chunk } = await import('../../world/chunk/chunk');

    const chunk = new Chunk(3, -5);
    chunk.setBlock(0, 0, 0, 1);
    chunk.setBlock(2, 4, 6, 7);
    chunk.setFluidLevel(1, 1, 1, 8);

    await saveChunk('world-A', chunk);
    const loaded = await loadChunk('world-A', 3, -5);
    expect(loaded).not.toBeNull();
    expect(loaded?.chunk.cx).toBe(3);
    expect(loaded?.chunk.cz).toBe(-5);
    expect(loaded?.chunk.getBlock(0, 0, 0)).toBe(1);
    expect(loaded?.chunk.getBlock(2, 4, 6)).toBe(7);
    expect(loaded?.chunk.getFluidLevel(1, 1, 1)).toBe(8);
  });

  it('saveChunk persists tileJson when provided, omits the field otherwise', async () => {
    const { saveChunk, loadChunk } = await import('../../world/storage/worldStorage');
    const { Chunk } = await import('../../world/chunk/chunk');

    const withTiles = new Chunk(0, 0);
    await saveChunk('w-tiles', withTiles, '{"chests":[{"x":1,"y":2,"z":3}]}');
    const loadedWith = await loadChunk('w-tiles', 0, 0);
    expect(loadedWith?.tileJson).toBe('{"chests":[{"x":1,"y":2,"z":3}]}');

    const withoutTiles = new Chunk(1, 1);
    await saveChunk('w-tiles', withoutTiles);
    const loadedWithout = await loadChunk('w-tiles', 1, 1);
    expect(loadedWithout?.tileJson).toBeUndefined();
  });

  it('loadChunk returns null for a chunk that was never saved (no-op)', async () => {
    const { loadChunk } = await import('../../world/storage/worldStorage');
    const result = await loadChunk('empty-world', 99, 99);
    expect(result).toBeNull();
  });

  it('savePlayerState + loadPlayerState round-trip', async () => {
    const { savePlayerState, loadPlayerState } = await import('../../world/storage/worldStorage');
    const state = {
      worldId: 'w-player',
      x: 1.5,
      y: 64,
      z: -3.25,
      rx: 0.1,
      ry: 0.2,
      inventory: [],
      health: 18,
      food: 17,
      saturation: 4.5,
      gameTime: 12000,
      xp: 42,
      level: 3,
    };
    await savePlayerState(state);
    const loaded = await loadPlayerState('w-player');
    expect(loaded).not.toBeNull();
    expect(loaded?.x).toBe(1.5);
    expect(loaded?.health).toBe(18);
    expect(loaded?.level).toBe(3);

    expect(await loadPlayerState('nobody')).toBeNull();
  });

  it('saveAllChunks writes every chunk in a single transaction', async () => {
    const { saveAllChunks, loadChunk } = await import('../../world/storage/worldStorage');
    const { Chunk } = await import('../../world/chunk/chunk');

    const c1 = new Chunk(0, 0);
    c1.setBlock(0, 0, 0, 5);
    const c2 = new Chunk(1, 0);
    c2.setBlock(0, 0, 0, 9);

    await saveAllChunks('w-batch', [c1, c2]);
    const l1 = await loadChunk('w-batch', 0, 0);
    const l2 = await loadChunk('w-batch', 1, 0);
    expect(l1?.chunk.getBlock(0, 0, 0)).toBe(5);
    expect(l2?.chunk.getBlock(0, 0, 0)).toBe(9);
  });

  it('deleteWorld removes the world meta, player, and chunk records but spares other worlds', async () => {
    const {
      saveWorldMeta,
      saveChunk,
      savePlayerState,
      deleteWorld,
      loadWorldMeta,
      loadChunk,
      loadPlayerState,
    } = await import('../../world/storage/worldStorage');
    const { Chunk } = await import('../../world/chunk/chunk');

    await saveWorldMeta({ id: 'doomed', name: 'Doomed', seed: 1, createdAt: 0, lastPlayed: 0 });
    await saveWorldMeta({ id: 'safe', name: 'Safe', seed: 2, createdAt: 0, lastPlayed: 0 });
    await saveChunk('doomed', new Chunk(0, 0));
    await saveChunk('safe', new Chunk(0, 0));
    await savePlayerState({
      worldId: 'doomed',
      x: 0,
      y: 0,
      z: 0,
      rx: 0,
      ry: 0,
      inventory: [],
      health: 20,
      food: 20,
      saturation: 5,
      gameTime: 0,
    });

    await deleteWorld('doomed');

    expect(await loadWorldMeta('doomed')).toBeNull();
    expect(await loadChunk('doomed', 0, 0)).toBeNull();
    expect(await loadPlayerState('doomed')).toBeNull();

    // Other world untouched.
    expect(await loadWorldMeta('safe')).not.toBeNull();
    expect(await loadChunk('safe', 0, 0)).not.toBeNull();
  });
});
