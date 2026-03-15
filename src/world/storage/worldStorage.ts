import { Chunk } from '../chunk/chunk';
import { chunkKey } from '../chunk/chunkCoord';

const DB_NAME = 'TomCraftV2';
const DB_VERSION = 1;
const CHUNKS_STORE = 'chunks';
const WORLDS_STORE = 'worlds';

export interface WorldMeta {
  id: string;
  name: string;
  seed: number;
  createdAt: number;
  lastPlayed: number;
  gameMode?: 'survival' | 'creative';
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CHUNKS_STORE)) {
        db.createObjectStore(CHUNKS_STORE);
      }
      if (!db.objectStoreNames.contains(WORLDS_STORE)) {
        db.createObjectStore(WORLDS_STORE, { keyPath: 'id' });
      }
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

export async function saveChunk(worldId: string, chunk: Chunk): Promise<void> {
  const db = await openDB();
  const key = `${worldId}:${chunkKey(chunk.cx, chunk.cz)}`;
  await reqToPromise(tx(db, CHUNKS_STORE, 'readwrite').put(chunk.serialize(), key));
  db.close();
}

export async function loadChunk(worldId: string, cx: number, cz: number): Promise<Chunk | null> {
  const db = await openDB();
  const key = `${worldId}:${chunkKey(cx, cz)}`;
  const buf = await reqToPromise(tx(db, CHUNKS_STORE, 'readonly').get(key));
  db.close();
  if (!buf) return null;
  return Chunk.deserialize(cx, cz, buf as ArrayBuffer);
}

export async function saveWorldMeta(meta: WorldMeta): Promise<void> {
  const db = await openDB();
  await reqToPromise(tx(db, WORLDS_STORE, 'readwrite').put(meta));
  db.close();
}

export async function loadWorldMeta(id: string): Promise<WorldMeta | null> {
  const db = await openDB();
  const result = await reqToPromise(tx(db, WORLDS_STORE, 'readonly').get(id));
  db.close();
  return (result as WorldMeta) ?? null;
}

export async function listWorlds(): Promise<WorldMeta[]> {
  const db = await openDB();
  const result = await reqToPromise(tx(db, WORLDS_STORE, 'readonly').getAll());
  db.close();
  return result as WorldMeta[];
}

export async function deleteWorld(id: string): Promise<void> {
  const db = await openDB();
  const store = tx(db, CHUNKS_STORE, 'readwrite');
  const keys = await reqToPromise(store.getAllKeys());
  const prefix = `${id}:`;
  for (const key of keys) {
    if (String(key).startsWith(prefix)) {
      store.delete(key);
    }
  }
  await reqToPromise(tx(db, WORLDS_STORE, 'readwrite').delete(id));
  db.close();
}
