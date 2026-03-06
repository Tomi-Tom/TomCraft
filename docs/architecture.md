# Architecture

## Overview

TomCraft is a single-page browser application with no server component. All terrain generation, physics, and rendering runs client-side. The design separates concerns into four layers:

```
┌──────────────────────────────────────────────────────────────────────┐
│                             main.ts                                  │
│           Bootstrap · Game loop · Block interaction · HUD            │
└──────────┬──────────────────────┬───────────────────────────────────-┘
           │                      │
   ┌───────▼──────────┐  ┌────────▼──────────────────────────────────┐
   │    UI Layer      │  │              Engine Layer                  │
   │  menu.ts         │  │  world.ts · chunk.ts · storage.ts          │
   │  hotbar.ts       │  │  craftingRecipes.ts · itemEntity.ts        │
   │  inventory.ts    │  │  blockInteraction.ts                       │
   │  craftingTable.ts│  └─────────────────────┬─────────────────────┘
   └──────────────────┘                         │
                                       ┌────────▼─────────────────────┐
                                       │        Worker Layer           │
                                       │      chunkWorker.ts           │
                                       │  (separate JS bundle, no DOM) │
                                       └──────────────────────────────┘
                    ┌──────────────────────────────────────────────────┐
                    │               Render Layer                       │
                    │  renderer.ts · mesher.ts                         │
                    │  textureAtlas.ts · camera.ts · controls.ts       │
                    └──────────────────────────────────────────────────┘
```

---

## Module Boundaries

### Engine (`src/engine/`)

Pure logic — no Three.js, no DOM. Responsible for:

- The **voxel data model** (`Chunk`, `BlockType`, block property tables, coordinate math)
- The **world simulation** (`World`: load/unload chunks, block read/write)
- **Persistence** (`storage.ts`: IndexedDB read/write)
- **Noise utilities** (`noise.ts`: seeded PRNG, 2D/3D simplex wrappers)
- **Block interaction** (`blockInteraction.ts`: hold-to-break timing and progress)
- **Crafting recipes** (`craftingRecipes.ts`: shaped/shapeless matching for 2×2 and 3×3 grids)
- **Item entity simulation** (`itemEntity.ts`: drop physics, bobbing, pickup detection)

The `Mesher` (`mesher.ts`) sits in the engine layer because it only reads voxel data and returns plain typed arrays — it has no rendering dependency.

### Worker (`src/workers/`)

`chunkWorker.ts` runs in a dedicated Web Worker thread and intentionally imports **only** `simplex-noise`. No Three.js, no DOM, no shared state with the main thread.

Communication is via structured clone / transfer:

```
main thread                          worker
    │──── { cx, cz, seed } ────────────►│
    │                                   │  generateChunk()
    │◄─── { cx, cz, buffer: ArrayBuffer }│
    │     (zero-copy transferable)      │
```

### Render (`src/render/`)

Owns all Three.js objects. Reads from `World` and `Chunk` but never writes voxel data. Responsible for:

- Managing a `THREE.Scene` with a single `ShaderMaterial` shared by all chunk meshes
- Calling `buildChunkMesh()` on dirty chunks and uploading `BufferGeometry`
- DDA voxel raycasting for block targeting
- Camera and pointer-lock controls

### UI (`src/ui/`)

Manages HTML overlay elements only. No voxel reads. Communicates with `main.ts` via callbacks.

- `menu.ts` — main/pause/settings state machine
- `hotbar.ts` — slot selection, block name tooltip
- `inventory.ts` — full 27-slot storage + hotbar + 2×2 crafting + 3D player preview (`THREE.WebGLRenderer` on a dedicated `<canvas>`)
- `craftingTable.ts` — 3×3 crafting grid opened when the player right-clicks a Crafting Table block

---

## Data Flow

### Startup

```
boot()
  ├── openChunkDB()            → IDBDatabase
  ├── buildTextureAtlas()      → THREE.CanvasTexture
  └── startGame(seed, fov)
        ├── new World(seed)
        ├── new Camera(fov)
        ├── new Controls(camera, world)
        ├── new Renderer(canvas, world, atlas)
        └── new ChunkWorker()
```

### Per-Frame Game Loop

```
requestAnimationFrame(loop)
  ├── controls.update(dt)            — physics, AABB sweep, sprint/crouch, camera sync
  ├── world.update(playerX, playerZ) — request/unload chunks
  ├── renderer.raycast()             — DDA block targeting
  ├── blockInteraction.update(dt)    — break progress, place/interact on click
  │     └── on break: itemEntityManager.spawn()
  │     └── on right-click crafting table: craftingTableUI.open()
  ├── itemEntityManager.update(dt)   — drop physics, bobbing, pickup detection
  ├── renderer.setHighlight()        — wireframe + overlay
  ├── renderer.render(camera)        — frustum cull + mesh rebuild + draw
  └── updateHUD()                    — position, FPS, chunk counts
```

### Chunk Lifecycle

```
world.update()
  └── requestMissingChunks()
        └── onChunkRequested(chunk)          [callback in main.ts]
              ├── loadChunk(db) → ArrayBuffer  [hit: skip worker]
              └── worker.postMessage()         [miss: generate]

worker.onmessage
  └── world.registerChunk(Chunk.fromTransfer())
        └── chunk.isDirty = true
              └── renderer.render() → rebuildMesh()
```

---

## Key Design Decisions

### Why a Web Worker for generation?

Terrain generation uses multi-octave FBM noise over 16×16×64 = 16 384 voxels. On slow hardware this can take ~5 ms per chunk. Running it on the main thread would cause frame drops when the player moves into new territory. The worker keeps generation fully off-thread.

### Why greedy meshing?

A naive mesher emits 2 triangles per visible face. For a flat 16×16 surface that is 512 triangles. Greedy meshing merges that into a single quad (2 triangles), reducing vertex count by up to ~250× on flat terrain. This is critical for the GPU throughput of a browser WebGL app.

### Why a single ShaderMaterial for all chunks?

Three.js `draw calls = number of meshes`. Sharing one material means the GPU only needs to bind the shader and texture once per frame, regardless of how many chunks are visible. Each chunk's mesh is offset via `mesh.position` in world space.

### Why IndexedDB instead of localStorage?

`localStorage` is synchronous and string-only, capped at ~5 MB. IndexedDB is asynchronous, stores binary `ArrayBuffer`s directly, and has a much higher quota (~50% of free disk). A single chunk is 16 384 bytes; a typical loaded world is 81 chunks × 16 KB ≈ 1.3 MB, well within IndexedDB's capacity.

### Why `flipY = false` on the atlas texture?

Three.js normally flips textures on the Y axis to match WebGL's convention (V=0 at bottom). The atlas tile layout is computed in canvas coordinates (Y=0 at top). Setting `flipY = false` keeps the atlas in canvas order, so the shader's `offset = vec2(col, row) / 4.0` formula is correct without inversion.
