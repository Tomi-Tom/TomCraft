# TomCraft Full Rewrite — Design Spec

**Date:** 2026-03-14
**Priority Order:** Code Quality → Performance → Visual Polish
**Approach:** Full rewrite from scratch, using existing code as reference only. Clean break — no migration of saved worlds.

---

## 1. Project Structure

Aggressive modularity: ~150-200 lines max per file. Organized by domain.

```
src/
├── core/                         # Framework-agnostic foundations
│   ├── ecs/
│   │   ├── world.ts              # ECS World (entity create/destroy, component storage)
│   │   ├── entity.ts             # Entity type (just an ID + generation)
│   │   ├── component.ts          # Component registry & storage (Map-based)
│   │   ├── system.ts             # System interface & scheduler
│   │   └── query.ts              # Query builder (select entities by component sets)
│   ├── math/
│   │   ├── vector3.ts            # Vec3 (no Three.js dependency)
│   │   ├── aabb.ts               # Axis-aligned bounding box
│   │   └── noise.ts              # Seeded FBM simplex wrapper
│   ├── events/
│   │   └── eventBus.ts           # Typed pub/sub event system
│   └── utils/
│       ├── pool.ts               # Object pool (reusable allocations)
│       └── constants.ts          # Global constants (chunk size, tick rate, etc.)
│
├── world/                        # Voxel world domain
│   ├── block/
│   │   ├── blockType.ts          # BlockType enum
│   │   ├── blockRegistry.ts      # Block properties (hardness, transparency, drops)
│   │   └── blockFace.ts          # Face enum & normals
│   ├── chunk/
│   │   ├── chunk.ts              # Chunk data (Uint8Array voxel grid)
│   │   ├── chunkManager.ts       # Load/unload lifecycle, dirty tracking
│   │   └── chunkCoord.ts         # Chunk coordinate helpers
│   ├── generation/
│   │   ├── terrainGenerator.ts   # Main terrain pipeline
│   │   ├── biome.ts              # Biome definitions & selection
│   │   ├── oreGenerator.ts       # Ore vein placement
│   │   ├── treeGenerator.ts      # Tree structure templates
│   │   ├── caveGenerator.ts      # 3D noise cave carving
│   │   └── decorationGenerator.ts # Grass, flowers, cacti
│   ├── meshing/
│   │   ├── greedyMesher.ts       # Greedy meshing algorithm
│   │   ├── crossMesher.ts        # Plant/cross-sprite geometry
│   │   └── meshBuilder.ts        # Buffer assembly (positions, normals, UVs)
│   ├── storage/
│   │   └── worldStorage.ts       # IndexedDB persistence
│   └── workers/
│       └── chunkWorker.ts        # Off-thread terrain generation
│
├── gameplay/                     # Game mechanics via ECS components & systems
│   ├── components/
│   │   ├── transform.ts          # Position, rotation
│   │   ├── velocity.ts           # Linear velocity
│   │   ├── collider.ts           # AABB collider shape
│   │   ├── health.ts             # HP, damage, death
│   │   ├── inventory.ts          # Slot-based item storage
│   │   ├── aiState.ts            # AI state machine (idle/wander/chase/attack)
│   │   ├── playerTag.ts          # Marks the player entity
│   │   ├── mobTag.ts             # Mob type identifier
│   │   └── itemDrop.ts           # Dropped item data
│   ├── systems/
│   │   ├── physicsSystem.ts      # Gravity, velocity integration
│   │   ├── collisionSystem.ts    # AABB sweep & resolve
│   │   ├── inputSystem.ts        # Keyboard/mouse → player intent
│   │   ├── playerMovement.ts     # Sprint/crouch/jump from input
│   │   ├── blockInteraction.ts   # Breaking/placing blocks
│   │   ├── aiSystem.ts           # Mob AI state transitions
│   │   ├── combatSystem.ts       # Damage, knockback, death
│   │   ├── itemPickupSystem.ts   # Collect nearby drops
│   │   ├── spawnSystem.ts        # Mob spawning rules
│   │   └── dayNightSystem.ts     # Time of day progression
│   └── crafting/
│       ├── recipe.ts             # Recipe type definitions
│       ├── recipeRegistry.ts     # All recipes
│       └── craftingResolver.ts   # Grid → recipe matching
│
├── render/                       # Three.js rendering (isolated from game logic)
│   ├── renderer.ts               # WebGLRenderer setup, render loop
│   ├── sceneManager.ts           # World scene + sky scene management
│   ├── camera.ts                 # PerspectiveCamera + FPS controls
│   ├── chunkMeshManager.ts       # BufferGeometry lifecycle for chunks
│   ├── textureAtlas.ts           # Atlas assembly
│   ├── shaders/
│   │   ├── terrain.vert.glsl     # Terrain vertex shader
│   │   ├── terrain.frag.glsl     # Terrain fragment shader (AO, lighting, fog)
│   │   └── terrainMaterial.ts    # ShaderMaterial wrapper
│   ├── sky/
│   │   ├── skyRenderer.ts        # Sun, moon, stars, clouds
│   │   └── skyColors.ts          # Time-based color interpolation
│   ├── effects/
│   │   ├── particles.ts          # GPU particle system
│   │   └── blockHighlight.ts     # Selection wireframe + crack overlay
│   └── systems/
│       ├── renderSystem.ts       # Syncs ECS transforms → Three.js objects
│       └── mobRenderSystem.ts    # Mob mesh creation & animation
│
├── ui/                           # DOM-based UI
│   ├── menu.ts                   # Main menu state machine
│   ├── hud.ts                    # In-game HUD (position, FPS, health)
│   ├── hotbar.ts                 # Hotbar selection
│   ├── inventoryUI.ts            # Inventory panel + 2x2 crafting
│   ├── craftingTableUI.ts        # 3x3 crafting grid
│   └── pauseMenu.ts             # Pause screen
│
├── audio/
│   ├── audioManager.ts           # AudioContext lifecycle
│   ├── soundBank.ts              # Sound buffer registry
│   └── soundPlayer.ts            # Positional/ambient playback
│
├── game.ts                       # Game class — bootstraps ECS, registers systems, runs loop
└── main.ts                       # Entry point — creates Game, wires to DOM
```

