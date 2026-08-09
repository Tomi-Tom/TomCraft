/**
 * @file worldStorage.ts
 * @description IndexedDB persistence for chunks, fluids, tile entities, world meta and player state
 * @author Tomi-Tom
 */

import { Chunk } from '../chunk/chunk';
import { chunkKeyDim } from '../chunk/chunkCoord';
import { DimensionId } from '../dimension/dimensionId';
import type { InventorySlot } from '../../gameplay/components/inventory';
import { migrateWorldMeta, CURRENT_SAVE_VERSION } from './migrations';

const DB_NAME = 'TomCraftV2';

/**
 * IndexedDB *schema* version. Bump and add a migration in `onupgradeneeded`
 * whenever the set of object stores changes. This is INDEPENDENT from
 * `CURRENT_SAVE_VERSION` (in ./migrations.ts) which versions the *contents*
 * of saved records.
 *
 * Schema history:
 *   v1: chunks + worlds (initial)
 *   v2: + players
 *   v3: + fluids
 *   v4: + meta + tiles (current)
 */
const DB_VERSION = 4;

const CHUNKS_STORE = 'chunks';
const WORLDS_STORE = 'worlds';
const PLAYER_STORE = 'players';
const FLUID_STORE = 'fluids';
const META_STORE = 'meta';
const TILE_STORE = 'tiles';

export interface WorldMeta {
  id: string;
  name: string;
  seed: number;
  createdAt: number;
  lastPlayed: number;
  gameMode?: 'survival' | 'creative';
  version?: number;
}

