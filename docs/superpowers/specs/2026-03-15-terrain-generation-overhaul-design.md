# Terrain Generation Overhaul — Design Spec

## Problem Statement

The current terrain generation has several issues:

1. Trees are cut off at chunk boundaries (`setV()` silently drops out-of-bounds blocks)
2. Abrupt height transitions between biomes (no interpolation of height parameters)
3. No rivers, mountains, or generated structures

## Goals

- Fix tree truncation at chunk edges
- Smooth terrain transitions via biome blending
- Add a MOUNTAIN biome
- Add procedural rivers
- Add diverse structures across all biomes (simple to complex)
- Add underground dungeons

---

## 1. Pending Decorations System

### Purpose

Allow trees and structures to write blocks into neighboring chunks that haven't been generated yet.

### Design

- New module: `src/world/generation/pendingDecorations.ts`
- Global `Map<string, PendingBlock[]>` keyed by `"cx,cz"`
- `PendingBlock = { localX, localY, localZ, blockType }`
- New function `setVGlobal(voxels, cx, cz, lx, ly, lz, type)` in `pendingDecorations.ts`:
  - If `(lx, ly, lz)` is within chunk bounds → write directly to voxels
  - If out of bounds → compute target chunk key `(cx + Math.floor(lx/16), cz + Math.floor(lz/16))` and store as pending
- Tree generators and structure generators call `setVGlobal()` instead of `setV()`
- Original `setV()` in `helpers.ts` remains unchanged (used for terrain fill where overflow is not needed)

### Retroactive Patching

When a chunk finishes generation and pending blocks were written for already-generated neighbors:

1. After `generateTerrain()` completes, check `pendingDecorations` map for entries targeting chunks that were already generated (tracked via a `Set<string>` of generated chunk keys, also module-level in worker)
2. If found, the worker sends a `patch` message back to the main thread: `{ type: 'patch', cx, cz, blocks: PendingBlock[] }`
3. Main thread applies the patch blocks to the existing chunk's voxel data (only replacing AIR) and triggers a re-mesh of that chunk
4. This ensures tree canopies and structures are complete regardless of chunk generation order

### Pipeline Placement

`applyPendingDecorations()` runs **after** `fillVoxels()` (pass 2) and **before** `carveCaves()` (pass 3). This way pending blocks from neighbors are applied on top of solid terrain, not overwritten by it.

### Constraints

- The map and generated-chunks set live in the worker scope (module-level) — single worker instance confirmed
- Pending blocks only replace AIR blocks to avoid corrupting terrain
- Pending blocks are cleared from the map once applied

---

## 2. Biome Blending & Terrain Smoothing

### Purpose

Eliminate abrupt height jumps at biome borders.

### Design

- In `computeColumns()`, for each (wx, wz) column:
  1. Sample biomes in a 9x9 grid centered on the column (step = 1 block, radius = 4)
  2. Collect the `heightBase` and `heightRange` from each sample
  3. Compute weighted average (all weights equal = box filter)
  4. Use blended `heightBase` and `heightRange` for surface height calculation
- The biome used for surface block type and tree/flora selection remains the center sample (no blending of block types)

### Performance

- 81 biome samples per column × 256 columns × 2 noise lookups each = ~41,472 extra noise samples per chunk
- Acceptable in worker thread; each sample is 2 fast raw noise lookups

---

## 3. Mountain Biome

### Classification

- Add a new noise layer: `continentalNoise` (seed + 5) sampled at `wx / 900, wz / 900`
- When `continentalNoise > 0.45`, the biome is overridden to MOUNTAIN regardless of temperature/humidity
- This creates large, rare mountain ranges

### Parameters

| Parameter         | Value       |
| ----------------- | ----------- |
| heightBase        | 28          |
| heightRange       | 22          |
| surface (Y <= 40) | GRASS_BLOCK |
| surface (Y > 40)  | STONE       |
| surface (Y > 48)  | SNOW_BLOCK  |
| subsurface        | STONE       |
| treeChance        | 0.01        |
| treeType          | SPRUCE      |
| flora             | false       |

### Height Ceiling Considerations

- Max surface height: 28 + 22 = 50 (clamped to CHUNK_HEIGHT - 4 = 60)
- Leaves 14+ blocks of headroom for trees (spruce up to 10) and structures
- Snow line at Y>48 gives a ~2-block snow cap band at peaks

---

## 4. River Generation

### Noise Configuration