### Layer Dependencies (strict)

- `core/` → zero external dependencies (no Three.js, no DOM)
- `world/` → depends on `core/` only
- `gameplay/` → depends on `core/` and `world/`
- `render/` → depends on `core/`, `world/`, `gameplay/`, and Three.js
- `ui/` → depends on `core/`, `gameplay/`, and DOM
- `audio/` → depends on `core/` and Web Audio API
- `game.ts` → wires all layers together (registers render systems via factory functions to avoid importing Three.js directly)
- `main.ts` → DOM + Game only

### Build Tooling
- Continue using Vite 6 with `vite-plugin-glsl` for GLSL shader imports
- Worker bundling via Vite `?worker` syntax (existing pattern)
- Target: ES2022

### Key Constants
- **Chunk size:** 16 x 16 x 64 (width x depth x height)
- **Block data:** `Uint8Array` (256 block type limit — sufficient for current scope)
- **Light data:** Separate `Uint8Array` per chunk for light levels (sunlight + block-light combined into one byte: high nibble = sun, low nibble = block). Propagated via BFS flood-fill on block place/remove.

### Water Behavior
Water is visual-only for this iteration (no flow/spreading mechanics). UV scrolling and vertex displacement create the illusion of flow. A `waterFlowSystem` can be added later.

### Chunk-to-Renderer Data Flow
`chunkManager` emits events via EventBus (e.g., `ChunkMeshed { cx, cz, buffers }`) — never references the render layer directly. `chunkMeshManager` subscribes to these events to upload geometry to the GPU.

---

## 2. ECS Architecture

### Entities
Plain numeric IDs with a generation counter for safe reuse.

### Components
Pure data objects, no methods. Stored in `Map<Entity, T>` keyed by entity ID (simple Map-based storage — entity counts will be <1000, no need for archetype/sparse-set complexity).

**Core components:**
- `Transform` — { x, y, z, rx, ry, rz }
- `Velocity` — { dx, dy, dz }
- `Collider` — { width, height, depth }
- `Health` — { current, max }
- `Inventory` — { slots: ItemStack[], size: number }
- `AIState` — { state: 'idle' | 'wander' | 'chase' | 'attack', target?: Entity, timer: number }
- `PlayerTag` — {} (empty marker)
- `MobTag` — { type: MobType }
- `ItemDrop` — { blockType: BlockType, count: number }

### Systems
Functions executed every tick in a fixed order:

1. `InputSystem` — reads keyboard/mouse → sets player intent
2. `BlockInteraction` — breaking/placing blocks (runs early so new blocks exist for collision)
3. `AISystem` — updates mob state machines
4. `PlayerMovement` — converts intent → velocity
5. `PhysicsSystem` — applies gravity, integrates velocity
6. `CollisionSystem` — AABB sweep, resolves penetrations
7. `CombatSystem` — processes attacks, applies damage
8. `ItemPickupSystem` — checks proximity, transfers to inventory
9. `SpawnSystem` — spawns/despawns mobs based on rules
10. `DayNightSystem` — advances time
11. `RenderSystem` — syncs ECS data → Three.js scene objects
12. `MobRenderSystem` — updates mob meshes & animations

### Queries
Select entities by required component sets:
```ts
world.query([Transform, Velocity, Collider]) // all moving collidables
world.query([Transform, AIState, MobTag])    // all mobs with AI
world.query([Transform, PlayerTag])          // the player
```

