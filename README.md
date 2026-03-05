# TomCraft

> A Minecraft-inspired voxel game running entirely in the browser — no plugins, no downloads.

Built with **Three.js**, **TypeScript**, and **Vite**. Procedurally generated infinite terrain, greedy-meshed chunks, a texture atlas of hand-crafted pixel-art blocks, and persistent world edits via IndexedDB.

---

## Features

- **Infinite procedural terrain** — Two-scale FBM noise produces continents, hills, beaches, and snowy peaks
- **14 block types** — Grass, Dirt, Stone, Sand, Water, Wood, Leaves, Bedrock, Cobblestone, Gravel, Coal Ore, Iron Ore, Snow Grass, and Air
- **Ore generation** — Coal and iron veins embedded in stone via 3D noise
- **Greedy meshing** — Adjacent same-type faces are merged into large quads, drastically reducing draw calls
- **Texture atlas** — 4x4 grid of 16x16 SVG pixel-art tiles, sampled by a custom GLSL shader
- **First-person physics** — AABB collision, gravity, jumping, variable FOV and sensitivity
- **Hold-to-break** — Each block type has its own break time; bedrock is indestructible
- **Block placement** — Right-click to place the selected block; placement is blocked if it overlaps the player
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

| Action | Input |
|---|---|
| Move | `W` `A` `S` `D` |
| Look | Mouse |
| Jump | `Space` |
| Break block | Hold `Left Mouse Button` |
| Place block | `Right Mouse Button` |
| Select slot | `1`–`9` or `Mouse Wheel` |
| Pause / Menu | `Esc` (pointer unlock) |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Language | TypeScript 5 |
| 3D engine | Three.js r170 |
| Build tool | Vite 6 |
| Noise | simplex-noise 4 |
| Persistence | IndexedDB (browser-native) |
| Workers | Web Workers (Vite `?worker` syntax) |
| Tests | Vitest 2 |

---

## Project Structure

```
MineOnline/
├── public/
│   └── assets/textures/blocks/   # 16 SVG pixel-art tile textures
├── src/
│   ├── engine/
│   │   ├── chunk.ts              # Voxel grid, BlockType enum, coordinate helpers
│   │   ├── world.ts              # Chunk lifecycle, load/unload, block read/write
│   │   ├── mesher.ts             # Greedy mesher — produces MeshData for the renderer
│   │   ├── noise.ts              # Seeded PRNG and simplex noise wrappers
│   │   └── storage.ts            # IndexedDB persistence (saveChunk / loadChunk)
│   ├── render/
│   │   ├── renderer.ts           # Three.js scene, ShaderMaterial, raycasting
│   │   ├── textureAtlas.ts       # Loads SVG tiles into a 64x64 CanvasTexture
│   │   ├── camera.ts             # PerspectiveCamera wrapper (YXZ Euler order)
│   │   └── controls.ts           # First-person AABB physics + pointer lock
│   ├── ui/
│   │   ├── hotbar.ts             # Slot selection, colour previews, block name tooltip
│   │   └── menu.ts               # State machine: main / create-world / settings / pause
│   ├── workers/
│   │   └── chunkWorker.ts        # Off-thread terrain generation (no Three.js)
│   └── main.ts                   # Bootstrap, game loop, break mechanic, HUD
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

| Document | Contents |
|---|---|
| [Architecture](docs/architecture.md) | System overview, data-flow diagram, module boundaries |
| [Engine](docs/engine.md) | Chunk format, World lifecycle, terrain generation, persistence |
| [Rendering](docs/rendering.md) | Greedy mesher, texture atlas, GLSL shaders, frustum culling |
| [Gameplay](docs/gameplay.md) | Player physics, block interaction, hotbar, menu, HUD |

---

## License

MIT
