/**
 * @file gameSave.test.ts
 * @description Tests player-restore entity id validation and parallel execution of saveGame operations
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { tryRestorePlayer, saveGame } from '../gameSave';
import { transforms } from '../gameplay/components/transform';
import { velocities } from '../gameplay/components/velocity';
import { inventories } from '../gameplay/components/inventory';
import { healths } from '../gameplay/components/health';
import { hungers } from '../gameplay/components/hunger';
import * as storage from '../world/storage/worldStorage';
import type { ChunkManager } from '../world/chunk/chunkManager';

vi.mock('../world/storage/worldStorage', () => ({
  loadPlayerState: vi.fn().mockResolvedValue({
    worldId: 'w',
    x: 1,
    y: 64,
    z: 1,
    rx: 0,
    ry: 0,
    inventory: [],
    health: 20,
    food: 20,
    saturation: 5,
    gameTime: 0,
    xp: 0,
    level: 0,
  }),
  savePlayerState: vi.fn().mockResolvedValue(undefined),
  saveAllChunks: vi.fn().mockResolvedValue(undefined),
  saveWorldMeta: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../ui/saveIndicator', () => ({ showSaveIndicator: vi.fn() }));
vi.mock('../world/block/tileEntity', () => ({ serializeTiles: () => null }));

vi.mock('../gameplay/systems/dayNightSystem', () => ({
  getGameTime: () => 0,
  setGameTime: vi.fn(),
}));

vi.mock('../gameplay/systems/spawnPointStore', () => ({
  getPlayerSpawnPoint: () => null,
  setPlayerSpawnPoint: vi.fn(),
}));

function seedEntity(entity: number): void {
  transforms.set(entity, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  velocities.set(entity, { dx: 0, dy: 0, dz: 0 });
  inventories.set(entity, { slots: [], size: 36 });
  healths.set(entity, { current: 20, max: 20 });
  hungers.set(entity, { food: 20, saturation: 5, exhaustion: 0, tickTimer: 0 });
}

describe('tryRestorePlayer entity-id boundary (regression)', () => {
  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    inventories.clear();
    healths.clear();
    hungers.clear();
  });

  it('rejects negative entity ids', async () => {
    expect(await tryRestorePlayer('w', -1)).toBe(false);
  });

  it('accepts entity id 0 (valid ECS entity)', async () => {
    seedEntity(0);
    expect(await tryRestorePlayer('w', 0)).toBe(true);
  });

  it('accepts large positive entity ids', async () => {
    seedEntity(99_999);
    expect(await tryRestorePlayer('w', 99_999)).toBe(true);
  });
});

describe('saveGame parallelism', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    transforms.clear();
    inventories.clear();
    healths.clear();
    hungers.clear();
  });

  it('runs the three save operations in parallel (Promise.all)', async () => {
    const slow = (label: string, order: string[]) =>
      new Promise<void>((res) => {
        setTimeout(() => {
          order.push(label);
          res();
        }, 30);
      });
    const order: string[] = [];

    vi.mocked(storage.saveAllChunks).mockImplementation(() => slow('chunks', order));
    vi.mocked(storage.savePlayerState).mockImplementation(() => slow('player', order));
    vi.mocked(storage.saveWorldMeta).mockImplementation(() => slow('meta', order));

    seedEntity(7);
    const fakeChunks = { allChunks: () => [] } as unknown as ChunkManager;

    const start = performance.now();
    await saveGame('w', 1, null, 7, fakeChunks);
    const elapsed = performance.now() - start;

    // Parallel: ≈30ms; serial would be ≈90ms. 60ms is a safe upper bound for parallel.
    expect(elapsed).toBeLessThan(60);
    // All three should have completed.
    expect(order).toHaveLength(3);
  });
});
