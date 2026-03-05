# Engine

The engine layer lives in `src/engine/`. It is deliberately free of Three.js and DOM dependencies — pure TypeScript logic over typed arrays.

---

## Chunk (`src/engine/chunk.ts`)

### Dimensions

| Constant | Value | Description |
|---|---|---|
| `CHUNK_WIDTH` | 16 | X axis |
| `CHUNK_DEPTH` | 16 | Z axis |
| `CHUNK_HEIGHT` | 64 | Y axis |
| `CHUNK_VOLUME` | 16 384 | Total voxels |

### Voxel Storage

Each chunk stores its blocks as a flat `Uint8Array` of `CHUNK_VOLUME` bytes.

**Index layout:**
```
i = x + z * CHUNK_WIDTH + y * (CHUNK_WIDTH * CHUNK_DEPTH)
```

X varies fastest (within a row), then Z (within a Y-slice), then Y. This makes horizontal XZ slices contiguous in memory, which is the hot access pattern of the greedy mesher scanning Y layers.

### Block Types

```ts
enum BlockType {
  AIR         = 0,
  GRASS       = 1,
  DIRT        = 2,
  STONE       = 3,
  SAND        = 4,
  WATER       = 5,
  WOOD        = 6,
  LEAVES      = 7,
  BEDROCK     = 8,
  COBBLESTONE = 9,
  GRAVEL      = 10,
  COAL_ORE    = 11,
  IRON_ORE    = 12,
  SNOW_GRASS  = 13,
}
```

Block properties (solidity, transparency) are stored in flat `Uint8Array` lookup tables (`BLOCK_SOLID`, `BLOCK_TRANSPARENT`) rather than per-block switch statements — one array access instead of branching.

### Coordinate Helpers

| Method | Description |
|---|---|
| `Chunk.index(x, y, z)` | Local coords → flat array index |
| `Chunk.inBounds(x, y, z)` | Bounds check using unsigned right-shift |
| `Chunk.worldToChunkCoords(wx, wz)` | World position → chunk grid coordinates |
| `Chunk.worldToLocal(wx, wy, wz)` | World position → local position inside chunk |

### Worker Transfer

Chunks generated in the worker are sent back as a plain object (`ChunkTransfer`) with the voxel buffer transferred (zero-copy):

```ts
interface ChunkTransfer {
  cx: number;
  cz: number;
  buffer: ArrayBuffer; // Uint8Array.buffer, 16 384 bytes
}
```

On the main thread, `Chunk.fromTransfer(t)` wraps the buffer in a new `Uint8Array` to reconstruct a `Chunk`.

---

## World (`src/engine/world.ts`)

`World` manages the set of active chunks around the player. It does **not** generate terrain and does **not** build meshes.

### Load Radius

```
LOAD_RADIUS  = 4   chunks  (active zone)
UNLOAD_BUFFER = 1  chunk   (hysteresis to prevent thrashing)
```

A chunk is loaded when it is within a 9×9 square centred on the player's chunk. It is unloaded when it moves beyond a 11×11 square. The buffer prevents rapid load/unload cycles when the player walks along a chunk boundary.

### Chunk Lifecycle

```
update(playerX, playerZ)           — called every frame
  ├── worldToChunk(playerX, playerZ)
  ├── unloadDistantChunks()        — evicts chunks beyond LOAD_RADIUS + UNLOAD_BUFFER
  └── requestMissingChunks()       — enqueues new requests, nearest-first
        └── onChunkRequested(chunk)  — callback wired in main.ts

registerChunk(chunk)               — called when worker delivers voxel data
  ├── moves chunk from pending → active
  ├── chunk.isDirty = true
  └── marks 4 neighbours dirty    — they may now have newly visible border faces
```

The `pending` set prevents duplicate generation requests while the worker is processing a chunk.

### Block Read / Write

```ts
world.getBlock(wx, wy, wz)  → BlockType
world.setBlock(wx, wy, wz, type)
world.isSolid(wx, wy, wz)   → boolean   (excludes WATER)
world.isTargetable(wx, wy, wz) → boolean (includes WATER)
```

`setBlock` automatically marks the 4 adjacent chunks dirty when the modified voxel sits on a chunk boundary, so their exposed faces are re-meshed.

---

## Terrain Generation (`src/workers/chunkWorker.ts`)

Generation runs entirely in a Web Worker with no DOM access.

### Surface Height

Each XZ column computes a surface height using two-scale FBM:

```
continental = fbm2D(wx/512, wz/512, 2 octaves) * 0.4   // large landmasses
detail      = fbm2D(wx/80,  wz/80,  4 octaves) * 0.6   // local variation
n           = continental + detail                        // ≈ [-1, 1]
surf        = round(14 + (n + 1) * 0.5 * 26)            // [14, 40]
```

### Column Fill Rules

Working bottom-up (`y = 0` to `CHUNK_HEIGHT - 1`):

| Condition | Block |
|---|---|
| `y == 0` | Bedrock |
| `y < surf - 3` and cave noise > 0.62 | Air (cave) |
| `y < 30` and coal noise > 0.76 | Coal Ore |
| `y < 20` and iron noise > 0.82 | Iron Ore |
| `y < surf - 3` (otherwise) | Stone |
| `y < surf` and `surf <= SEA_LEVEL + 1` | Gravel or Sand (underwater sub-surface) |
| `y < surf` (otherwise) | Dirt |
| `y == surf` and `surf <= SEA_LEVEL` | Sand (seabed / beach) |
| `y == surf` and `surf >= 34` | Snow Grass (snowy peaks) |
| `y == surf` (otherwise) | Grass |
| `y > surf` and `y <= SEA_LEVEL` | Water |
| `y > surf` and `y > SEA_LEVEL` | Air |

### Noise Offsets for Ores

Ore veins use offset coordinates to avoid sampling the same noise pattern as the cave system:

```ts
coal: noise3D(wx/5,  y/5  + 50,  wz/5)   // offset +50 on Y
iron: noise3D(wx/4,  y/4  + 100, wz/4)   // offset +100 on Y
```

### Seeded PRNG

A `mulberry32` function provides a deterministic PRNG from the world seed. The same seed always produces the same world.

---

## Persistence (`src/engine/storage.ts`)

Player edits are stored in **IndexedDB** under the database name `TomCraft`, object store `chunks`. Each key is a `"cx,cz"` string; each value is a raw `ArrayBuffer` (16 384 bytes = one serialised `Uint8Array`).

```ts
openChunkDB()                    → Promise<IDBDatabase>
saveChunk(db, cx, cz, buffer)    → Promise<void>
loadChunk(db, cx, cz)            → Promise<ArrayBuffer | null>
```

On load, `main.ts` tries `loadChunk` first; only if the chunk is absent does it fall back to procedural generation via the worker. This means only chunks the player has modified are stored — untouched chunks are always regenerated from the seed.
