# TomCraft — Grand Improvement Plan (6 months)

**Date:** 2026-03-17
**Scope:** Performance, gameplay, technical quality, visuals, multiplayer
**Architecture:** Foundations-first approach — technical quality & perf before features

---

## Phase 1 — Technical Quality & Refactoring (Month 1)

### 1.1 Test Coverage (~2% → ~25%, reaching ~40% by end of Phase 2)

- **Unit tests (priority):** terrainGenerator, biomes, caves, ores, fluid simulation, crafting resolver, AI state machine, combat system, physics/collision
- **Integration tests:** mine → craft → place cycle, furnace smelting, inventory drag & drop (headless, no Three.js)
- **Snapshot tests:** chunk meshing output (verify greedy mesher vertex output)
- Mock Three.js only in render layer, never in gameplay/world
- Note: 40% is aggressive for month 1 alongside refactoring work — target 25% in Phase 1, reach 40% incrementally through Phase 2

### 1.2 Large File Refactoring

- `aiBehaviors.ts` (630 lines) → split by category: `behaviors/combat.ts`, `behaviors/passive.ts`, `behaviors/ecosystem.ts`, `behaviors/social.ts`
- `passiveMeshes.ts` (732 lines) → one file per mob family (bovines, poultry, aquatic)
- `accessoryBuilder.ts` (671 lines) → separate armor rendering, held-item rendering, enchantment glow
- `blockInteraction.ts` → complete the ongoing split (handlers file already in progress per git status)

### 1.3 Constants Centralization

- Extract all scattered magic numbers (spawn ranges, AI timers, break times, physics values) into config files in `gameplay/data/` and `core/utils/`
- Single location to tune gameplay

### 1.4 Block Update Scheduler

- Create `BlockUpdateScheduler` — priority queue of block updates (required for redstone, pistons, fluid perf)
- Replace current synchronous updates with scheduled ticks
- Configurable budget per tick (e.g., max 512 block updates/tick)
- Must handle cross-chunk-boundary updates (neighbor chunk lookup) — critical for redstone, rails, and pistons near chunk edges

### 1.5 Save Format Versioning

- Add a version field to the IndexedDB world metadata store
- New block types (rails, redstone wire, pistons, emerald ore, etc.) will extend the `BlockType` enum — ensure new enum values are appended (not inserted) to prevent save corruption
- Migration function that upgrades old saves when loading (version N → N+1)

---

## Phase 2 — Performance & Optimization (Month 1.5 - 2.5)

### 2.1 Chunk Loading & Meshing

- **Frustum-aware meshing priority** — Rendering frustum culling already exists (`frustumCulled = true` on chunk meshes). The real win is prioritizing _meshing jobs_ for in-frustum chunks over out-of-frustum ones (the architecture doc mentions priority 1/2 but this can be improved).
- **Distance-priority meshing** — Nearby chunks meshed first, distant ones in background
- **Chunk mesh caching** — Only re-mesh a chunk if a block changed (dirty flag)
- **Worker pool** — Scale from 1 Web Worker to 2-4 workers for parallel terrain generation

### 2.2 LOD (Level of Detail)

- **2 LOD levels:**
  - LOD 0 (0-64 blocks): full mesh with current greedy meshing
  - LOD 1 (64-192 blocks): simplified mesh — 2×2×2 voxel merging (each LOD block = 8 real blocks, dominant block type wins), no transparent blocks (flowers, grass), no custom geometry. This is the actual vertex count reduction — the current greedy mesher already skips hidden faces, so face filtering alone would barely help.
- **Smooth transition** — Fade-in/out between LOD levels to avoid popping
- Significantly increases render distance with moderate FPS impact

### 2.3 Render Optimization

- **Instanced rendering for mobs** — Same-type mobs share geometry, only transform matrix changes. Note: requires refactoring the mob mesh pipeline (`passiveMeshes.ts`, `hostileMeshes.ts`) to produce shared `BufferGeometry` per mob type instead of unique meshes per instance. This is a non-trivial refactor of the render system.
- **Spatial hashing for entities** — Replace linear entity loops with spatial grid (16x16 cells). Accelerates collision, AI, spawning.
- **Extended object pooling** — Pool `Vector3`, `Matrix4`, and particles to reduce GC pressure
- **Shader optimizations** — Reduce branches in terrain shader, pre-calculate UVs in vertex shader

### 2.4 Gameplay Optimization

