# Engine

The engine layer lives in `src/engine/`. It is deliberately free of Three.js and DOM dependencies — pure TypeScript logic over typed arrays.

---

## Chunk (`src/engine/chunk.ts`)

### Dimensions

| Constant       | Value  | Description  |
| -------------- | ------ | ------------ |
| `CHUNK_WIDTH`  | 16     | X axis       |
| `CHUNK_DEPTH`  | 16     | Z axis       |
| `CHUNK_HEIGHT` | 64     | Y axis       |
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
  AIR = 0,
  // Natural world blocks
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  SAND = 4,
  WATER = 5,
  WOOD = 6, // oak
  LEAVES = 7,
  BEDROCK = 8,
  COBBLESTONE = 9,
  GRAVEL = 10,
  COAL_ORE = 11,
  IRON_ORE = 12,
  SNOW_GRASS = 13,
  // Trees
  BIRCH_WOOD = 14,
  BIRCH_LEAVES = 15,
  SPRUCE_WOOD = 16,
  SPRUCE_LEAVES = 17,
  // Biome ground
  PODZOL = 18,
  CACTUS = 19,
  RED_SAND = 20,
  // Decorative cross-sprites (rendered as two crossed planes)
  TALL_GRASS = 21,
  ROSE = 22,
  DANDELION = 23,
  FERN = 24,
  POPPY = 25,
  // Craftable blocks
  OAK_PLANKS = 26,
  GLASS = 27,
  SANDSTONE = 28,
  STONE_BRICKS = 29,
  CRAFTING_TABLE = 30,
  // Tool items (inventory-only, never placed in the world)
  STICK = 31,
  WOODEN_PICKAXE = 32,
  WOODEN_AXE = 33,
  WOODEN_SWORD = 34,
  STONE_PICKAXE = 35,
  STONE_AXE = 36,
  STONE_SWORD = 37,
}
```

Block properties are stored in flat `Uint8Array` lookup tables rather than per-block switch statements:

| Table               | Meaning                                                        |
| ------------------- | -------------------------------------------------------------- |
| `BLOCK_SOLID`       | 1 = collidable and occludes adjacent faces                     |
| `BLOCK_TRANSPARENT` | 1 = face is not drawn against same type (leaves, water, glass) |
| `BLOCK_CROSS`       | 1 = rendered as two crossed planes (plants)                    |

Tool items (STICK … STONE_SWORD) have no properties set — they cannot be placed and are excluded from world rendering and collision.

### Coordinate Helpers

| Method                             | Description                                  |
| ---------------------------------- | -------------------------------------------- |
| `Chunk.index(x, y, z)`             | Local coords → flat array index              |
| `Chunk.inBounds(x, y, z)`          | Bounds check using unsigned right-shift      |
| `Chunk.worldToChunkCoords(wx, wz)` | World position → chunk grid coordinates      |
| `Chunk.worldToLocal(wx, wy, wz)`   | World position → local position inside chunk |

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

| Condition                              | Block                                   |
| -------------------------------------- | --------------------------------------- |
| `y == 0`                               | Bedrock                                 |
| `y < surf - 3` and cave noise > 0.62   | Air (cave)                              |
| `y < 30` and coal noise > 0.76         | Coal Ore                                |
| `y < 20` and iron noise > 0.82         | Iron Ore                                |
| `y < surf - 3` (otherwise)             | Stone                                   |
| `y < surf` and `surf <= SEA_LEVEL + 1` | Gravel or Sand (underwater sub-surface) |
| `y < surf` (otherwise)                 | Dirt                                    |
| `y == surf` and `surf <= SEA_LEVEL`    | Sand (seabed / beach)                   |
| `y == surf` and `surf >= 34`           | Snow Grass (snowy peaks)                |
| `y == surf` (otherwise)                | Grass                                   |
| `y > surf` and `y <= SEA_LEVEL`        | Water                                   |
| `y > surf` and `y > SEA_LEVEL`         | Air                                     |

### Noise Offsets for Ores

Ore veins use offset coordinates to avoid sampling the same noise pattern as the cave system:

```ts
coal: noise3D(wx / 5, y / 5 + 50, wz / 5); // offset +50 on Y
iron: noise3D(wx / 4, y / 4 + 100, wz / 4); // offset +100 on Y
```

### Seeded PRNG

A `mulberry32` function provides a deterministic PRNG from the world seed. The same seed always produces the same world.

---

## Crafting Recipes (`src/engine/craftingRecipes.ts`)

The crafting system supports two recipe grids (2×2 and 3×3) and two recipe kinds.

### Recipe Kinds

```ts
interface ShapedRecipe {
  kind: 'shaped';
  inputs: (BlockType | null)[];
  output: BlockType;
}
interface ShapelessRecipe {
  kind: 'shapeless';
  inputs: BlockType[];
  output: BlockType;
}
```

**Shaped** — `inputs` is a flat array matching the grid left-to-right, top-to-bottom. Every position (including `null` for empty) must match exactly.

**Shapeless** — only the multiset of non-null ingredients is compared; position is irrelevant.

### Public API

```ts
matchRecipe2x2(grid: (BlockType | null)[4]): BlockType | null
matchRecipe3x3(grid: (BlockType | null)[9]): BlockType | null
```

Both functions iterate their recipe table and return the first matching output, or `null` if no recipe matches. The match helper sorts both the grid items and recipe inputs before comparing, making shapeless matching order-independent.

---

## Item Entity Manager (`src/engine/itemEntity.ts`)

`ItemEntityManager` tracks all item drops in the scene and updates their physics, bobbing, rotation, and pickup detection each frame.

### Key Constants

| Constant        | Value       | Description                                |
| --------------- | ----------- | ------------------------------------------ |
| `GRAVITY`       | 18.0 m/s²   | Applied while airborne                     |
| `PICKUP_DELAY`  | 0.5 s       | Item is immune to pickup after spawn       |
| `ATTRACT_DIST`  | 2.5 blocks  | Distance at which item flies toward player |
| `PICKUP_DIST`   | 0.7 blocks  | Distance at which item is collected        |
| `ATTRACT_SPEED` | 8.0 m/s     | Max speed while attracted                  |
| `DESPAWN_TIME`  | 300 s       | Auto-removed after 5 minutes               |
| `BOB_HEIGHT`    | 0.08 blocks | Vertical oscillation amplitude             |
| `ROTATE_SPEED`  | 1.8 rad/s   | Continuous Y-axis rotation                 |
| `ITEM_SIZE`     | 0.25 blocks | Mesh bounding box size                     |

### `update(dt, playerPos, world, onPickup)`

Called once per frame. For each item:

1. Advance `age`; despawn if over limit.
2. If not landed: apply gravity, move, check ground block → land if solid below and falling.
3. If landed: advance bob phase, set Y position.
4. Rotate on Y axis.
5. If past pickup delay: check distance to player; attract if within `ATTRACT_DIST`; call `onPickup` if within `PICKUP_DIST` (removes item on success).

---

## Persistence (`src/engine/storage.ts`)

Player edits are stored in **IndexedDB** under the database name `TomCraft`, object store `chunks`. Each key is a `"cx,cz"` string; each value is a raw `ArrayBuffer` (16 384 bytes = one serialised `Uint8Array`).

```ts
openChunkDB()                    → Promise<IDBDatabase>
saveChunk(db, cx, cz, buffer)    → Promise<void>
loadChunk(db, cx, cz)            → Promise<ArrayBuffer | null>
```

On load, `main.ts` tries `loadChunk` first; only if the chunk is absent does it fall back to procedural generation via the worker. This means only chunks the player has modified are stored — untouched chunks are always regenerated from the seed.
