/**
 * @file migrations.test.ts
 * @description Tests world meta save migrations, version stamping and future-version rejection
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { migrateWorldMeta, CURRENT_SAVE_VERSION } from '../../world/storage/migrations';

describe('Save migrations', () => {
  it('adds version field to v0 (versionless) meta', () => {
    const oldMeta = { id: 'test', name: 'World', seed: 42, createdAt: 0, lastPlayed: 0 };
    const migrated = migrateWorldMeta(oldMeta);
    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
  });

  it('preserves existing fields during migration', () => {
    const oldMeta = {
      id: 'test',
      name: 'World',
      seed: 42,
      createdAt: 100,
      lastPlayed: 200,
      gameMode: 'survival' as const,
    };
    const migrated = migrateWorldMeta(oldMeta);
    expect(migrated.id).toBe('test');
    expect(migrated.seed).toBe(42);
    expect(migrated.gameMode).toBe('survival');
  });

  it('does not re-migrate current version', () => {
    const currentMeta = {
      id: 'test',
      name: 'World',
      seed: 42,
      createdAt: 0,
      lastPlayed: 0,
      version: CURRENT_SAVE_VERSION,
    };
    const migrated = migrateWorldMeta(currentMeta);
    expect(migrated.version).toBe(CURRENT_SAVE_VERSION);
  });

  it('CURRENT_SAVE_VERSION is a positive integer', () => {
    expect(CURRENT_SAVE_VERSION).toBeGreaterThan(0);
    expect(Number.isInteger(CURRENT_SAVE_VERSION)).toBe(true);
  });

  it('rejects future-version saves with a clear error', () => {
    const futureMeta = {
      id: 'test',
      name: 'World',
      seed: 42,
      createdAt: 0,
      lastPlayed: 0,
      version: CURRENT_SAVE_VERSION + 5,
    };
    expect(() => migrateWorldMeta(futureMeta)).toThrow(/newer than supported/);
  });
});