- **AI throttling** — Mobs beyond 48 blocks enter "sleep" mode (no pathfinding, updates every 10 ticks instead of every tick)
- **Fluid simulation throttling** — Limit fluid propagation to N blocks/tick, prioritize fluids near player
- **Batch block events** — Group block updates from same tick into single re-mesh

---

## Phase 3 — Redstone & Mechanics (Month 2.5 - 4)

### 3.1 Redstone Core System

- **Redstone wire** — Placeable block on surfaces, visually connects to neighbors, transmits signal (strength 0-15, decrements by 1 per block)
- **Propagation graph** — Directed graph model instead of flood-fill. Each redstone component is a node, connections are edges. BFS propagation from sources.
- **Uses BlockUpdateScheduler from Phase 1** — Redstone updates go through priority queue with dedicated budget (256 redstone updates/tick max)
- **Tick ordering** — Redstone has its own sub-tick (2 redstone ticks = 1 game tick) for sequential circuits

### 3.2 Redstone Components (implementation order)

1. **Lever, button, pressure plate** — Signal sources (toggle, pulse, weight)
2. **Redstone torch** — Permanent source, turns off when powered (inverter)
3. **Repeater** — Configurable delay (1-4 ticks), prevents signal backflow
4. **Comparator** — Compares/subtracts two signals, reads container contents
5. **Piston & sticky piston** — Push/pull up to 12 blocks, meshing interaction (extension animation). Must clamp to `CHUNK_HEIGHT` (64) ceiling — push chain that would exceed world bounds must fail.
6. **Redstone lamp** — Light block activated by signal
7. **Dispenser / Dropper** — Ejects items, uses inventory
8. **TNT activatable by redstone** — Connect to existing tntSystem

### 3.3 Rails & Minecarts

- **Normal rail** — Placed on ground, auto-orients, handles curves and slopes. Rail orientation requires neighbor block lookups — must handle chunk-boundary rails via the same cross-chunk mechanism used by the BlockUpdateScheduler (Phase 1.4).
- **Powered rail** — Accelerates/brakes minecart based on redstone signal
- **Minecart entity** — New ECS entity, rail physics (friction, acceleration, slope gravity)
- **Minecart with chest** — Item transport, comparator can read contents

### 3.4 Redstone-Connected Doors & Trapdoors

- Connect existing doors (oak, birch, spruce) to redstone system
- Add **trapdoors** and **fence gates** activatable by signal
- **Iron door** — Opens only via redstone (not by click)

---

## Phase 4 — Villagers & Commerce (Month 4 - 4.5)

### 4.1 Villager Entity

- New mob type in existing ECS — uses current AI state machine with new behaviors
- **Professions** (6 at launch): farmer, blacksmith, butcher, librarian, fisherman, cleric
- **Auto-assignment** — Jobless villager adopts profession of nearest job site block
- **Profession-based appearance** — Mesh/texture variant per profession
- **Scheduling** — Day cycle: work at station → wander → socialize → return home → sleep. Uses existing dayNightSystem.

### 4.2 Trading System

- **Trade UI** — New interface: offer list left, exchange slots center, result right. Consistent with existing UI style.
- **Per-profession offers** — Each profession has 3-6 trades (e.g., farmer buys wheat → sells bread)
- **Currency: emeralds** — New block/item type, findable in structure chests and mineable (rare, mountain biome)
- **Merchant levels** (1-5) — More trading unlocks better offers
- **Stock refresh** — Trades have limited stock, recharged when villager works at station

### 4.3 Living Villages

- **Populate pre-generated villages** — The terrain generator already places village structures (`structureBlueprintsVillage.ts`). Instead of a purely emergent model, spawn villagers inside pre-generated village houses at world generation time. Each house with a bed gets 1 villager; profession assigned by nearest job site block (crafting table, furnace, etc.).
- **Village detection** — Village = cluster of beds + villagers within 48-block radius. Works with both pre-generated and player-built villages.
- **Reproduction** — If more beds than villagers and enough food, villagers reproduce (child villager that grows up)
- **Iron Golem** — Auto-spawns when village has 10+ villagers and 20+ beds. Neutral mob defending village.
- **Raids** (stretch goal) — Hostile mob wave attacks village if player has "bad omen" effect. Loot rewards.

### 4.4 Improved Pathfinding

