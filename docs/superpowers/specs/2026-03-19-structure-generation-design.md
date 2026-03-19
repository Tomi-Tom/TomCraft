# Structure Generation Improvement — Design Spec

**Date:** 2026-03-19
**Approach:** Hybrid (modular procedural + enriched templates)
**Performance target:** Structures up to ~50x50, no frame-time impact, generation in web workers

---

## 1. Terrain Adapter — Adaptive Foundations

### Problem

Structures only place on flat terrain (variance < 8 blocks). They float on slopes and leave abrupt vertical cuts.

### Solution — `terrainAdapter.ts`

Scan the terrain heightmap under a structure's footprint and apply one of three strategies based on slope:

| Slope (variance) | Strategy     | Behavior                                              |
| ---------------- | ------------ | ----------------------------------------------------- |
| 0-3 blocks       | **Flat**     | Current behavior — light leveling                     |
| 3-8 blocks       | **Raised**   | Stone/cobble retaining walls + stairs on the low side |
| 8-15 blocks      | **Terraced** | Structure split into sections at different heights    |

**Key behaviors:**

- Fill columns of stone/cobble from each structure block down to natural terrain (no floating).
- 2-3 block border around structures with gradual slope blending (dirt/grass gradient).
- Max accepted variance raised from 8 to 15 blocks.
- Strategy selected automatically per structure placement via heightmap analysis.

**Interface:**

```typescript
interface TerrainPlacement {
  strategy: 'flat' | 'raised' | 'terraced';
  baseHeights: Int32Array; // per-column base Y
  fillBlocks: StructureBlock[]; // foundation blocks to place
  accessStairs: StructureBlock[]; // stairs/path to ground level
}

function adaptToTerrain(
  footprintX: number,
  footprintZ: number,
  width: number,
  depth: number,
  surfaceAt: (wx: number, wz: number) => number,
  biome: Biome,
): TerrainPlacement;
```

---

## 2. Module Builder — Composable Structures

### Problem

Common structures (houses, cabins, towers) are identical every time. No variation.

### Solution — `moduleBuilder.ts`

Decompose common structures into interchangeable modules. Each module is a function that writes blocks into a given footprint. Modules connect via **anchor points** (doorPos, roofBase, floorY).

**Module categories:**

| Category       | Variants                                                            | Description                                     |
| -------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| **Foundation** | `stone_base`, `cobble_base`, `stilts`                               | Ground-level platform                           |
| **Walls**      | `oak_walls`, `birch_walls`, `stone_walls`, `mixed_walls`            | 4 variants with window/door placement variation |
| **Roof**       | `flat`, `gable`, `hip`, `a_frame`, `overhang`                       | 5 roof styles                                   |
| **Interior**   | `empty`, `furnished_basic`, `furnished_full`, `workshop`, `kitchen` | 5 interior layouts                              |
| **Exterior**   | `garden`, `porch`, `chimney`, `lantern_posts`, `hay_bales`          | Decorative add-ons                              |

**Assembly pipeline:**

```
foundation(terrain) → walls(variant) → roof(style) → interior(layout) → exterior(deco)
```

**Module interface:**

```typescript
interface ModuleAnchors {
  floorY: number;
  roofBaseY: number;
  doorPos: { x: number; z: number; facing: Direction };
  width: number;
  depth: number;
}

type ModuleFn = (anchors: ModuleAnchors, hash: number) => StructureBlock[];
```

**Variant selection:** Deterministic via seeded hash — same world seed = same buildings.

**Target structures and combinatorics:**

| Structure     | Foundation | Walls | Roof | Interior | Total   |
| ------------- | ---------- | ----- | ---- | -------- | ------- |
| Village House | 3          | 4     | 5    | 5        | **300** |
| Forest Cabin  | 2          | 3     | 4    | 4        | **96**  |
| Watchtower    | 2          | 3     | 2    | —        | **12**  |
| Chalet        | 2          | 3     | 3    | 3        | **54**  |
| Igloo         | 2          | —     | —    | 3        | **6**   |

---

## 3. Enriched Signature Templates

### Problem

Unique structures (temples, dungeons, monasteries) lack interior detail and have no variation.

### Solution

Rewrite existing blueprints with significantly more detail. Each gets 2-3 hand-crafted variants.

### Desert Temple

- **Variant A:** Classic pyramid. Underground treasure chamber with TNT trap (pressure plate triggers). Skeleton spawner. 4 loot chests.
- **Variant B:** Open colonnade temple. Central altar, 2-level crypt below. Sandstone + wool decorations.
- Both: Interior torches, colored wool patterns, stairway down to crypt.

### Dungeon

- **Variant A:** Improved current — 2 connected rooms, spawner + 2 chests, cobblestone + mossy stone.
- **Variant B:** L-shaped corridor, 2 spawner rooms, hidden chest behind breakable wall.
- **Variant C:** Circular chamber, central spawner, 3 cell rooms branching off.
- Placement depth expanded to Y=8-30.

### Monastery (mountain)

- Courtyard with cloister (columns around perimeter).
- Rooms: chapel, library (bookshelves), dormitory (beds), storage.
- 2 layout variants: square (30x30) vs elongated (20x40).

### Village (plains)

- 4-8 modular buildings (from Section 2) arranged around central well.
- **Gravel roads** connecting buildings.
- Market square with stalls (fence + slab counters).
- Fenced crop fields (wheat pattern).
- Deterministic layout via hash — building positions placed in a ring around center.