- New noise: `riverNoise` (seed + 4), sampled at `wx / 800, wz / 800`, 3 octaves
- Width modulator: `riverWidthNoise` (seed + 6), sampled at `wx / 200, wz / 200`

### River Detection

For each column (wx, wz):

```
riverValue = |riverNoise.fbm2D(wx/800, wz/800, 3, 0.5)|
widthMod = (riverWidthNoise.raw2D(wx/200, wz/200) * 0.5 + 0.5)
threshold = 0.015 + widthMod * 0.015  // range: 0.015-0.030
isRiver = riverValue < threshold
```

### Carving Behavior

- River bed: carved down to `SEA_LEVEL - 2` (Y=16)
- Filled with water up to `SEA_LEVEL` (Y=18)
- River bed blocks: SAND (70%) or GRAVEL (30%) based on noise
- In DESERT biome: dry river bed (no water fill, just sand depression)
- In MESA biome: dry canyon (no water, red sand bed)
- Mountain fade-out: river carving depth is multiplied by `clamp((40 - surfaceHeight) / 5, 0, 1)`. Rivers smoothly fade between Y=35 and Y=40 instead of a hard cutoff.

### Berges (Banks)

- Columns within 2 blocks of a river column (detected by slightly wider threshold check) get SAND surface regardless of biome
- Creates natural sandy banks

### Pipeline Integration

- River detection computed in `computeColumns()` alongside biome/height
- River carving applied in `fillVoxels()` after surface placement

---

## 5. Structure Generation

### Regional Grid System

- World divided into regions of 4×4 chunks (64×64 blocks)
- Region coords: `rx = Math.floor(cx / 4)`, `rz = Math.floor(cz / 4)`
- Each region hashed with seed to determine: has structure? which type? where exactly?

### Structure Selection

```
regionHash = hash(rx, rz, seed)
roll = (regionHash & 0xFFFF) / 0xFFFF

if roll < 0.10 → Level C structure
else if roll < 0.35 → Level B structure
else if roll < 0.75 → Level A structure
else → no structure
```

Structure type selected by biome at structure center point.

### Blueprint System

- New module: `src/world/generation/structureBlueprints.ts`
- Each blueprint is a function: `(originX, originY, originZ, seed) → Block[]`
- Block = `{ relX, relY, relZ, type: BlockType }`
- Blueprints are procedural (not static arrays) to allow variation via seed

### Structure Catalog

**PLAINS:**

- A: Stone well (5×5×4) — stone brick walls, water center
- B: Farm (8×8×4) — oak fence perimeter, farmland rows, wheat, small hut
- C: Village (32×32) — 3-5 houses connected by grass paths, central well, lanterns

**FOREST / BIRCH_FOREST:**

- A: Lumber camp (5×5×3) — stacked logs, crafting table
- B: Cabin (7×7×5) — wood walls, door, window holes, chest inside
- C: Forest hamlet (24×24) — 2-3 cabins, dirt paths, fences

**TAIGA:**

- A: Wooden totem (3×3×6) — spruce log pillar with decorative blocks
- B: Watchtower (6×6×10) — spruce frame, ladder, platform on top
- C: Fortified outpost (20×20) — palisade walls, 2 towers, interior buildings

**SNOW:**

- A: Igloo (5×5×3) — snow block dome
- B: Chalet (8×8×6) — spruce walls, stone chimney column
- C: Snow village (28×28) — 3-4 chalets, snow paths, lanterns

**DESERT:**

- A: Giant cactus formation (3×3×6) — decorative tall cactus cluster
- B: Desert temple (10×10×8) — sandstone walls, pillars, hidden chamber below
- C: Oasis (24×24) — small water pool, sand banks, palm-like trees (oak logs + leaves arranged as palms), tents from wool

**MESA:**

- A: Sandstone ruin (5×5×3) — broken red sandstone walls
- B: Abandoned mine entrance (8×8×5) — wooden frame, rails extending into hill
- C: Pueblo (20×20) — terraced red sandstone buildings, ladders, balconies

**MOUNTAIN:**

- A: Stone cairn (3×3×4) — stacked cobblestone
- B: Mountain refuge (6×6×5) — stone walls, fireplace, supplies
- C: Monastery (24×24) — stone brick complex, courtyard, tower

### Underground Dungeons

- 15% chance per region, independent of surface structure
- Placed at Y=8-16
- Room: 7×7×5 in stone brick
- Contains: spawner block (center), 1-2 chests, mossy stone brick accents
- Connection to caves: after dungeon room is carved, check the 6 faces (walls/floor/ceiling) for adjacent AIR blocks; if found, place a 2×3 doorway opening there