export interface PlayerState {
  worldId: string;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  inventory: Array<InventorySlot | null>;
  health: number;
  food: number;
  saturation: number;
  gameTime: number;
  spawnPoint?: { x: number; y: number; z: number };
  /** Dimension courante du joueur. Defaults to Overworld for legacy saves. */
  dimension?: DimensionId;
  spawnDimension?: DimensionId;
  armor?: {
    helmet: InventorySlot | null;
    chestplate: InventorySlot | null;
    leggings: InventorySlot | null;
    boots: InventorySlot | null;
  };
  xp?: number;
  level?: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CHUNKS_STORE)) db.createObjectStore(CHUNKS_STORE);
      if (!db.objectStoreNames.contains(WORLDS_STORE))
        db.createObjectStore(WORLDS_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(PLAYER_STORE)) db.createObjectStore(PLAYER_STORE);
      if (!db.objectStoreNames.contains(FLUID_STORE)) db.createObjectStore(FLUID_STORE);
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE);
      if (!db.objectStoreNames.contains(TILE_STORE)) db.createObjectStore(TILE_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db: IDBDatabase, store: string, mode: IDBTransactionMode): IDBObjectStore {
  return db.transaction(store, mode).objectStore(store);
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveChunk(
  worldId: string,
  chunk: Chunk,
  tileJson?: string,
  dimension: DimensionId = DimensionId.OVERWORLD,
): Promise<void> {
  const db = await openDB();
  const key = `${worldId}:${chunkKeyDim(dimension, chunk.cx, chunk.cz)}`;
  const stores = [CHUNKS_STORE, FLUID_STORE, META_STORE, TILE_STORE];
  const t = db.transaction(stores, 'readwrite');
  t.objectStore(CHUNKS_STORE).put(chunk.serialize(), key);
  t.objectStore(FLUID_STORE).put(chunk.serializeLight(), key);
  t.objectStore(META_STORE).put(chunk.serializeMeta(), key);
  if (tileJson) t.objectStore(TILE_STORE).put(tileJson, key);
  await txComplete(t);
  db.close();
}

function txComplete(t: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

export async function saveAllChunks(
  worldId: string,
  chunks: Iterable<Chunk>,
  getTileJson?: (cx: number, cz: number) => string | undefined,
  dimensionFor?: (chunk: Chunk) => DimensionId,
): Promise<void> {
  const db = await openDB();
  const t = db.transaction([CHUNKS_STORE, FLUID_STORE, META_STORE, TILE_STORE], 'readwrite');
  const bs = t.objectStore(CHUNKS_STORE);
  const fs = t.objectStore(FLUID_STORE);
  const ms = t.objectStore(META_STORE);
  const ts = t.objectStore(TILE_STORE);
  for (const chunk of chunks) {
    const dimension = dimensionFor ? dimensionFor(chunk) : DimensionId.OVERWORLD;
    const key = `${worldId}:${chunkKeyDim(dimension, chunk.cx, chunk.cz)}`;
    bs.put(chunk.serialize(), key);
    fs.put(chunk.serializeLight(), key);
    ms.put(chunk.serializeMeta(), key);
    const tj = getTileJson?.(chunk.cx, chunk.cz);
    if (tj) ts.put(tj, key);
  }
  await txComplete(t);
  db.close();
}

export interface LoadedChunk {
  chunk: Chunk;
  tileJson?: string;
}

export async function loadChunk(
  worldId: string,
  cx: number,
  cz: number,
  dimension: DimensionId = DimensionId.OVERWORLD,
): Promise<LoadedChunk | null> {
  const db = await openDB();
  const key = `${worldId}:${chunkKeyDim(dimension, cx, cz)}`;
  const t = db.transaction([CHUNKS_STORE, FLUID_STORE, META_STORE, TILE_STORE], 'readonly');
  const buf = await reqToPromise(t.objectStore(CHUNKS_STORE).get(key));
  const fluidBuf = await reqToPromise(t.objectStore(FLUID_STORE).get(key));
  const metaBuf = await reqToPromise(t.objectStore(META_STORE).get(key));
  const tileJson = await reqToPromise(t.objectStore(TILE_STORE).get(key));
  db.close();
  if (!buf) return null;
  const chunk = Chunk.deserialize(
    cx,
    cz,
    buf as ArrayBuffer,
    fluidBuf as ArrayBuffer | undefined,
    metaBuf as ArrayBuffer | undefined,
  );
  return { chunk, tileJson: tileJson as string | undefined };
}

export async function saveWorldMeta(meta: WorldMeta): Promise<void> {
  const db = await openDB();
  await reqToPromise(
    tx(db, WORLDS_STORE, 'readwrite').put({ ...meta, version: CURRENT_SAVE_VERSION }),
  );
  db.close();
}

export async function loadWorldMeta(id: string): Promise<WorldMeta | null> {
  const db = await openDB();
  const result = await reqToPromise(tx(db, WORLDS_STORE, 'readonly').get(id));
  db.close();
  if (!result) return null;
  return migrateWorldMeta(result as Record<string, unknown>);
}

export async function listWorlds(): Promise<WorldMeta[]> {
  const db = await openDB();
  const result = await reqToPromise(tx(db, WORLDS_STORE, 'readonly').getAll());
  db.close();
  return result as WorldMeta[];
}

export async function savePlayerState(state: PlayerState): Promise<void> {
  const db = await openDB();
  await reqToPromise(tx(db, PLAYER_STORE, 'readwrite').put(state, state.worldId));
  db.close();
}

export async function loadPlayerState(worldId: string): Promise<PlayerState | null> {
  const db = await openDB();
  const result = await reqToPromise(tx(db, PLAYER_STORE, 'readonly').get(worldId));
  db.close();
  return (result as PlayerState) ?? null;
}

export async function deleteWorld(id: string): Promise<void> {
  const db = await openDB();
  const store = tx(db, CHUNKS_STORE, 'readwrite');
  const keys = await reqToPromise(store.getAllKeys());
  const prefix = `${id}:`;
  for (const key of keys) {
    if (String(key).startsWith(prefix)) store.delete(key);
  }
  await deleteFluidData(db, prefix);
  await deleteStoreByPrefix(db, META_STORE, prefix);
  await reqToPromise(tx(db, WORLDS_STORE, 'readwrite').delete(id));
  await reqToPromise(tx(db, PLAYER_STORE, 'readwrite').delete(id));
  db.close();
}

async function deleteFluidData(db: IDBDatabase, prefix: string): Promise<void> {
  await deleteStoreByPrefix(db, FLUID_STORE, prefix);
}

async function deleteStoreByPrefix(
  db: IDBDatabase,
  storeName: string,
  prefix: string,
): Promise<void> {
  const store = tx(db, storeName, 'readwrite');
  const keys = await reqToPromise(store.getAllKeys());
  for (const key of keys) {
    if (String(key).startsWith(prefix)) store.delete(key);
  }
}