### Outpost (taiga)

- Main tower 16 blocks tall with ladder access.
- Log palisade perimeter with gate entrance.
- Interior buildings: armory, barracks (beds), storage shed.

### Lighthouse (coast/plains)

- Spiral staircase interior (ladder + platform every 4 blocks).
- Stone base, brick body, glass + lantern top.
- 12-16 blocks tall.

---

## 4. Path Builder — Routes Between Structures

### Problem

Structures sit in isolation with no visual connection to each other.

### Solution — `pathBuilder.ts`

After placing structures in a region, connect nearby structures with paths.

**Algorithm:**

1. After all structures in a region are placed, collect their positions.
2. For each pair within 64 blocks, trace a path.
3. Path follows terrain surface using simple 2D stepping (not full A\*): walk toward target, prefer flat ground, avoid water.
4. Place path blocks at ground level, ±1 block tolerance for terrain bumps.

**Path materials by biome:**

| Biome          | Block                  | Decoration              |
| -------------- | ---------------------- | ----------------------- |
| Plains/Savanna | dirt path (grass_path) | Lanterns every 8 blocks |
| Forest         | dirt + log borders     | None                    |
| Desert         | sandstone slabs        | None                    |
| Snow/Taiga     | cobblestone            | Lanterns every 8 blocks |

**Constraints:**

- Path width: 2-3 blocks.
- Max path length: 64 blocks (no long-distance roads).
- No bridges or tunnels — path skips if it would cross water or a >3 block cliff.

---

## 5. Contextual Loot & Spawners

### Problem

Chest loot is generic (tier 1/2/3). Spawners are only in dungeons.

### Solution

Replace tier-based loot with **structure-tagged loot pools**.

**Loot tables by structure:**

| Structure     | Common                     | Uncommon                   | Rare                     |
| ------------- | -------------------------- | -------------------------- | ------------------------ |
| Village       | Food, seeds, wood tools    | Stone tools, wool, leather | Iron tools               |
| Dungeon       | Iron ingots, bones, string | Iron gear, golden apple    | Diamond, enchanted items |
| Desert Temple | Gold, TNT, bones           | Diamond, emerald           | Enchanted gear           |
| Outpost       | Weapons, arrows, food      | Iron armor, crossbow       | Diamond sword            |
| Cabin/Chalet  | Wood, food, torches        | Stone tools, leather       | Iron axe                 |
| Monastery     | Food, stone, wool          | Books, bookshelves         | —                        |

**Spawner placement:**

| Structure     | Mob Types                                  | Count      |
| ------------- | ------------------------------------------ | ---------- |
| Dungeon A     | Zombie (50%), Skeleton (30%), Spider (20%) | 1 spawner  |
| Dungeon B/C   | Same distribution                          | 2 spawners |
| Desert Temple | Skeleton only                              | 1 spawner  |
| Outpost       | None (night patrols only)                  | 0          |
| Monastery     | None (peaceful)                            | 0          |

**Villager spawns:**

- Village: 3-6 villagers (scaled with building count)
- Monastery: 1-2 villagers
- Outpost: 1-2 villagers

---

## 6. File Architecture

```
src/world/generation/
  structureGenerator.ts       — core placement (modified: use terrainAdapter)
  structureLookup.ts          — biome→blueprint mapping (modified: point to modules)
  terrainAdapter.ts           — NEW: adaptive foundations
  moduleBuilder.ts            — NEW: composable structure modules
  modules/
    foundations.ts             — NEW: foundation module variants
    walls.ts                  — NEW: wall module variants
    roofs.ts                  — NEW: roof module variants
    interiors.ts              — NEW: interior layout variants
    exteriors.ts              — NEW: exterior decoration variants
  pathBuilder.ts              — NEW: route generation between structures
  structureBlueprints.ts      — REWRITE: enriched plains/forest structures
  structureBlueprintsVillage.ts — REWRITE: modular village layout
  structureTemplatesDesert.ts — REWRITE: enriched desert temple variants
  structureTemplatesExtra.ts  — REWRITE: enriched monastery, dungeon, etc.
  structureBlueprintsNew.ts   — REWRITE: enriched lighthouse, outpost, etc.
  lootTables.ts (gameplay/)   — MODIFY: structure-tagged loot pools
```

---

## 7. Implementation Order

| Phase       | Scope                                                                      | Dependencies |
| ----------- | -------------------------------------------------------------------------- | ------------ |
| **Phase 1** | `terrainAdapter.ts` + integrate into `structureGenerator.ts`               | None         |
| **Phase 2** | `moduleBuilder.ts` + `modules/*.ts` + village house, cabin, watchtower     | Phase 1      |
| **Phase 3** | Enriched templates: desert temple, dungeon, monastery, lighthouse, outpost | Phase 1      |
| **Phase 4** | Modular village layout (ring placement, roads, market, fields)             | Phase 2 + 3  |
| **Phase 5** | `pathBuilder.ts` — routes between nearby structures                        | Phase 1      |
| **Phase 6** | Contextual loot tables + spawner improvements                              | Phase 3      |

---

## 8. Out of Scope

- Bridges over rivers/ravines
- Deep underground structures (beyond dungeons at Y=8-30)
- Custom biome-specific mobs for structures
- Structure persistence/loading across sessions (structures are regenerated from seed)
- Multi-chunk structures larger than 50x50
