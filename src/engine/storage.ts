// ─── IndexedDB persistence ────────────────────────────────────────────────────
// Stores serialised chunk voxel buffers and world metadata.
// Chunk key format: "cx,cz". Value: ArrayBuffer (16 384 bytes).
// Meta key: 'current'. Value: WorldMeta object.

const DB_NAME    = 'TomCraft';
const DB_VERSION = 2;           // bumped to add world_meta store
const STORE      = 'chunks';
const META_STORE = 'world_meta';

export interface WorldMeta {
  seed:    number;
  name:    string;
  created: number; // timestamp ms
}

export function openChunkDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE))      db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE);
    };
    req.onsuccess = e => resolve((e.target as IDBOpenDBRequest).result);
    req.onerror   = () => reject(req.error);
  });
}

export function saveChunk(db: IDBDatabase, cx: number, cz: number, buffer: ArrayBuffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(buffer.slice(0), `${cx},${cz}`);
    tx.oncomplete = () => resolve();
    tx.onerror    = () => reject(tx.error);
  });
}

export function loadChunk(db: IDBDatabase, cx: number, cz: number): Promise<ArrayBuffer | null> {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(`${cx},${cz}`);
    req.onsuccess = () => resolve((req.result as ArrayBuffer) ?? null);
    req.onerror   = () => reject(req.error);
  });
}

export function saveWorldMeta(db: IDBDatabase, seed: number, name: string): Promise<void> {
  const meta: WorldMeta = { seed, name, created: Date.now() };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put(meta, 'current');
    tx.oncomplete = () => resolve();
    tx.onerror    = () => reject(tx.error);
  });
}

export function loadWorldMeta(db: IDBDatabase): Promise<WorldMeta | null> {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).get('current');
    req.onsuccess = () => resolve((req.result as WorldMeta) ?? null);
    req.onerror   = () => reject(req.error);
  });
}

/** Delete all saved chunks and world metadata. */
export function clearWorld(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE, META_STORE], 'readwrite');
    tx.objectStore(STORE).clear();
    tx.objectStore(META_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror    = () => reject(tx.error);
  });
}
