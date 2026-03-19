# Structure Generation Improvement — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve structure generation with adaptive terrain foundations, modular composable buildings, enriched signature templates, inter-structure paths, and contextual loot.

**Architecture:** Hybrid approach — common structures (houses, cabins) use a modular builder for combinatoric variety, rare structures (temples, dungeons) use hand-crafted enriched templates. A terrain adapter handles slope detection and foundation generation for all structures. A path builder connects nearby structures with biome-appropriate roads.

**Tech Stack:** TypeScript, Vitest for tests, existing `StructureBlock[]` blueprint system, `setVGlobal()` for cross-chunk placement.

---

## Task 1: Terrain Adapter — Core

**Files:**

- Create: `src/world/generation/terrainAdapter.ts`
- Test: `src/tests/world/terrainAdapter.test.ts`

- [ ] **Step 1: Write failing tests for terrain analysis**

```typescript
// src/tests/world/terrainAdapter.test.ts
import { describe, it, expect } from 'vitest';
import { analyzeFootprint, adaptToTerrain } from '../../world/generation/terrainAdapter';

describe('analyzeFootprint', () => {
  it('returns flat strategy for even terrain', () => {
    const surface = () => 64;
    const result = analyzeFootprint(0, 0, 8, 8, surface);
    expect(result.strategy).toBe('flat');
    expect(result.minY).toBe(64);
    expect(result.maxY).toBe(64);
  });

  it('returns raised strategy for moderate slope', () => {
    const surface = (wx: number) => 64 + Math.floor(wx / 2);
    const result = analyzeFootprint(0, 0, 8, 8, surface);
    expect(result.strategy).toBe('raised');
  });

  it('returns terraced strategy for steep slope', () => {
    const surface = (wx: number) => 64 + wx;
    const result = analyzeFootprint(0, 0, 12, 12, surface);
    expect(result.strategy).toBe('terraced');
  });

  it('rejects variance above 15', () => {
    const surface = (wx: number) => 64 + wx * 2;
    const result = analyzeFootprint(0, 0, 12, 12, surface);
    expect(result.strategy).toBe('rejected');
  });
});

describe('adaptToTerrain', () => {
  it('generates fill blocks for flat terrain', () => {
    const surface = () => 64;
    const placement = adaptToTerrain(0, 0, 8, 8, surface, 3); // Biome.PLAINS=3
    expect(placement.fillBlocks.length).toBeGreaterThan(0);
    expect(placement.baseY).toBe(64);
  });

  it('generates retaining walls for raised terrain', () => {
    const surface = (wx: number) => 60 + Math.floor(wx / 2);
    const placement = adaptToTerrain(0, 0, 8, 8, surface, 3);
    expect(placement.fillBlocks.some((b) => b.type === 1)).toBe(true); // STONE
    expect(placement.accessStairs.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/tests/world/terrainAdapter.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement terrain adapter**

```typescript
// src/world/generation/terrainAdapter.ts
import { BlockType } from '../block/blockType';
import { Biome, getBiomeSettings } from './biome';
import type { StructureBlock } from './structureBlueprints';

export type TerrainStrategy = 'flat' | 'raised' | 'terraced' | 'rejected';

export interface FootprintAnalysis {
  strategy: TerrainStrategy;
  minY: number;
  maxY: number;
  baseY: number;
  heights: Int32Array; // per-column height grid (width × depth)
}

export interface TerrainPlacement {
  baseY: number;
  strategy: TerrainStrategy;
  fillBlocks: StructureBlock[];
  accessStairs: StructureBlock[];
  borderBlend: StructureBlock[];
}

