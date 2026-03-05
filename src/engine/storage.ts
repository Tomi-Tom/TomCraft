// ─── IndexedDB persistence ────────────────────────────────────────────────────
// Stores serialised chunk voxel buffers so player modifications survive reloads.
// Key format: "cx,cz". Value: ArrayBuffer (16 384 bytes).

const DB_NAME    = 'TomCraft';
const DB_VERSION = 1;
const STORE      = 'chunks';

export function openChunkDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      (e.target as IDBOpenDBRequest).result.createObjectStore(STORE);
    };
    req.onsuccess = e => resolve((e.target as IDBOpenDBRequest).result);
    req.onerror   = ()  => reject(req.error);
  });
}

export function saveChunk(db: IDBDatabase, cx: number, cz: number, buffer: ArrayBuffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, 'readwrite');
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
