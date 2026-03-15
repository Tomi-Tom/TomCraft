# Phase 1: Fondations manquantes — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add chests, furnaces, beds, stairs/slabs, and a sound system to complete the core survival loop.

**Architecture:** Each feature follows the existing ECS pattern. New block types are registered in `blockType.ts` + `blockRegistry.ts` + `textureAtlas.ts`. Container blocks (chest/furnace) store their inventory in a new `TileEntity` system alongside chunk data. UIs follow the `CraftingTableUI` pattern (overlay + slots + drag-drop). Stairs/slabs use the existing `customBlockGeometry` system.

**Tech Stack:** TypeScript, Three.js, Web Audio API, IndexedDB, Vite

---

## File Structure

### New files to create:

- `src/world/block/tileEntity.ts` — TileEntity data (chest contents, furnace state) per-block storage
- `src/ui/chestUI.ts` — Chest inventory UI (27 slots + player inventory)
- `src/ui/furnaceUI.ts` — Furnace UI (input/fuel/output + player inventory)
- `src/gameplay/systems/furnaceSystem.ts` — Tick-based smelting logic
- `src/gameplay/crafting/smeltingRecipes.ts` — Smelting recipe definitions
- `src/world/meshing/customBlockGeometry3.ts` — Stair/slab geometry definitions
- `src/audio/audioManager.ts` — Web Audio API manager
- `src/audio/sounds.ts` — Sound effect definitions and triggers
- `scripts/generate-sounds.js` — Procedural sound generation (if needed)

### Files to modify:

- `src/world/block/blockType.ts` — Add CHEST, FURNACE, BED, SLAB*\*, STAIRS*\* enums
- `src/world/block/blockRegistry.ts` — Register new blocks
- `src/render/textureAtlas.ts` — Add to BLOCK_ORDER
- `src/world/meshing/customBlockMesher.ts` — Add chest/furnace/stair/slab/bed geometry
- `src/gameplay/systems/blockInteraction.ts` — Right-click handlers for chest/furnace/bed
- `src/gameplay/crafting/recipeRegistry.ts` — Crafting recipes for new blocks
- `src/world/storage/worldStorage.ts` — TileEntity persistence
- `src/world/chunk/chunk.ts` — TileEntity storage in chunks
- `src/game.ts` — Wire up furnace system, chest/furnace UI events
- `src/main.ts` — Initialize UIs, audio
- `index.html` — Add chest/furnace/bed UI containers
- `scripts/generate-textures.js` — Add chest/furnace/bed/stair/slab textures

---

## Task 1: Block types & textures for all Phase 1 blocks

**Files:**

- Modify: `src/world/block/blockType.ts`
- Modify: `src/world/block/blockRegistry.ts`
- Modify: `src/render/textureAtlas.ts`
- Modify: `scripts/generate-textures.js`

- [ ] **Step 1:** Add new block type enums in `blockType.ts` after TORCH=84:
  - CHEST=85, FURNACE=86, FURNACE_LIT=87, BED_HEAD=88, BED_FOOT=89
  - SLAB_OAK=90, SLAB_STONE=91, SLAB_COBBLE=92
  - STAIRS_OAK=93, STAIRS_STONE=94, STAIRS_COBBLE=95

- [ ] **Step 2:** Register blocks in `blockRegistry.ts` with atlas indices 50-60

- [ ] **Step 3:** Add entries to `BLOCK_ORDER` in `textureAtlas.ts`

- [ ] **Step 4:** Add texture generation in `generate-textures.js`:
  - chest: wooden box with dark iron lock band
  - furnace: stone with dark opening on front
  - bed: red wool top, wood sides
  - slabs: half-height versions of oak/stone/cobble
  - stairs: step shape versions

- [ ] **Step 5:** Run `node scripts/generate-textures.js` and verify

- [ ] **Step 6:** Commit: "Add block types and textures for Phase 1 blocks"

---

## Task 2: TileEntity system for container blocks

**Files:**

- Create: `src/world/block/tileEntity.ts`
- Modify: `src/world/chunk/chunk.ts`
- Modify: `src/world/storage/worldStorage.ts`

- [ ] **Step 1:** Create `tileEntity.ts` with interfaces:

  ```typescript
  interface ChestData {
    items: (InventorySlot | null)[];
  }
  interface FurnaceData {
    input: InventorySlot | null;
    fuel: InventorySlot | null;
    output: InventorySlot | null;
    fuelTime: number;
    cookTime: number;
    maxFuelTime: number;
  }
  type TileData = ChestData | FurnaceData;
  ```

  Plus a module-level `Map<string, TileData>` keyed by `"worldX,worldY,worldZ"`.

- [ ] **Step 2:** Add get/set/remove functions and serialize/deserialize to JSON

- [ ] **Step 3:** Modify `worldStorage.ts`: add `tile_entities` object store, save/load tile entities per chunk

- [ ] **Step 4:** Wire into chunk save/load flow in `chunkLoader.ts`

- [ ] **Step 5:** On block break, remove associated tile entity and drop contents

- [ ] **Step 6:** Commit: "Add TileEntity system for container block state"

---

## Task 3: Chest block & UI

**Files:**

- Create: `src/ui/chestUI.ts`
- Modify: `src/gameplay/systems/blockInteraction.ts`
- Modify: `src/world/blockEvents.ts`
- Modify: `src/main.ts`
- Modify: `index.html`

- [ ] **Step 1:** Add chest HTML container in `index.html` (copy crafting table pattern):
  - `#screen-chest` overlay with `#chest-grid` (27 slots), `#chest-inv-storage`, `#chest-inv-hotbar`, `#chest-cursor`, `#chest-tooltip`