### Events
Typed EventBus for cross-system communication:
- `BlockBroken { position, blockType, tool }`
- `EntityDamaged { entity, amount, source }`
- `ItemCollected { entity, itemStack }`
- `EntityDied { entity }`
- `ChunkLoaded { cx, cz }`
- `DayPhaseChanged { phase: 'day' | 'dusk' | 'night' | 'dawn' }`

---

## 3. Performance Architecture

### Chunk System
- Configurable render distance (LOD-ready structure for future expansion)
- Spiral loading order — nearest chunks first
- Double-buffered meshing — worker builds, main thread uploads
- Chunk geometry recycling — reuse BufferGeometry instead of dispose/recreate

### Meshing
- Worker pool — `navigator.hardwareConcurrency` workers
- Transferable ArrayBuffer — zero-copy to main thread
- Chunk-level dirty tracking — remesh entire dirty chunks (not face-level; greedy meshing requires full visibility data)

### Rendering
- Instanced rendering for mobs and item drops (InstancedMesh, one draw call per type)
- Tight frustum culling at chunk level
- Single shared ShaderMaterial for all terrain
- GPU particles via point sprites (no CPU physics for particles)

### Memory
- Object pooling for Vec3, AABB, event objects
- Typed arrays (Float32Array/Uint8Array) for component storage where possible
- LRU eviction for sound buffers

### Game Loop
- Fixed timestep: 60 Hz physics tick decoupled from render framerate
- Frame budget: max N ms per frame for meshing/loading, defer rest
- requestAnimationFrame with delta clamping (prevent spiral-of-death on tab switch)
- Interpolation alpha for smooth rendering between physics ticks

---

## 4. Shader & Visual Polish

### Terrain Shader
- **Per-vertex Ambient Occlusion** — baked during meshing, darkens corners/edges between blocks
- **Smooth lighting** — interpolated light values across faces (no harsh block-face boundaries)
- **Exponential height fog** — thicker near ground, thinner above. Replaces current linear fog

### Water
- Animated UV scrolling for flow effect
- Depth-based opacity (more opaque the deeper you look)
- Vertex displacement for surface wobble

### Sky
- Hemisphere gradient dome (zenith → horizon)
- Sun/moon glow halos (additive blending)
- Scrolling noise-based clouds (replaces static sprites)

### Post-Processing (toggleable)
- Vignette — subtle screen edge darkening
- Color grading — warm sunset tones, cool night tones

### Particles
- Block break particles — colored quads scatter on break
- Footstep dust — small puff on sand/dirt
- Designed for extensibility (torch flicker, weather, etc. can be added later)

### Explicitly NOT included (YAGNI)
- No bloom, no SSR, no volumetric lighting
- No PBR materials
- These can be added in future iterations if needed

---

## 5. Quality Gates & Tooling

### ESLint (strict rules)
- Max file length: 200 lines
- Max function length: 30 lines
- No `any` type
- Explicit return types on exported functions
- No circular dependencies

### Pre-commit Hooks (Husky + lint-staged)
- ESLint + Prettier on staged files
- Type-check (`tsc --noEmit`)
- Run affected tests

### Testing (critical paths only)
Modules with tests:
- ECS core (world, queries, component storage)
- Chunk data operations
- Greedy mesher output
- Physics/collision resolution
- Crafting recipe matching
- Terrain generation determinism (same seed = same output)

Modules without tests:
- UI, rendering, audio, menu state

### Coverage
- 80% target on tested modules
- No enforced global minimum
- CI-ready Vitest config with coverage reporting

---

## 6. Game Loop & Entry Point

### Fixed Timestep Loop
```
Each frame:
  1. Accumulate delta time
  2. While accumulated >= TICK_RATE (1/60s):
     → Run all gameplay systems in order
     → Increment tick counter
  3. Calculate interpolation alpha (leftover / TICK_RATE)
  4. Run render systems with interpolation
  5. Update UI/HUD
```

### Game class
- Creates ECS World
- Registers all components and systems
- Initializes renderer, audio, UI
- Owns game loop (start/stop/pause)
- Handles state transitions (menu → loading → playing → paused)

### main.ts
- DOM setup
- Creates Game instance
- Wires menu callbacks
- Nothing else

### Separation
- Game has no knowledge of DOM or Three.js — it ticks systems
- Renderer subscribes to ECS state and draws
- UI reads ECS state and updates DOM

---

## 7. Assets

All existing assets are kept as-is:
- `public/assets/textures/blocks/` — 32 PNG block textures (16x16)
- `public/assets/sounds/` — 45+ WAV audio files

No new assets required for the rewrite. Visual improvements come from shader math, not new textures.

---

## 8. Scalability Notes

The architecture is designed to scale up:
- New block types: add to `blockType.ts` + `blockRegistry.ts`
- New mobs: create component data + register in spawn system
- New shaders: add .glsl files + material wrappers in `render/shaders/`
- New systems: register in Game with execution order
- Post-processing chain: add passes in renderer
- Multiplayer (future): ECS naturally separates state from rendering
