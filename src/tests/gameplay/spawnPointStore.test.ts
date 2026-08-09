/**
 * Phase 7.A — coverage for src/gameplay/systems/spawnPointStore.ts.
 *
 * The store is a tiny module-level holder used by the bed respawn flow.
 * Pin the four invariants any caller can rely on:
 *   - default is null (no bed slept on yet)
 *   - set then get round-trips the exact coords (no rounding/aliasing)
 *   - set replaces previous value (last write wins; not appended)
 *   - clear restores the null default
 *
 * Module state is shared, so each test resets via clearPlayerSpawnPoint().
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  getPlayerSpawnPoint,
  setPlayerSpawnPoint,
  clearPlayerSpawnPoint,
} from '../../gameplay/systems/spawnPointStore';

beforeEach(() => clearPlayerSpawnPoint());

describe('spawnPointStore defaults', () => {
  it('returns null when no spawn point has ever been set', () => {
    expect(getPlayerSpawnPoint()).toBeNull();
  });
});

describe('setPlayerSpawnPoint / getPlayerSpawnPoint round-trip', () => {
  it('returns the exact coords passed to set (positive)', () => {
    setPlayerSpawnPoint(10, 64, -5);
    expect(getPlayerSpawnPoint()).toEqual({ x: 10, y: 64, z: -5 });
  });

  it('preserves negative and zero coordinates verbatim', () => {
    setPlayerSpawnPoint(-128, 0, 0);
    expect(getPlayerSpawnPoint()).toEqual({ x: -128, y: 0, z: 0 });
  });

  it('preserves fractional coordinates without rounding', () => {
    setPlayerSpawnPoint(0.5, 65.1, -7.25);
    expect(getPlayerSpawnPoint()).toEqual({ x: 0.5, y: 65.1, z: -7.25 });
  });
});

describe('setPlayerSpawnPoint replaces previous value (last write wins)', () => {
  it('overwrites a prior spawn point rather than appending', () => {
    setPlayerSpawnPoint(1, 2, 3);
    setPlayerSpawnPoint(100, 200, 300);
    expect(getPlayerSpawnPoint()).toEqual({ x: 100, y: 200, z: 300 });
  });
});

describe('clearPlayerSpawnPoint resets to null', () => {
  it('drops a previously set spawn point back to null', () => {
    setPlayerSpawnPoint(7, 64, 7);
    clearPlayerSpawnPoint();
    expect(getPlayerSpawnPoint()).toBeNull();
  });

  it('is idempotent: clearing twice from null stays null and does not throw', () => {
    expect(() => {
      clearPlayerSpawnPoint();
      clearPlayerSpawnPoint();
    }).not.toThrow();
    expect(getPlayerSpawnPoint()).toBeNull();
  });
});