### Multi-Chunk Structures

- Large structures (Level C) can span multiple chunks
- Uses `setVGlobal()` + pending decorations system (same as trees)
- Structure placement happens in pass 5, before trees/flora

### Structure Bounding Box Anti-Overlap

- Structure detection runs in `computeColumns()`: for each column, check if it belongs to a region with a structure and falls within that structure's footprint
- Stored as `structureZone: Uint8Array` (1 byte per column, 0 = no structure, 1 = inside structure footprint) in ColumnData
- `placeTrees()` and `placeFlora()` check `structureZone[col]` and skip if nonzero
- The structure footprint is computed from the region hash + blueprint dimensions; no circular dependency because footprint detection only needs region coords and blueprint size, not surface height

### Structure Placement & Ground Flattening

- Structure origin = region center + small noise offset for variation
- Surface height sampled at origin to determine Y placement
- Structures are placed on the surface (Y = surface height at origin)
- Ground flattening within structure footprint:
  - Fill block: biome's subsurface block (dirt, sand, red sand, stone depending on biome)
  - Columns below origin Y: fill up to origin Y with subsurface block
  - Columns above origin Y: clear to AIR above origin Y within footprint
  - Maximum fill depth: 8 blocks. If any column in the footprint requires more than 8 blocks of fill (e.g. cliff edge), the structure is not placed for that region

---

## 6. Required New Block Types

The following block types must be added to the `BlockType` enum in `constants.ts`:

| Block             | Used By                      |
| ----------------- | ---------------------------- |
| SNOW_BLOCK        | Mountain surface, igloos     |
| STONE_BRICK       | Wells, dungeons, monasteries |
| MOSSY_STONE_BRICK | Dungeon accents              |
| COBBLESTONE       | Cairns, paths                |
| SPRUCE_PLANKS     | Taiga/snow structures        |
| OAK_PLANKS        | Forest/plains structures     |
| FENCE             | Farms, hamlets               |
| LADDER            | Watchtowers, pueblos         |
| LANTERN           | Villages                     |
| WOOL              | Desert tents                 |
| SANDSTONE         | Desert temples               |
| RED_SANDSTONE     | Mesa structures              |
| GLASS             | Windows in cabins/chalets    |

Block types that don't need special rendering behavior (no transparency, no cross-sprite) just need an enum entry and a texture. Transparent blocks (GLASS) and cross-sprites (LANTERN) need appropriate flags in the block registry.

---

## 7. Updated Generation Pipeline

```
1. computeColumns()          — biome blending, heights, river detection, structure zones
2. fillVoxels()              — terrain fill + river carving
   applyPendingDecorations() — write blocks from neighbor overflow (after terrain, before caves)
3. carveCaves()              — caves and ravines (unchanged)
4. dressCaveFloors()         — cave floor dressing (unchanged)
5. placeStructures()         — surface structures + dungeons (uses setVGlobal for overflow)
6. placeTrees()              — trees with setVGlobal for overflow, skip structure zones
7. placeFlora()              — flora + river banks, skip structure zones
```

### Anti-Overlap Rules

- `structureZone` in ColumnData marks columns inside structure footprints
- `placeTrees()` and `placeFlora()` skip columns where `structureZone > 0`
- Structures overwrite terrain but not bedrock

---

## 8. Files to Create

- `src/world/generation/pendingDecorations.ts` — pending block map, setVGlobal, apply/patch logic
- `src/world/generation/riverGenerator.ts` — river detection and carving helpers
- `src/world/generation/structureGenerator.ts` — region grid, structure selection, placement
- `src/world/generation/structureBlueprints.ts` — all blueprint functions by biome/level

## 9. Files to Modify

- `src/world/generation/terrainGenerator.ts` — new pipeline, biome blending, river/structure integration
- `src/world/generation/biome.ts` — MOUNTAIN biome, continentalness noise
- `src/world/generation/decorationGenerator.ts` — use setVGlobal, anti-overlap with structures
- `src/world/generation/treeGenerator.ts` — use setVGlobal instead of setV for canopy/trunk
- `src/world/workers/chunkWorker.ts` — handle patch messages, track generated chunks
- `src/world/chunkLoader.ts` — handle incoming patch messages from worker, apply + re-mesh
- `src/core/utils/constants.ts` — new BlockType entries
- `src/world/chunk/chunk.ts` — if ColumnData interface needs structureZone field