- **A\* pathfinding** — Replace current random wander with real pathfinding for villagers
- **3D-aware navigation grid** — Per-chunk grid that handles vertical navigation: one-block step-ups (stairs, slabs, single-block ledges), jumping gaps, and swimming. Each cell stores walkability + height, with multi-layer support for caves/overhangs. Updated on block change.
- **Reusable** — Other mobs (zombies chasing villagers, farm animals) can also use it

---

## Phase 5 — Visual & Audio Improvements (Month 4.5 - 5)

### 5.1 Ambient Occlusion

- **Per-vertex AO** — Calculate occlusion during meshing (4 samples per vertex, based on neighbor blocks). Cheap, classic Minecraft look.
- **SSAO alternative** — Screen-space post-processing pass. More expensive, better quality.
- **Toggle in settingsUI** — Player chooses: off / vertex AO / SSAO

### 5.2 Improved Water

- **Dedicated semi-transparent mesh** — Separate render pass for water. Note: `chunkMeshManager.ts` already has a `water: THREE.Mesh | null` per chunk with a separate `waterMaterial` — build on this existing infrastructure.
- **Transparent sorting** — Water faces must render back-to-front relative to camera for correct alpha blending. Use `depthWrite: false` on water material and sort water chunks by camera distance. For multiple water surfaces at different depths in the same chunk, sort water faces within the chunk or use OIT (order-independent transparency) if perf allows.
- **Water shader** — Animated UV distortion (ripples), blue tint by depth, basic sky reflection via simplified environment map
- **Underwater effect** — Camera underwater: close blue fog, tinted overlay, bubble particles

### 5.3 Improved Lighting

- **Block light propagation** — BFS light propagation system (similar to redstone). Each block has light level 0-15, torches emit 14, light decrements by 1 per block. Light levels stored per-block in chunk data.
- **Mesher integration** — The greedy mesher must be modified to sample the light grid during meshing and bake per-vertex light values into vertex colors/attributes. This is a significant coupling change — the current mesher bakes directional shading as flat grayscale multipliers; the new system must sample neighbor light levels for each vertex. Budget ~1 week for mesher integration alone.
- **Smooth lighting** — Interpolate light between neighbor blocks instead of flat shading per face. Integrated in vertex shader via the baked per-vertex light attribute.
- **Replaces current 32 pooled point lights system** — More performant and realistic. Keep old system functional until new system is feature-complete, then remove.

### 5.4 Audio Enrichment

- **Ambient music** — Long procedural tracks (drones + simple melodies via Web Audio oscillators), triggered randomly with pauses
- **Biome-specific sounds** — Wind in mountains, birds in forest, sand in desert
- **Surface footstep sounds** — Grass, stone, wood, sand, snow, gravel (6 variants). Detect block under player feet.
- **Mob sounds** — Idle, hurt, ambient sounds per mob family

---

## Phase 6 — P2P Multiplayer (Month 5 - 6)

### 6.1 Network Architecture

- **WebRTC DataChannel** — Peer-to-peer, no dedicated server. Host generates session code (via small signaling server or copy-paste SDP offer/answer).
- **Host = authoritative** — World runs on host. Guests send inputs, host validates and broadcasts state.
- **Limit: 2-4 players** — Reasonable bandwidth for P2P

### 6.2 Synchronization

- **Delta state sync** — Host only sends what changed since last tick (modified blocks, entity positions, inventory)
- **Seed-based chunk generation** — Since terrain is deterministically generated from a seed, guests regenerate terrain locally using the shared seed (no network transfer for unmodified chunks). Only player-modified chunks (blocks placed/broken) are synced from host as delta patches. This is critical for P2P bandwidth — streaming raw chunks would be ~1.3MB for initial load radius alone.
- **Input prediction** — Guest applies own movements locally immediately, host corrects if divergence. Reduces perceived latency.
- **Entity interpolation** — Other players/mobs positions interpolated between network updates (50ms interval) for smooth movement

### 6.3 Multiplayer Gameplay

- **Player entities** — Each connected player is an ECS entity with own inventory, health, position. Existing `playerModelBuilder` mesh reused.
- **Shared world** — Single world, persisted on host via existing worldStorage
- **Basic chat** — Text overlay at bottom of screen, send via Enter
- **Nametags** — Floating name above each remote player

### 6.4 Connection UI

- **"Multiplayer" screen** in main menu — "Host Game" (generates code) / "Join Game" (paste code)
- **Minimal signaling** — Option 1: manual SDP copy-paste (zero infrastructure). Option 2: small free signaling server (e.g., PeerJS cloud).
- **Lobby** — Host sees who is connected, can start the game

