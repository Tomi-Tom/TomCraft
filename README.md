<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-5.9-blue?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Three.js-r170-black?logo=threedotjs&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/Vite-6-purple?logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Tests-126_passing-brightgreen" alt="Tests">
</p>

<h1 align="center">TOMCRAFT</h1>

<p align="center">
  <b>A voxel sandbox game running entirely in the browser</b><br>
  <i>No plugins. No downloads. Just cubes.</i>
</p>

---

## What is TomCraft?

TomCraft is a **Minecraft-inspired browser game** built from scratch with Three.js, TypeScript, and Vite. It features procedurally generated infinite worlds, a steampunk-themed UI, and a complete survival experience — all running in your browser tab.

```
pnpm install && pnpm dev
```

Open [http://localhost:5173](http://localhost:5173) and start playing.

---

## Features

### World Generation

- **Infinite procedural terrain** with FBM noise, continental scale + detail layers
- **9 biomes** — Plains, Forest, Birch Forest, Taiga, Snow, Desert, Mesa, Mountain, Beach
- **Rivers** — Meandering paths with variable depth, smooth bank transitions
- **Rare lava lakes** — Stone-rimmed pools of lava on the surface
- **Ore veins** — Coal, Iron, Gold, Diamond embedded in stone via 3D noise
- **Caves & ravines** — Underground exploration with dressed cave floors

### Structures

- **Villages** — 7x7 houses with 2nd floors, blacksmith, marketplace stalls
- **Cabins** — Interior furnishing, fenced gardens, chimneys
- **Watchtowers** — 12-block tall, multiple platforms, connected walkways
- **Desert Temples** — Interior columns, underground treasure rooms
- **Lighthouses** — 3-block glass ring, spiral ladder, lantern beacon
- **Witch Huts** — Spruce hut on stilts with cauldron
- **Ruined Portals** — Obsidian frames with missing blocks (rare)
- **Bridges** — Oak plank deck with fence rails over terrain

### Blocks & Items

- **50+ block types** — Terrain, ores, wood variants, stone, decoratives
- **3 door types** — Oak, Birch, Spruce — thin slab geometry, open/close with right-click
- **Torches** — Craftable light source with warm glow
- **Lanterns** — Small centered box geometry, emits light
- **Fences** — Thin post geometry
- **Ladders** — Place against walls, climb up/down
- **20 tools** — Pickaxe, Axe, Shovel, Sword in 5 materials (Wood, Stone, Iron, Gold, Diamond)
- **5 crafting materials** — Stick, Coal, Iron Ingot, Gold Ingot, Diamond

### Gameplay

- **Survival & Creative modes**
- **Full inventory** — 27 storage + 9 hotbar slots, drag & drop
- **2x2 and 3x3 crafting** — Personal grid + Crafting Table
- **Combat** — Hit mobs, they flash red, tools deal damage
- **Health & hunger** — Hearts + food bar, natural regeneration
- **Death screen** — Red overlay, respawn or return to menu
- **Fall damage** — Watch your step
- **Sprint & crouch** — Double-tap W / hold Shift

### Mobs & AI

- **20+ mob species** — Cows, pigs, sheep, chickens, wolves, bears, foxes, zombies, skeletons, creepers, spiders, bees, fish, turtles, and more
- **Personality system** — Social, lazy, curious, timid, aggressive traits
- **Predator-prey ecosystem** — Wolves hunt sheep, foxes hunt chickens, bears fish
- **Pack behavior** — Wolves flank, foxes stealth approach, snakes ambush
- **Curiosity** — Passive mobs may approach you instead of fleeing
- **Hunger & fatigue** — Mobs eat, sleep, and get tired

### Rendering

- **Greedy meshing** — Merged faces for fewer draw calls
- **Custom block geometry** — Thin doors, inset cactus, small lanterns, fence posts
- **Post-processing** — God rays from sun, warm lighting
- **Day/night cycle** — Long day/night plateaus, short dawn/dusk transitions
- **Dynamic shadows** — 2048 PCFSoft shadow maps
- **Block light emission** — 32 pooled point lights for torches, lanterns, lava
- **Atmospheric fog** — Adapts to render distance automatically
- **3000 stars** — Random distribution with varied sizes and twinkle
- **Weather** — Rain, thunder, lightning flashes
- **Ambient effects** — Wind streaks, dust motes, fireflies at night

### UI & Menu

- **Steampunk theme** — Brass accents, VT323 font, gear animations
- **Animated title** — Up to 200px with pulsing splash text
- **Floating particles** — 250 brass particles in menu background
- **Multi-save system** — Create multiple worlds, play/delete individually
- **Settings** — Render distance, FOV, sensitivity, graphics, audio, controls
- **Death screen** — Red overlay with respawn/quit buttons
- **Hotbar redesign** — Dark panel, brass glow on active slot

### Persistence

- **Auto-save** — Chunks, player position, inventory, health, hunger, game time
- **Full restore** — Continue exactly where you left off
- **IndexedDB** — Browser-native, no server needed
- **Block metadata** — Per-block rotation for doors

---

## Controls

| Action             | Input                            |
| ------------------ | -------------------------------- |
| Move               | `W` `A` `S` `D`                  |
| Sprint             | Double-tap `W`                   |
| Crouch             | `Shift`                          |
| Jump               | `Space`                          |
| Look               | Mouse                            |
| Break block        | Hold `Left Click`                |
| Place / Interact   | `Right Click`                    |
| Open inventory     | `E`                              |
| Select hotbar slot | `1`-`9` or `Scroll`              |
| Toggle 3rd person  | `0` or `V`                       |
| Climb ladder       | `W`/`Space` up, `S`/`Shift` down |
| Pause              | `Esc`                            |

---

## Tech Stack

| Layer     | Technology                      |
| --------- | ------------------------------- |
| Language  | TypeScript 5.9                  |
| 3D Engine | Three.js r170                   |
| Build     | Vite 6                          |
| Noise     | simplex-noise 4                 |
| Storage   | IndexedDB                       |
| Workers   | Web Workers                     |
| Tests     | Vitest 2 (126 tests)            |
| Shaders   | Custom GLSL (terrain, god rays) |

---

## Quick Start

```bash
# Install dependencies
pnpm install

# Development server
pnpm dev

# Build for production
pnpm build && pnpm preview

# Run tests
pnpm test
```

---

## Architecture Highlights

- **ECS (Entity Component System)** — Entities with composable components and systems
- **Chunk-based world** — 16x16x64 voxel chunks with greedy meshing
- **Web Worker terrain gen** — Off-thread chunk generation
- **Custom shader pipeline** — Terrain material with atlas lookup, AO, shadows, point lights, fog
- **Block metadata system** — Per-block rotation stored in separate Uint8Array
- **Fluid simulation** — Water/lava spreading with level-based flow
- **Custom block mesher** — Non-cube geometry for doors, fences, torches, cacti, ladders, lanterns

---

<p align="center">
  <i>Built with cubes and caffeine.</i>
</p>
