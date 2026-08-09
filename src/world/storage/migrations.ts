/**
 * @file migrations.ts
 * @description Save data format version constant and forward-compatible WorldMeta record migration
 * @author Tomi-Tom
 */

import type { WorldMeta } from './worldStorage';

/**
 * Save *data format* version, stored on every WorldMeta record.
 *
 * Distinct from `DB_VERSION` in ./worldStorage.ts which versions the
 * IndexedDB schema (set of object stores). This one tracks the format of the
 * data inside stores — bump it when an enum gets reassigned, a chunk codec
 * changes, etc., and add a migration branch below.
 *
 * History:
 *   v0 → v1: add `version` field on WorldMeta records
 *   v1 → v2: redstone block types appended to BlockType enum (append-only,
 *            no transformation needed)
 *
 * Future bumps that reassign existing enum values must transform the
 * `blocks`/`light`/`meta` ArrayBuffers, not just rewrite the meta record.
 */
export const CURRENT_SAVE_VERSION = 2;

export interface VersionedWorldMeta extends WorldMeta {
  version: number;
}

export function migrateWorldMeta(meta: Record<string, unknown>): VersionedWorldMeta {
  const version = (meta.version as number) ?? 0;
  if (version > CURRENT_SAVE_VERSION) {
    // Forward compat: a save written by a newer client. Refuse rather than
    // silently downgrade — calling code should surface a "Save too recent"
    // message to the user.
    throw new Error(
      `Save data version ${version} is newer than supported (${CURRENT_SAVE_VERSION}). Update the game.`,
    );
  }
  if (version >= CURRENT_SAVE_VERSION) {
    return meta as unknown as VersionedWorldMeta;
  }
  // v0 → v1: just attach the version field (no format change)
  // v1 → v2: no-op (redstone block IDs appended to enum, no reassignment)
  return { ...meta, version: CURRENT_SAVE_VERSION } as unknown as VersionedWorldMeta;
}