- [ ] **Step 2:** Create `chestUI.ts` following `craftingTableUI.ts` pattern:
  - 27-slot chest grid + 27-slot player storage + 9-slot hotbar
  - open(x,y,z): load chest data from tileEntity, display
  - close(): save back to tileEntity, return cursor items
  - Drag-and-drop between chest and player inventory

- [ ] **Step 3:** In `blockInteraction.ts`, add right-click handler:

  ```typescript
  if (clicked === BlockType.CHEST) bus.emit('OpenChest', { x: hit.x, y: hit.y, z: hit.z });
  ```

- [ ] **Step 4:** In `main.ts`, create ChestUI instance, listen for OpenChest event

- [ ] **Step 5:** Add chest crafting recipe: 8 Planks (ring) = 1 Chest

- [ ] **Step 6:** Handle block break: drop chest contents as items

- [ ] **Step 7:** Commit: "Add chest block with storage UI"

---

## Task 4: Furnace block & smelting system

**Files:**

- Create: `src/ui/furnaceUI.ts`
- Create: `src/gameplay/systems/furnaceSystem.ts`
- Create: `src/gameplay/crafting/smeltingRecipes.ts`
- Modify: `src/gameplay/systems/blockInteraction.ts`
- Modify: `src/gameplay/registerSystems.ts`
- Modify: `src/main.ts`
- Modify: `index.html`

- [ ] **Step 1:** Create `smeltingRecipes.ts`: map input BlockType → output BlockType + cook time

- [ ] **Step 2:** Create `furnaceSystem.ts`:
  - Each tick, find all active furnaces (with fuel+input)
  - Decrement fuel timer, increment cook timer
  - When cook complete: move input→output, consume 1 input
  - Emit event to update UI if open

- [ ] **Step 3:** Add furnace HTML in `index.html`:
  - `#screen-furnace` with `#furnace-input`, `#furnace-fuel`, `#furnace-output`, progress arrows

- [ ] **Step 4:** Create `furnaceUI.ts`:
  - 3 special slots (input/fuel/output) + player inventory
  - Progress bar display (cook progress, fuel remaining)
  - Live updates while open

- [ ] **Step 5:** Wire right-click handler and event listener

- [ ] **Step 6:** Add furnace crafting recipe: 8 Cobblestone (ring) = 1 Furnace

- [ ] **Step 7:** Remove smelting workaround recipes from `recipeRegistry.ts` (Iron Ore→Ingot etc.)

- [ ] **Step 8:** Commit: "Add furnace block with smelting system"

---

## Task 5: Bed block

**Files:**

- Modify: `src/gameplay/systems/blockInteraction.ts`
- Modify: `src/world/storage/worldStorage.ts` (PlayerState.spawnPoint)
- Modify: `src/gameSave.ts`
- Modify: `src/game.ts`

- [ ] **Step 1:** Add bed custom geometry (half-height block, 2 blocks long via BED_HEAD + BED_FOOT)

- [ ] **Step 2:** Place logic: placing bed places both head and foot blocks, rotation-aware

- [ ] **Step 3:** Break logic: breaking either half removes both

- [ ] **Step 4:** Right-click at night: skip to morning (set dayNight time to dawn), set spawn point

- [ ] **Step 5:** Add `spawnPoint` to PlayerState, use it in respawnPlayer() if set

- [ ] **Step 6:** Crafting recipe: 3 Wool (top row) + 3 Planks (bottom row) = 1 Bed

- [ ] **Step 7:** Commit: "Add bed block with respawn point and night skip"

---

## Task 6: Stairs & Slabs

**Files:**

- Create: `src/world/meshing/customBlockGeometry3.ts`
- Modify: `src/world/meshing/customBlockMesher.ts`
- Modify: `src/gameplay/systems/collisionSystem.ts` or physics

- [ ] **Step 1:** Define slab geometry in `customBlockGeometry3.ts`: half-height cube (Y 0→0.5)

- [ ] **Step 2:** Define stair geometry: L-shaped (bottom half full + top half front)

- [ ] **Step 3:** Add to `customBlockMesher.ts` with rotation support

- [ ] **Step 4:** Adjust collision for slabs (0.5 height AABB) and stairs (step-up behavior)

- [ ] **Step 5:** Add crafting recipes:
  - 3 blocks bottom row = 6 slabs
  - 6 blocks stair pattern = 4 stairs

- [ ] **Step 6:** Commit: "Add stairs and slabs with collision"

---

## Task 7: Sound system

**Files:**

- Create: `src/audio/audioManager.ts`
- Create: `src/audio/sounds.ts`
- Modify: `src/main.ts`
- Modify: `src/gameplay/systems/blockInteraction.ts`
- Modify: `src/gameplay/systems/playerMovementSystem.ts`

- [ ] **Step 1:** Create `audioManager.ts`:
  - Web Audio API AudioContext singleton
  - `playSound(name, volume, position?)` function
  - `setMasterVolume(v)` function
  - Procedural sound generation (noise bursts for dig, tonal for place)

- [ ] **Step 2:** Create `sounds.ts`:
  - Define sound triggers: `onBlockBreak(blockType)`, `onBlockPlace()`, `onStep(blockType)`, `onHit()`, `onDeath()`
  - Map block types to sound categories (stone, wood, grass, sand, glass)

- [ ] **Step 3:** Hook into block break/place events in `blockEvents.ts`

- [ ] **Step 4:** Hook step sounds into player movement (every ~0.5s while moving on ground)

- [ ] **Step 5:** Add volume controls to settings UI

- [ ] **Step 6:** Commit: "Add procedural sound system"

---

## Execution order

Tasks 1-2 are foundations needed by Tasks 3-4.
Tasks 5-7 are independent and can be parallelized.

Recommended: 1 → 2 → 3 → 4 → 5 → 6 → 7
