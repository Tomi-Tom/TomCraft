# TomCraft

> A Minecraft-inspired voxel game running entirely in the browser — no plugins, no downloads.

Built with **Three.js**, **TypeScript**, and **Vite**. Procedurally generated infinite terrain, greedy-meshed chunks, a texture atlas of hand-crafted pixel-art blocks, and persistent world edits via IndexedDB.

---

## Features

- **Infinite procedural terrain** — Two-scale FBM noise produces continents, hills, beaches, and snowy peaks
- **Multiple biomes** — Plains, beaches, deserts (red sand), taiga (spruce), birch forests, and snowy peaks each with their own tree and ground types
- **25 world block types** — Grass, Dirt, Stone, Sand, Water, Oak Wood, Oak Leaves, Bedrock, Cobblestone, Gravel, Coal Ore, Iron Ore, Snow Grass, Birch Wood, Birch Leaves, Spruce Wood, Spruce Leaves, Podzol, Cactus, Red Sand, and 5 decorative cross-sprite plants (Tall Grass, Rose, Dandelion, Fern, Poppy)
- **5 craftable block types** — Oak Planks, Glass, Sandstone, Stone Bricks, Crafting Table
- **7 craftable tool items** — Stick, Wooden Pickaxe / Axe / Sword, Stone Pickaxe / Axe / Sword
- **Ore generation** — Coal and iron veins embedded in stone via 3D noise
- **Greedy meshing** — Adjacent same-type faces are merged into large quads, drastically reducing draw calls
- **Texture atlas** — Grid of 16×16 PNG pixel-art tiles, sampled by a custom GLSL shader
- **First-person physics** — AABB collision, gravity, jumping, variable FOV and sensitivity
- **Sprint & crouch** — Double-tap W to sprint (8 m/s, +12° FOV); hold Shift to crouch (2.2 m/s, reduced hitbox)
- **Hold-to-break** — Each block type has its own break time; bedrock is indestructible
- **Block placement** — Right-click to place the selected block; placement is blocked if it overlaps the player
- **Item drops** — Broken blocks spawn a bobbing, rotating item entity that flies toward the player and is auto-collected
- **Inventory** — Full 27-slot storage + 9-slot hotbar; open with `E`; drag items with left-click, tooltip on hover; animated 3D player preview
- **2×2 crafting** — Personal crafting grid in the inventory screen (planks, sticks, simple blocks)
- **Crafting Table** — Place and right-click to open a 3×3 crafting grid; supports all tool recipes
- **Persistent worlds** — All player edits are saved to IndexedDB and restored on next load
- **Frustum culling** — Only chunks inside the camera frustum are rebuilt per frame
- **Atmospheric fog** — Linear fog fades distant chunks into the sky colour
- **HUD** — Real-time position, chunk coordinates, loaded/pending chunk count, and FPS counter
- **Hotbar** — 9 slots, scrollable with the mouse wheel or keys 1–9, with block name tooltip
- **Settings** — World seed, FOV, mouse sensitivity, and UI scale

---

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org) >= 18
- [pnpm](https://pnpm.io) (recommended) — or npm / yarn

### Install & Run

```bash
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Build for Production

```bash
pnpm build
pnpm preview
```

### Tests

```bash
pnpm test          # run all tests once
pnpm test:watch    # watch mode
pnpm coverage      # coverage report
```

---

## Controls

| Action                            | Input                    |
| --------------------------------- | ------------------------ |
| Move                              | `W` `A` `S` `D`          |
| Sprint                            | Double-tap `W`           |
| Crouch                            | `Shift`                  |
| Look                              | Mouse                    |
| Jump                              | `Space`                  |
| Break block                       | Hold `Left Mouse Button` |
| Place block / Open crafting table | `Right Mouse Button`     |
| Open / close inventory            | `E`                      |
| Select slot                       | `1`–`9` or `Mouse Wheel` |
| Pause / Menu                      | `Esc` (pointer unlock)   |

---

## Tech Stack

| Layer       | Technology                          |
| ----------- | ----------------------------------- |
| Language    | TypeScript 5                        |
| 3D engine   | Three.js r170                       |
| Build tool  | Vite 6                              |
| Noise       | simplex-noise 4                     |
| Persistence | IndexedDB (browser-native)          |
| Workers     | Web Workers (Vite `?worker` syntax) |
| Tests       | Vitest 2                            |

---

## Project Structure

```
TomCraft/
├── public/
│   └── assets/textures/blocks/   # PNG pixel-art tile textures
├── src/
│   ├── engine/
│   │   ├── chunk.ts              # Voxel grid, BlockType enum, property tables
│   │   ├── world.ts              # Chunk lifecycle, load/unload, block read/write
│   │   ├── mesher.ts             # Greedy mesher — produces MeshData for the renderer
│   │   ├── noise.ts              # Seeded PRNG and simplex noise wrappers
│   │   ├── storage.ts            # IndexedDB persistence (saveChunk / loadChunk)
│   │   ├── craftingRecipes.ts    # Shaped & shapeless recipes for 2×2 and 3×3 grids
│   │   ├── itemEntity.ts         # Item drop physics, bobbing, pickup detection
│   │   └── blockInteraction.ts   # Hold-to-break logic and break times
│   ├── render/
│   │   ├── renderer.ts           # Three.js scene, ShaderMaterial, raycasting
│   │   ├── textureAtlas.ts       # Loads PNG tiles into a CanvasTexture
│   │   ├── camera.ts             # PerspectiveCamera wrapper (YXZ Euler order)
│   │   └── controls.ts           # First-person AABB physics + pointer lock
│   ├── ui/
│   │   ├── hotbar.ts             # Slot selection, block name tooltip
│   │   ├── inventory.ts          # Full inventory screen, 2×2 crafting, player preview
│   │   ├── craftingTable.ts      # 3×3 crafting table UI
│   │   └── menu.ts               # State machine: main / create-world / settings / pause
│   ├── workers/
│   │   └── chunkWorker.ts        # Off-thread terrain generation (no Three.js)
│   └── main.ts                   # Bootstrap, game loop, block interaction, HUD
├── docs/                         # Detailed documentation
│   ├── architecture.md
│   ├── engine.md
│   ├── rendering.md
│   └── gameplay.md
├── index.html
├── vite.config.ts
├── tsconfig.json
└── package.json
```

---

## Documentation

| Document                             | Contents                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| [Architecture](docs/architecture.md) | System overview, data-flow diagram, module boundaries                                                |
| [Engine](docs/engine.md)             | Chunk format, World lifecycle, terrain generation, crafting recipes, item entities, persistence      |
| [Rendering](docs/rendering.md)       | Greedy mesher, texture atlas, GLSL shaders, frustum culling                                          |
| [Gameplay](docs/gameplay.md)         | Player physics, sprint/crouch, block interaction, inventory, crafting, item drops, hotbar, menu, HUD |

---

## License

MIT