export function analyzeFootprint(
  originX: number,
  originZ: number,
  width: number,
  depth: number,
  surfaceAt: (wx: number, wz: number) => number,
): FootprintAnalysis {
  const hx = Math.floor(width / 2),
    hz = Math.floor(depth / 2);
  const heights = new Int32Array(width * depth);
  let minY = 999,
    maxY = -999;
  for (let dz = 0; dz < depth; dz++) {
    for (let dx = 0; dx < width; dx++) {
      const y = surfaceAt(originX - hx + dx, originZ - hz + dz);
      heights[dz * width + dx] = y;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const variance = maxY - minY;
  let strategy: TerrainStrategy;
  if (variance <= 3) strategy = 'flat';
  else if (variance <= 8) strategy = 'raised';
  else if (variance <= 15) strategy = 'terraced';
  else strategy = 'rejected';
  const baseY = Math.floor((minY + maxY) / 2);
  return { strategy, minY, maxY, baseY, heights };
}

export function adaptToTerrain(
  originX: number,
  originZ: number,
  width: number,
  depth: number,
  surfaceAt: (wx: number, wz: number) => number,
  biome: Biome,
): TerrainPlacement {
  const analysis = analyzeFootprint(originX, originZ, width, depth, surfaceAt);
  if (analysis.strategy === 'rejected') {
    return {
      baseY: analysis.baseY,
      strategy: 'rejected',
      fillBlocks: [],
      accessStairs: [],
      borderBlend: [],
    };
  }
  const hx = Math.floor(width / 2),
    hz = Math.floor(depth / 2);
  const sub = getSubsurface(biome);
  const fillBlocks: StructureBlock[] = [];
  const accessStairs: StructureBlock[] = [];
  const borderBlend: StructureBlock[] = [];

  // Fill columns from surface to baseY
  for (let dz = 0; dz < depth; dz++) {
    for (let dx = 0; dx < width; dx++) {
      const colY = analysis.heights[dz * width + dx];
      const rx = dx - hx,
        rz = dz - hz;
      // Fill up from surface to baseY if surface is below
      for (let y = colY + 1; y <= analysis.baseY; y++) {
        fillBlocks.push({ rx, ry: y - analysis.baseY, rz, type: sub });
      }
      // Fill down from baseY to surface (retaining wall)
      if (colY > analysis.baseY) {
        for (let y = analysis.baseY + 1; y <= colY; y++) {
          fillBlocks.push({ rx, ry: y - analysis.baseY, rz, type: BlockType.AIR });
        }
      }
    }
  }

  // Access stairs on lowest side for raised/terraced
  if (analysis.strategy !== 'flat') {
    const lowestSide = findLowestSide(analysis, width, depth);
    buildAccessStairs(accessStairs, analysis, lowestSide, hx, hz);
  }

  // Border blending (2-block gradient around structure)
  buildBorderBlend(borderBlend, originX, originZ, width, depth, analysis.baseY, surfaceAt, sub);

  return {
    baseY: analysis.baseY,
    strategy: analysis.strategy,
    fillBlocks,
    accessStairs,
    borderBlend,
  };
}

function getSubsurface(biome: Biome): BlockType {
  const settings = getBiomeSettings(biome);
  return settings.subsurfaceBlock ?? BlockType.DIRT;
}

type Side = 'north' | 'south' | 'east' | 'west';

function findLowestSide(analysis: FootprintAnalysis, w: number, d: number): Side {
  let nAvg = 0,
    sAvg = 0,
    eAvg = 0,
    wAvg = 0;
  for (let i = 0; i < w; i++) {
    nAvg += analysis.heights[i]; // z=0 row
    sAvg += analysis.heights[(d - 1) * w + i]; // z=depth-1 row
  }
  for (let j = 0; j < d; j++) {
    wAvg += analysis.heights[j * w]; // x=0 column
    eAvg += analysis.heights[j * w + (w - 1)]; // x=width-1 column
  }
  nAvg /= w;
  sAvg /= w;
  eAvg /= d;
  wAvg /= d;
  const min = Math.min(nAvg, sAvg, eAvg, wAvg);
  if (min === nAvg) return 'north';
  if (min === sAvg) return 'south';
  if (min === eAvg) return 'east';
  return 'west';
}

function buildAccessStairs(
  stairs: StructureBlock[],
  analysis: FootprintAnalysis,
  side: Side,
  hx: number,
  hz: number,
): void {
  const diff = analysis.baseY - analysis.minY;
  if (diff <= 1) return;
  const stairBlock = BlockType.STAIRS_COBBLE;
  for (let step = 0; step < diff; step++) {
    const ry = -step;
    let rx = 0,
      rz = 0;
    if (side === 'north') {
      rz = -hz - 1 - step;
      rx = 0;
    } else if (side === 'south') {
      rz = hz + 1 + step;
      rx = 0;
    } else if (side === 'west') {
      rx = -hx - 1 - step;
      rz = 0;
    } else {
      rx = hx + 1 + step;
      rz = 0;
    }
    stairs.push({ rx, ry, rz, type: stairBlock });
    stairs.push({
      rx: rx + (side === 'north' || side === 'south' ? 1 : 0),
      ry,
      rz: rz + (side === 'east' || side === 'west' ? 1 : 0),
      type: stairBlock,
    });
  }
}

function buildBorderBlend(
  blend: StructureBlock[],
  ox: number,
  oz: number,
  w: number,
  d: number,
  baseY: number,
  surfaceAt: (wx: number, wz: number) => number,
  sub: BlockType,
): void {
  const hx = Math.floor(w / 2),
    hz = Math.floor(d / 2);
  const pad = 2;
  for (let dz = -hz - pad; dz <= hz + pad; dz++) {
    for (let dx = -hx - pad; dx <= hx + pad; dx++) {
      if (dx >= -hx && dx <= hx && dz >= -hz && dz <= hz) continue;
      const surfY = surfaceAt(ox + dx, oz + dz);
      const target = Math.round(baseY + (surfY - baseY) * 0.5);
      if (surfY < target) {
        for (let y = surfY + 1; y <= target; y++) {
          blend.push({ rx: dx, ry: y - baseY, rz: dz, type: sub });
        }
      }
    }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/tests/world/terrainAdapter.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/world/generation/terrainAdapter.ts src/tests/world/terrainAdapter.test.ts
git commit -m "feat: terrain adapter with flat/raised/terraced foundation strategies"
```

---

## Task 2: Integrate Terrain Adapter into Structure Generator

**Files:**

- Modify: `src/world/generation/structureGenerator.ts`

- [ ] **Step 1: Replace isTerrainEven + flattenGround with adaptToTerrain**

In `placeStructureBlocks`, replace the terrain evenness check and ground flattening with the new terrain adapter:

```typescript
// Replace:
//   if (!isTerrainEven(...)) return;
//   flattenGround(...);
// With:
import { adaptToTerrain } from './terrainAdapter';

// Inside placeStructureBlocks:
const placement = adaptToTerrain(
  info.originWx,
  info.originWz,
  info.sizeX,
  info.sizeZ,
  surfaceAt,
  info.biome,
);
if (placement.strategy === 'rejected') return;
const originY = placement.baseY;

// Place foundation fill blocks
for (const b of placement.fillBlocks) {
  setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
}
// Place access stairs
for (const b of placement.accessStairs) {
  setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
}
// Place border blend
for (const b of placement.borderBlend) {
  setVGlobal(voxels, cx, cz, lxBase + b.rx, originY + b.ry, lzBase + b.rz, b.type);
}
```

- [ ] **Step 2: Remove old isTerrainEven and flattenGround functions**

Delete the `isTerrainEven` and `flattenGround` functions. Update `isInStructureZone` to accept variance up to 15 (matching the new adapter).

- [ ] **Step 3: Run all existing tests**

Run: `npx vitest run`
Expected: 334 tests PASS (no regressions)

- [ ] **Step 4: Commit**

```bash
git add src/world/generation/structureGenerator.ts
git commit -m "feat: integrate terrain adapter — structures now place on slopes"
```

---

## Task 3: Module Builder — Core Framework

**Files:**

- Create: `src/world/generation/moduleBuilder.ts`
- Test: `src/tests/world/moduleBuilder.test.ts`

- [ ] **Step 1: Write failing tests for module assembly**

```typescript
// src/tests/world/moduleBuilder.test.ts
import { describe, it, expect } from 'vitest';
import { assembleModularStructure } from '../../world/generation/moduleBuilder';
import { BlockType } from '../../world/block/blockType';

describe('assembleModularStructure', () => {
  it('produces non-empty blocks for village house config', () => {
    const blocks = assembleModularStructure('village_house', 12345);
    expect(blocks.length).toBeGreaterThan(20);
  });

  it('produces different blocks for different hashes', () => {
    const a = assembleModularStructure('village_house', 111);
    const b = assembleModularStructure('village_house', 999);
    const aSet = new Set(a.map((bl) => `${bl.rx},${bl.ry},${bl.rz},${bl.type}`));
    const bSet = new Set(b.map((bl) => `${bl.rx},${bl.ry},${bl.rz},${bl.type}`));
    // At least some blocks should differ (different variant)
    let diff = 0;
    for (const k of bSet) if (!aSet.has(k)) diff++;
    expect(diff).toBeGreaterThan(0);
  });

  it('always includes a door block', () => {
    const blocks = assembleModularStructure('village_house', 42);
    const hasDoor = blocks.some(
      (b) =>
        b.type === BlockType.DOOR_OAK ||
        b.type === BlockType.DOOR_BIRCH ||
        b.type === BlockType.DOOR_SPRUCE,
    );
    expect(hasDoor).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/tests/world/moduleBuilder.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement module builder framework**

```typescript
// src/world/generation/moduleBuilder.ts
import type { StructureBlock } from './structureBlueprints';
import { buildFoundation } from './modules/foundations';
import { buildWalls } from './modules/walls';
import { buildRoof } from './modules/roofs';
import { buildInterior } from './modules/interiors';
import { buildExterior } from './modules/exteriors';

export type StructureTemplate = 'village_house' | 'cabin' | 'watchtower' | 'chalet' | 'igloo';

export interface ModuleAnchors {
  floorY: number;
  roofBaseY: number;
  doorPos: { rx: number; rz: number };
  width: number;
  depth: number;
  wallHeight: number;
}

/** Simple deterministic hash-based picker */
function pick<T>(options: T[], hash: number, shift: number): T {
  return options[((hash >>> shift) & 0xff) % options.length];
}

const CONFIGS: Record<
  StructureTemplate,
  {
    width: number;
    depth: number;
    wallHeight: number;
    foundations: string[];
    walls: string[];
    roofs: string[];
    interiors: string[];
    exteriors: string[];
  }
> = {
  village_house: {
    width: 7,
    depth: 7,
    wallHeight: 4,
    foundations: ['stone_base', 'cobble_base', 'stilts'],
    walls: ['oak_walls', 'birch_walls', 'stone_walls', 'mixed_walls'],
    roofs: ['flat', 'gable', 'hip', 'a_frame', 'overhang'],
    interiors: ['empty', 'furnished_basic', 'furnished_full', 'workshop', 'kitchen'],
    exteriors: ['garden', 'porch', 'chimney', 'lantern_posts', 'hay_bales'],
  },
  cabin: {
    width: 6,
    depth: 6,
    wallHeight: 4,
    foundations: ['cobble_base', 'stilts'],
    walls: ['oak_walls', 'birch_walls', 'stone_walls'],
    roofs: ['gable', 'hip', 'a_frame', 'overhang'],
    interiors: ['furnished_basic', 'furnished_full', 'workshop', 'kitchen'],
    exteriors: ['garden', 'chimney'],
  },
  watchtower: {
    width: 5,
    depth: 5,
    wallHeight: 10,
    foundations: ['stone_base', 'cobble_base'],
    walls: ['oak_walls', 'stone_walls', 'mixed_walls'],
    roofs: ['flat', 'gable'],
    interiors: [],
    exteriors: [],
  },
  chalet: {
    width: 7,
    depth: 7,
    wallHeight: 5,
    foundations: ['stone_base', 'cobble_base'],
    walls: ['spruce_walls', 'birch_walls', 'mixed_walls'],
    roofs: ['gable', 'a_frame', 'overhang'],
    interiors: ['furnished_basic', 'furnished_full', 'kitchen'],
    exteriors: ['chimney'],
  },
  igloo: {
    width: 5,
    depth: 5,
    wallHeight: 3,
    foundations: ['snow_base', 'snow_base'],
    walls: [],
    roofs: [],
    interiors: ['furnished_basic', 'furnished_full', 'kitchen'],
    exteriors: [],
  },
};

export function assembleModularStructure(
  template: StructureTemplate,
  hash: number,
): StructureBlock[] {
  const cfg = CONFIGS[template];
  const anchors: ModuleAnchors = {
    floorY: 1,
    roofBaseY: 1 + cfg.wallHeight,
    doorPos: { rx: Math.floor(cfg.width / 2), rz: 0 },
    width: cfg.width,
    depth: cfg.depth,
    wallHeight: cfg.wallHeight,
  };
  const blocks: StructureBlock[] = [];
  blocks.push(...buildFoundation(pick(cfg.foundations, hash, 0), anchors));
  if (cfg.walls.length > 0) blocks.push(...buildWalls(pick(cfg.walls, hash, 4), anchors, hash));
  if (cfg.roofs.length > 0) blocks.push(...buildRoof(pick(cfg.roofs, hash, 8), anchors));
  if (cfg.interiors.length > 0)
    blocks.push(...buildInterior(pick(cfg.interiors, hash, 12), anchors));
  if (cfg.exteriors.length > 0)
    blocks.push(...buildExterior(pick(cfg.exteriors, hash, 16), anchors));
  return blocks;
}
```

- [ ] **Step 4: Commit framework (tests still failing — modules not yet implemented)**

```bash
git add src/world/generation/moduleBuilder.ts src/tests/world/moduleBuilder.test.ts
git commit -m "feat: module builder framework with template configs"
```

---

## Task 4: Module Implementations — Foundations, Walls, Roofs

**Files:**

- Create: `src/world/generation/modules/foundations.ts`
- Create: `src/world/generation/modules/walls.ts`
- Create: `src/world/generation/modules/roofs.ts`

- [ ] **Step 1: Implement foundations module**

Foundation module places a floor slab under the structure.

```typescript
// src/world/generation/modules/foundations.ts
import { BlockType } from '../../block/blockType';
import type { StructureBlock } from '../structureBlueprints';
import type { ModuleAnchors } from '../moduleBuilder';

export function buildFoundation(variant: string, a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  const block = variantBlock(variant);
  for (let x = -hw; x <= hw; x++)
    for (let z = -hd; z <= hd; z++) b.push({ rx: x, ry: 0, rz: z, type: block });
  if (variant === 'stilts') {
    for (const [x, z] of [
      [-hw, -hd],
      [hw, -hd],
      [-hw, hd],
      [hw, hd],
    ]) {
      for (let y = -3; y < 0; y++) b.push({ rx: x, ry: y, rz: z, type: BlockType.FENCE });
    }
  }
  return b;
}

function variantBlock(v: string): BlockType {
  switch (v) {
    case 'stone_base':
      return BlockType.STONE;
    case 'cobble_base':
      return BlockType.COBBLESTONE;
    case 'stilts':
      return BlockType.PLANKS_OAK;
    case 'snow_base':
      return BlockType.SNOW_BLOCK;
    default:
      return BlockType.COBBLESTONE;
  }
}
```

- [ ] **Step 2: Implement walls module**

Walls module builds 4 walls with door opening and windows.

```typescript
// src/world/generation/modules/walls.ts
import { BlockType } from '../../block/blockType';
import type { StructureBlock } from '../structureBlueprints';
import type { ModuleAnchors } from '../moduleBuilder';

export function buildWalls(variant: string, a: ModuleAnchors, hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  const block = wallBlock(variant);
  for (let y = a.floorY; y < a.roofBaseY; y++) {
    for (let x = -hw; x <= hw; x++) {
      for (let z = -hd; z <= hd; z++) {
        if (x > -hw && x < hw && z > -hd && z < hd) continue; // interior
        b.push({ rx: x, ry: y, rz: z, type: block });
      }
    }
  }
  // Door opening (front center, 2 blocks tall)
  const dr = a.doorPos;
  b.push({ rx: dr.rx, ry: a.floorY, rz: -hd, type: BlockType.DOOR_OAK });
  b.push({ rx: dr.rx, ry: a.floorY + 1, rz: -hd, type: BlockType.AIR });
  // Windows (1 per side at height floorY+2)
  const wy = a.floorY + 2;
  if (a.width >= 5) {
    b.push({ rx: 0, ry: wy, rz: hd, type: BlockType.GLASS }); // back
    b.push({ rx: -hw, ry: wy, rz: 0, type: BlockType.GLASS }); // left
    b.push({ rx: hw, ry: wy, rz: 0, type: BlockType.GLASS }); // right
  }
  return b;
}

function wallBlock(v: string): BlockType {
  switch (v) {
    case 'oak_walls':
      return BlockType.PLANKS_OAK;
    case 'birch_walls':
      return BlockType.PLANKS_BIRCH;
    case 'spruce_walls':
      return BlockType.PLANKS_SPRUCE;
    case 'stone_walls':
      return BlockType.COBBLESTONE;
    case 'mixed_walls':
      return BlockType.STONE_BRICKS;
    default:
      return BlockType.PLANKS_OAK;
  }
}
```

- [ ] **Step 3: Implement roofs module**

5 roof styles: flat, gable, hip, a_frame, overhang.

```typescript
// src/world/generation/modules/roofs.ts
import { BlockType } from '../../block/blockType';
import type { StructureBlock } from '../structureBlueprints';
import type { ModuleAnchors } from '../moduleBuilder';

export function buildRoof(variant: string, a: ModuleAnchors): StructureBlock[] {
  switch (variant) {
    case 'flat':
      return buildFlatRoof(a);
    case 'gable':
      return buildGableRoof(a);
    case 'hip':
      return buildHipRoof(a);
    case 'a_frame':
      return buildAFrameRoof(a);
    case 'overhang':
      return buildOverhangRoof(a);
    default:
      return buildFlatRoof(a);
  }
}

function buildFlatRoof(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  for (let x = -hw; x <= hw; x++)
    for (let z = -hd; z <= hd; z++)
      b.push({ rx: x, ry: a.roofBaseY, rz: z, type: BlockType.SLAB_OAK });
  return b;
}

function buildGableRoof(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  const roofH = Math.ceil(a.width / 2);
  for (let layer = 0; layer < roofH; layer++) {
    const xMin = -hw + layer,
      xMax = hw - layer;
    if (xMin > xMax) break;
    for (let x = xMin; x <= xMax; x++)
      for (let z = -hd - 1; z <= hd + 1; z++)
        b.push({ rx: x, ry: a.roofBaseY + layer, rz: z, type: BlockType.STAIRS_OAK });
  }
  return b;
}

function buildHipRoof(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2),
    hd = Math.floor(a.depth / 2);
  const roofH = Math.min(Math.ceil(a.width / 2), Math.ceil(a.depth / 2));
  for (let layer = 0; layer < roofH; layer++) {
    const xMin = -hw + layer,
      xMax = hw - layer;
    const zMin = -hd + layer,
      zMax = hd - layer;
    if (xMin > xMax || zMin > zMax) break;
    for (let x = xMin; x <= xMax; x++)
      for (let z = zMin; z <= zMax; z++)
        b.push({ rx: x, ry: a.roofBaseY + layer, rz: z, type: BlockType.STAIRS_OAK });
  }
  return b;
}

function buildAFrameRoof(a: ModuleAnchors): StructureBlock[] {
  // Steep gable — same as gable but each layer shrinks by 1 on each side
  return buildGableRoof(a);
}

function buildOverhangRoof(a: ModuleAnchors): StructureBlock[] {
  const b: StructureBlock[] = [];
  const hw = Math.floor(a.width / 2) + 1,
    hd = Math.floor(a.depth / 2) + 1;
  for (let x = -hw; x <= hw; x++)
    for (let z = -hd; z <= hd; z++)
      b.push({ rx: x, ry: a.roofBaseY, rz: z, type: BlockType.SLAB_OAK });
  // Second layer slightly inset
  for (let x = -hw + 1; x <= hw - 1; x++)
    for (let z = -hd + 1; z <= hd - 1; z++)
      b.push({ rx: x, ry: a.roofBaseY + 1, rz: z, type: BlockType.PLANKS_OAK });
  return b;
}
```

- [ ] **Step 4: Run module builder tests**

Run: `npx vitest run src/tests/world/moduleBuilder.test.ts`
Expected: All PASS

- [ ] **Step 5: Commit**

```bash
git add src/world/generation/modules/
git commit -m "feat: foundation, wall, and roof modules for composable structures"
```

---

## Task 5: Module Implementations — Interiors & Exteriors

**Files:**

- Create: `src/world/generation/modules/interiors.ts`
- Create: `src/world/generation/modules/exteriors.ts`

- [ ] **Step 1: Implement interiors module**

5 interior layouts: empty, furnished_basic, furnished_full, workshop, kitchen.

Each layout places furniture blocks (bed, chest, crafting table, furnace, lanterns) inside the wall perimeter.

- [ ] **Step 2: Implement exteriors module**

5 exterior decorations: garden (fence+flowers), porch (slab overhang at door), chimney (cobble pillar on roof), lantern_posts (fence+lantern at corners), hay_bales.

- [ ] **Step 3: Run all module builder tests + full test suite**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 4: Commit**

```bash
git add src/world/generation/modules/interiors.ts src/world/generation/modules/exteriors.ts
git commit -m "feat: interior and exterior modules for composable structures"
```

---

## Task 6: Wire Modular Structures into Blueprint Lookup

**Files:**

- Modify: `src/world/generation/structureLookup.ts`
- Modify: `src/world/generation/structureBlueprints.ts`

- [ ] **Step 1: Replace fixed blueprints with modular assembly calls**

In `structureLookup.ts`, update `getBiomeBlueprints` so that structures that should use modules call `assembleModularStructure`:

- `buildVillageHouse(hash)` → `assembleModularStructure('village_house', hash)`
- `buildCabin(hash)` → `assembleModularStructure('cabin', hash)`
- `buildWatchtower(hash)` → `assembleModularStructure('watchtower', hash)`
- `buildChalet(hash)` → `assembleModularStructure('chalet', hash)`
- `buildIgloo(hash)` → `assembleModularStructure('igloo', hash)`

Keep signature structures (temple, dungeon, monastery, village layout) using their existing builders for now.

- [ ] **Step 2: Run full test suite**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 3: Commit**

```bash
git add src/world/generation/structureLookup.ts src/world/generation/structureBlueprints.ts
git commit -m "feat: wire modular structures into blueprint lookup"
```

---

## Task 7: Enriched Desert Temple

**Files:**

- Modify: `src/world/generation/structureTemplatesDesert.ts`

- [ ] **Step 1: Rewrite buildDesertTemple with 2 variants**

**Variant A (hash even):** Classic pyramid with:

- Sandstone shell (10×10 base, 4 layers stepping in)
- Underground chamber at ry=-4: 8×8 room with 4 chests in corners
- TNT layer at ry=-5 under pressure plate at chamber center
- Stairway from ground to chamber
- Skeleton spawner in chamber
- Torch lighting

**Variant B (hash odd):** Open colonnade temple with:

- 4 sandstone columns at corners, 6 blocks tall
- Sandstone slab roof
- Central altar (sandstone + wool)
- Underground crypt (2 levels, stairs down)
- Torches, wool patterns on walls

- [ ] **Step 2: Run tests**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 3: Commit**

```bash
git add src/world/generation/structureTemplatesDesert.ts
git commit -m "feat: enriched desert temple with 2 variants — pyramid and colonnade"
```

---

## Task 8: Enriched Dungeons (3 variants)

**Files:**

- Modify: `src/world/generation/structureTemplatesExtra.ts`
- Modify: `src/world/generation/structureGenerator.ts` (dungeon Y range)

- [ ] **Step 1: Rewrite buildDungeon with 3 variants**

**Variant A:** 2-room dungeon (7×5 + 5×5 connected rooms), 1 spawner, 2 chests
**Variant B:** L-shaped (7×3 corridor + 5×5 room), 2 spawners, hidden chest
**Variant C:** Circular (7×7 room with 3×3 cells branching N/E/W), central spawner, 3 chests

All variants: cobblestone + mossy stone bricks, torches, air interior.

- [ ] **Step 2: Expand dungeon Y range to 8-30**

In `structureGenerator.ts` `placeDungeons`: change `8 + ((hash >>> 16) & 0x7)` to `8 + ((hash >>> 16) & 0x1f) % 23` for Y range 8-30.

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 4: Commit**

```bash
git add src/world/generation/structureTemplatesExtra.ts src/world/generation/structureGenerator.ts
git commit -m "feat: enriched dungeons — 3 variants, expanded depth range Y=8-30"
```

---

## Task 9: Enriched Monastery, Outpost, Lighthouse

**Files:**

- Modify: `src/world/generation/structureTemplatesExtra.ts` (monastery)
- Modify: `src/world/generation/structureBlueprintsNew.ts` (lighthouse, outpost)

- [ ] **Step 1: Rewrite buildMonastery**

2 variants (square 24×24 / elongated 16×32):

- Outer stone brick walls
- Courtyard with cloister (columns around interior perimeter)
- Chapel (beds as pews, lanterns)
- Library (bookshelves — use PLANKS_OAK if no BOOKSHELF block, or check if it exists)
- Dormitory (beds row)
- Storage (chests)

- [ ] **Step 2: Rewrite buildLighthouse**

- 14 blocks tall, 5×5 base
- Stone base (3 layers), stone brick body (8 layers), glass top (3 layers)
- Internal ladder + platforms every 4 blocks
- Lantern at very top

- [ ] **Step 3: Rewrite buildOutpost**

- 20×20 footprint with log palisade (fence perimeter)
- Central tower: 5×5 base, 16 blocks tall, ladder access
- 3 interior buildings: armory (crafting table + chests), barracks (4 beds), storage (chests)
- Gate entrance on south side (2-block gap in fence)

- [ ] **Step 4: Run tests**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 5: Commit**

```bash
git add src/world/generation/structureTemplatesExtra.ts src/world/generation/structureBlueprintsNew.ts
git commit -m "feat: enriched monastery, lighthouse, and outpost structures"
```

---

## Task 10: Modular Village Layout

**Files:**

- Modify: `src/world/generation/structureBlueprintsVillage.ts`

- [ ] **Step 1: Rewrite buildVillage using modular buildings**

Replace fixed 5-building layout with ring-based placement:

- Central well at (0, 0)
- 4-8 modular houses arranged in a ring (radius ~10-14 blocks)
- Building count: `4 + (hash & 3)` (4-7 buildings)
- Each building placed at angle `i * (2π / count)`, offset by ring radius
- Each building is `assembleModularStructure('village_house', hash + i)`
- Gravel paths from well to each building
- Market stall (fence + slab + crafting_table) near well
- 1-2 fenced crop fields (farmland + wheat)

- [ ] **Step 2: Update villager spawn positions**

Use bed positions from modular interiors instead of hardcoded positions. Count beds across all buildings, spawn 1 villager per bed (max 6).

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 4: Commit**

```bash
git add src/world/generation/structureBlueprintsVillage.ts
git commit -m "feat: modular village layout with ring placement, roads, and market"
```

---

## Task 11: Path Builder

**Files:**

- Create: `src/world/generation/pathBuilder.ts`
- Test: `src/tests/world/pathBuilder.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// src/tests/world/pathBuilder.test.ts
import { describe, it, expect } from 'vitest';
import { tracePath } from '../../world/generation/pathBuilder';
import { BlockType } from '../../world/block/blockType';

describe('tracePath', () => {
  it('creates path blocks between two points on flat terrain', () => {
    const surface = () => 64;
    const blocks = tracePath(0, 0, 20, 0, surface, 3); // Biome.PLAINS
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.every((b) => b.ry === 64)).toBe(true);
  });

  it('skips paths longer than 64 blocks', () => {
    const surface = () => 64;
    const blocks = tracePath(0, 0, 100, 0, surface, 3);
    expect(blocks.length).toBe(0);
  });

  it('skips paths crossing water', () => {
    // surfaceAt returns SEA_LEVEL-1 for middle section (underwater)
    const surface = (wx: number) => (wx > 5 && wx < 15 ? 60 : 64);
    const blocks = tracePath(0, 0, 20, 0, surface, 3);
    expect(blocks.length).toBe(0);
  });
});
```

- [ ] **Step 2: Implement path builder**

```typescript
// src/world/generation/pathBuilder.ts
import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import type { StructureBlock } from './structureBlueprints';

const SEA_LEVEL = 62;
const MAX_PATH_LEN = 64;
const PATH_WIDTH = 2;

export function tracePath(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  surfaceAt: (wx: number, wz: number) => number,
  biome: Biome,
): StructureBlock[] {
  const dist = Math.sqrt((x2 - x1) ** 2 + (z2 - z1) ** 2);
  if (dist > MAX_PATH_LEN || dist < 3) return [];
  const steps = Math.ceil(dist);
  const blocks: StructureBlock[] = [];
  const pathBlock = getPathBlock(biome);
  const addLanterns =
    biome === Biome.PLAINS ||
    biome === Biome.SAVANNA ||
    biome === Biome.SNOW ||
    biome === Biome.TAIGA;
  let prevY = surfaceAt(x1, z1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wx = Math.round(x1 + (x2 - x1) * t);
    const wz = Math.round(z1 + (z2 - z1) * t);
    const sy = surfaceAt(wx, wz);
    if (sy <= SEA_LEVEL) return []; // crosses water — abort
    if (Math.abs(sy - prevY) > 3) return []; // cliff — abort
    prevY = sy;
    for (let pw = 0; pw < PATH_WIDTH; pw++) {
      const perpX = Math.round((-(z2 - z1) / dist) * pw);
      const perpZ = Math.round(((x2 - x1) / dist) * pw);
      blocks.push({ rx: wx + perpX, ry: sy, rz: wz + perpZ, type: pathBlock });
    }
    if (addLanterns && i > 0 && i % 8 === 0) {
      blocks.push({ rx: wx, ry: sy + 1, rz: wz - 1, type: BlockType.FENCE });
      blocks.push({ rx: wx, ry: sy + 2, rz: wz - 1, type: BlockType.LANTERN });
    }
  }
  return blocks;
}

function getPathBlock(biome: Biome): BlockType {
  switch (biome) {
    case Biome.DESERT:
    case Biome.MESA:
      return BlockType.SANDSTONE;
    case Biome.SNOW:
    case Biome.TAIGA:
      return BlockType.COBBLESTONE;
    case Biome.FOREST:
    case Biome.BIRCH_FOREST:
    case Biome.JUNGLE:
      return BlockType.DIRT;
    default:
      return BlockType.GRAVEL;
  }
}
```

- [ ] **Step 3: Integrate path builder into structureGenerator.ts**

After placing all structures in a region, collect their positions and call `tracePath` for nearby pairs. Place the resulting blocks via `setVGlobal`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 5: Commit**

```bash
git add src/world/generation/pathBuilder.ts src/tests/world/pathBuilder.test.ts src/world/generation/structureGenerator.ts
git commit -m "feat: path builder — biome-appropriate roads between nearby structures"
```

---

## Task 12: Contextual Loot Tables

**Files:**

- Modify: `src/gameplay/data/lootTables.ts`
- Modify: `src/world/generation/structureGenerator.ts`

- [ ] **Step 1: Add structure-tagged loot pools**

Replace tier-based chest generation with structure-type tags. Add a `generateStructureLoot(structureType, seed)` function.

```typescript
// Add to lootTables.ts
export type StructureLootTag =
  | 'village'
  | 'dungeon'
  | 'desert_temple'
  | 'outpost'
  | 'cabin'
  | 'monastery';

const STRUCTURE_LOOT: Record<
  StructureLootTag,
  { common: LootEntry[]; uncommon: LootEntry[]; rare: LootEntry[] }
> = {
  village: {
    common: [
      /* food, seeds, wood tools */
    ],
    uncommon: [
      /* stone tools, wool, leather */
    ],
    rare: [
      /* iron tools */
    ],
  },
  dungeon: {
    common: [
      /* iron ingots, bones, string */
    ],
    uncommon: [
      /* iron gear, golden apple */
    ],
    rare: [
      /* diamond, rare items */
    ],
  },
  // ... etc for each structure type
};

export function generateStructureLoot(tag: StructureLootTag, seed: number): InventorySlot[] {
  const pool = STRUCTURE_LOOT[tag];
  // Roll 3-6 items from common, 1-2 from uncommon, 0-1 from rare
  // ... implementation
}
```

- [ ] **Step 2: Update structureGenerator.ts to pass structure tags to chest placement**

Change `ChestPlacement.tier` from `'A'|'B'|'C'` to `StructureLootTag`. Update `placeStructureChests` and `generateChestLoot` accordingly.

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 4: Commit**

```bash
git add src/gameplay/data/lootTables.ts src/world/generation/structureGenerator.ts src/world/generation/lootChests.ts
git commit -m "feat: contextual loot tables — structure-specific chest contents"
```

---

## Task 13: Final Integration & Spawner Improvements

**Files:**

- Modify: `src/world/generation/structureGenerator.ts`

- [ ] **Step 1: Update spawner placement per structure type**

- Desert temple: skeleton spawner in underground chamber
- Dungeon: mob type selected by variant (zombie/skeleton/spider weighted)
- Village: no spawner (villagers only)
- Monastery: no spawner, 1-2 villager spawns
- Outpost: no spawner, 1-2 villager spawns

- [ ] **Step 2: Update villager spawn counts**

- Village: `3 + buildingCount / 2` villagers (capped at 6)
- Monastery: 2 villagers
- Outpost: 2 villagers

- [ ] **Step 3: Run full test suite**

Run: `npx vitest run`
Expected: All 334+ tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/world/generation/structureGenerator.ts
git commit -m "feat: contextual spawners and villager counts per structure type"
```

- [ ] **Step 5: Final push**

```bash
git push
```
