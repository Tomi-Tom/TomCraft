import type { WorldMeta } from './worldStorage';

export const CURRENT_SAVE_VERSION = 2;

export interface VersionedWorldMeta extends WorldMeta {
  version: number;
}

export function migrateWorldMeta(meta: Record<string, unknown>): VersionedWorldMeta {
  const version = (meta.version as number) ?? 0;
  if (version >= CURRENT_SAVE_VERSION) {
    return meta as unknown as VersionedWorldMeta;
  }
  // v0 → v1: add version field
  // v1 → v2: no-op (redstone block types appended to enum)
  return { ...meta, version: CURRENT_SAVE_VERSION } as unknown as VersionedWorldMeta;
}