---

## Phase 7 — Polish & Finalization (Month 6)

### 7.1 Gameplay Polish

- **Achievements** — System persisted in IndexedDB (first night survived, first diamond, first trade, first redstone circuit...). In-game toast notification.
- **Item tooltips** — On hover: name, durability, enchantments, damage/protection. Styled popup consistent with existing UI.
- **Feedback particles** — More juice: heart particles on mob reproduction, stars on enchantment, smoke on furnace, sparks on anvil
- **Improved death screen** — Show death cause ("Killed by Zombie", "Fatal fall"), lost items

### 7.2 UX & Accessibility

- **Customizable keybindings** — UI in settings to rebind all keys (currently hardcoded)
- **First-play tutorial** — Contextual overlay for first 5 minutes: "WASD to move", "Left click to mine", "E for inventory". Disables permanently after.
- **Loading screen** — Progress bar during world generation
- **Auto-save indicator** — Small icon when world saves
- **Real pause** — In solo, world freezes completely (mobs, fluids, redstone). Disabled in multiplayer.

### 7.3 Final Test Coverage

- **Target: 60%+ coverage** — Complete Phase 1 tests with new systems (redstone, villagers, network)
- **Redstone tests** — Verify signal propagation, repeater delays, piston push limits, combinatorial circuits
- **Network tests** — Mock WebRTC DataChannel, verify delta sync, input prediction, reconnection
- **E2E smoke test** — Playwright headless test: launch game, generate world, mine block, open inventory, craft item. Verify no crash.

### 7.4 Final Performance Audit

- **Profiling session** — Chrome DevTools Performance, identify remaining bottlenecks
- **Memory leak hunt** — Verify unloaded chunks properly free meshes/textures
- **Bundle size audit** — Tree-shaking, verify Three.js partial imports. Target: under 1.5MB gzipped.

---

## Timeline Summary

| Phase | Content                         | Period          |
| ----- | ------------------------------- | --------------- |
| 1     | Technical quality & refactoring | Month 1         |
| 2     | Performance & optimization      | Month 1.5 - 2.5 |
| 3     | Redstone & mechanics            | Month 2.5 - 4   |
| 4     | Villagers & commerce            | Month 4 - 4.5   |
| 5     | Visual & audio improvements     | Month 4.5 - 5   |
| 6     | P2P Multiplayer                 | Month 5 - 6.5   |
| 7     | Polish & finalization           | Month 6.5 - 7   |

Note: Total timeline extends to ~7 months. Multiplayer is complex enough to warrant 1.5 months, and polish should not be squeezed into the same month. If 6 months is a hard constraint, Phase 7 can be reduced to essentials (keybindings, loading screen, E2E smoke test) and the rest deferred.

## Key Dependencies

- Phase 1.5 (save versioning) must be done before any new BlockType enum values are added (Phases 3-5)
- Phase 1.4 (BlockUpdateScheduler) must handle cross-chunk updates — required by Phase 3 (redstone, rails, pistons)
- Phase 3 (redstone) depends on Phase 1.4 (BlockUpdateScheduler) and Phase 2.4 (batch block events)
- Phase 4.3 (living villages) depends on existing `structureBlueprintsVillage.ts` — villagers spawn in pre-generated villages
- Phase 4.4 (pathfinding) must be built first within Phase 4 — villager scheduling depends on it
- Phase 5.3 (lighting) requires mesher modifications — keep old point light system until new system is complete
- Phase 6 (multiplayer) benefits from all prior optimization work; seed-based generation avoids chunk streaming
- Phase 7 (polish) is a catch-all that depends on everything else being functional

## Known Risks

- **Redstone complexity creep** — Redstone interactions are notoriously subtle (quasi-connectivity, BUD switches). Scope to the listed components only; do not attempt Minecraft-perfect redstone behavior.
- **Multiplayer scope** — P2P multiplayer for a voxel game is a large undertaking even in minimal form. WebRTC NAT traversal can be unreliable. Have the manual SDP fallback ready.
- **Mesher refactoring risk** — Phase 5.3 (lighting) and Phase 2.2 (LOD) both modify the greedy mesher. Plan these changes carefully to avoid conflicts. LOD mesher should be a separate code path, not modifications to the existing mesher.
- **Save compatibility** — Every phase that adds new block types must go through the versioning system (Phase 1.5). Test save/load with old worlds after each phase.
