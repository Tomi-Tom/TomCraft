# Terrain Generation Overhaul — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix tree truncation at chunk boundaries, smooth biome transitions, add mountains/rivers/structures.

**Architecture:** Extend the existing 5-pass terrain pipeline to 7 passes with biome blending, river carving, and structure placement. Add a pending decorations system for cross-chunk block writes (trees, structures). New block types use existing atlas pipeline with generated textures.

**Tech Stack:** TypeScript, simplex-noise, Web Workers, Three.js texture atlas

**Spec:** `docs/superpowers/specs/2026-03-15-terrain-generation-overhaul-design.md`

---

## Chunk 1: Foundation — New Block Types & Pending Decorations

### Task 1: Add New Block Types

**Files:**

- Modify: `src/world/block/blockType.ts`
- Modify: `src/world/block/blockRegistry.ts`
- Modify: `src/render/textureAtlas.ts`
- Modify: `scripts/generate-textures.js`

- [ ] **Step 1: Add block type enum entries**

In `src/world/block/blockType.ts`, add after `SNOW_GRASS = 38` (before the tool items comment):

```typescript
  SNOW_BLOCK = 39,
  MOSSY_STONE_BRICKS = 40,
  PLANKS_SPRUCE = 41,
  PLANKS_BIRCH = 42,
  FENCE = 43,
  LADDER = 44,
  LANTERN = 45,
  WOOL = 46,
  RED_SANDSTONE = 47,
  FARMLAND = 48,
```

- [ ] **Step 2: Add atlas entries for new blocks**

In `src/render/textureAtlas.ts`, append to `BLOCK_ORDER` array (after the `poppy` entry):

```typescript
  [BlockType.SNOW_BLOCK, 'snow_block'],
  [BlockType.MOSSY_STONE_BRICKS, 'mossy_stone_bricks'],
  [BlockType.PLANKS_SPRUCE, 'spruce_planks'],
  [BlockType.PLANKS_BIRCH, 'birch_planks'],
  [BlockType.FENCE, 'fence'],
  [BlockType.LADDER, 'ladder'],
  [BlockType.LANTERN, 'lantern'],
  [BlockType.WOOL, 'wool'],
  [BlockType.RED_SANDSTONE, 'red_sandstone'],
  [BlockType.FARMLAND, 'farmland'],
```

- [ ] **Step 3: Register new blocks in blockRegistry.ts**

Append after the `FLOWER_YELLOW` register call:

```typescript
register(BlockType.SNOW_BLOCK, true, false, false, 0.2, 32);
register(BlockType.MOSSY_STONE_BRICKS, true, false, false, 1.5, 33);
register(BlockType.PLANKS_SPRUCE, true, false, false, 2.0, 34);
register(BlockType.PLANKS_BIRCH, true, false, false, 2.0, 35);
register(BlockType.FENCE, true, true, false, 2.0, 36);
register(BlockType.LADDER, false, true, false, 0.4, 37);
register(BlockType.LANTERN, true, true, false, 0.3, 38);
register(BlockType.WOOL, true, false, false, 0.8, 39);
register(BlockType.RED_SANDSTONE, true, false, false, 0.8, 40);
register(BlockType.FARMLAND, true, false, false, 0.6, 41);
```

Update the atlas cell comment at line 46 to include the new entries.

- [ ] **Step 4: Generate textures for new blocks**

In `scripts/generate-textures.js`, add texture definitions for each new block in the `BLOCKS` array. Use simple procedural pixel art:

- `snow_block`: white (#F0F0F0) with light blue (#E0E8F0) noise
- `mossy_stone_bricks`: stone_bricks base (#808080) with green (#4A7A3B) patches
- `spruce_planks`: dark brown (#5C3A1E) horizontal lines
- `birch_planks`: light cream (#D4C9A8) horizontal lines
- `fence`: oak planks with transparent sides (center post only)
- `ladder`: oak brown rungs on transparent background
- `lantern`: dark frame (#333) with yellow center (#FFD700)
- `wool`: white (#F0F0F0) with subtle fiber texture
- `red_sandstone`: orange-red (#B5654A) with layered bands
- `farmland`: dirt (#7B5B3A) top with dark rows (#5A3F28)

Run: `node scripts/generate-textures.js`

- [ ] **Step 5: Verify the game still loads**

Run: `npm run dev`
Expected: Game loads without errors, existing blocks render correctly.

- [ ] **Step 6: Commit**

```bash
git add src/world/block/blockType.ts src/world/block/blockRegistry.ts src/render/textureAtlas.ts scripts/generate-textures.js public/assets/textures/blocks/
git commit -m "feat: add new block types for terrain overhaul (snow, mossy stone, spruce/birch planks, fence, ladder, lantern, wool, red sandstone, farmland)"
```

---

### Task 2: Pending Decorations System

**Files:**

- Create: `src/world/generation/pendingDecorations.ts`

- [ ] **Step 1: Create the pending decorations module**

```typescript
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';

export interface PendingBlock {
  lx: number;
  ly: number;
  lz: number;
  type: BlockType;
}

/** Module-level storage — persists across chunk requests in the single worker. */
const pendingMap = new Map<string, PendingBlock[]>();
const generatedChunks = new Set<string>();

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/**
 * Global voxel write that handles cross-chunk overflow.
 * lx/lz are local coords that may be negative or >= CHUNK_WIDTH/DEPTH.
 */
export function setVGlobal(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  ly: number,
  lz: number,
  type: BlockType,
  onlyAir = false,
): void {
  if (ly >>> 0 >= CHUNK_HEIGHT) return;

  // Compute target chunk and wrapped local coords
  let tcx = cx;
  let tcz = cz;
  let wx = lx;
  let wz = lz;

  if (lx < 0 || lx >= CHUNK_WIDTH) {
    tcx = cx + Math.floor(lx / CHUNK_WIDTH);
    wx = ((lx % CHUNK_WIDTH) + CHUNK_WIDTH) % CHUNK_WIDTH;
  }
  if (lz < 0 || lz >= CHUNK_DEPTH) {
    tcz = cz + Math.floor(lz / CHUNK_DEPTH);
    wz = ((lz % CHUNK_DEPTH) + CHUNK_DEPTH) % CHUNK_DEPTH;
  }

  // Same chunk — write directly
  if (tcx === cx && tcz === cz) {
    const i = wx + wz * CHUNK_WIDTH + ly * CHUNK_WIDTH * CHUNK_DEPTH;
    if (onlyAir && voxels[i] !== BlockType.AIR) return;
    voxels[i] = type;
    return;
  }

  // Different chunk — store as pending
  const key = chunkKey(tcx, tcz);
  let list = pendingMap.get(key);
  if (!list) {
    list = [];
    pendingMap.set(key, list);
  }
  list.push({ lx: wx, ly, lz: wz, type });
}

/**
 * Apply any pending blocks for this chunk. Call after fillVoxels().
 * Returns blocks targeting already-generated chunks (for patching).
 */
export function applyPendingDecorations(cx: number, cz: number, voxels: Uint8Array): void {
  const key = chunkKey(cx, cz);
  const pending = pendingMap.get(key);
  if (!pending) return;

  for (const block of pending) {
    const i = block.lx + block.lz * CHUNK_WIDTH + block.ly * CHUNK_WIDTH * CHUNK_DEPTH;
    if (voxels[i] === BlockType.AIR) {
      voxels[i] = block.type;
    }
  }
  pendingMap.delete(key);
}

/**
 * After generating a chunk, collect patches for already-generated neighbors.
 * Returns an array of { cx, cz, blocks } to send back to main thread.
 */
export function collectPatches(): Array<{ cx: number; cz: number; blocks: PendingBlock[] }> {
  const patches: Array<{ cx: number; cz: number; blocks: PendingBlock[] }> = [];
  for (const [key, blocks] of pendingMap.entries()) {
    if (generatedChunks.has(key)) {
      const [cx, cz] = key.split(',').map(Number);
      patches.push({ cx, cz, blocks });
      pendingMap.delete(key);
    }
  }
  return patches;
}

/** Mark a chunk as generated (for retroactive patching detection). */
export function markGenerated(cx: number, cz: number): void {
  generatedChunks.add(chunkKey(cx, cz));
}

/** Clear all state (for testing or worker reset). */
export function resetPendingState(): void {
  pendingMap.clear();
  generatedChunks.clear();
}
```

- [ ] **Step 2: Commit**

```bash
git add src/world/generation/pendingDecorations.ts
git commit -m "feat: add pending decorations system for cross-chunk block writes"
```

---

### Task 3: Integrate Pending Decorations into Worker Pipeline

**Files:**

- Modify: `src/world/workers/chunkWorker.ts`
- Modify: `src/world/chunkLoader.ts`
- Modify: `src/world/generation/terrainGenerator.ts`

- [ ] **Step 1: Update ChunkWorkerResponse to include patches**

In `src/world/workers/chunkWorker.ts`, add the patch type and update the response:

```typescript
import { markGenerated, collectPatches, type PendingBlock } from '../generation/pendingDecorations';

export interface ChunkPatch {
  cx: number;
  cz: number;
  blocks: PendingBlock[];
}

export interface ChunkWorkerResponse {
  cx: number;
  cz: number;
  blocks: ArrayBuffer;
  mesh: MeshData;
  patches: ChunkPatch[];
}
```

Update `processChunk` to call `markGenerated` and `collectPatches`:

```typescript
export function processChunk(req: ChunkWorkerRequest): ChunkWorkerResponse {
  const chunk = new Chunk(req.cx, req.cz);
  generateTerrain(chunk, req.seed);
  markGenerated(req.cx, req.cz);
  const patches = collectPatches();
  const mesh = buildChunkMesh(chunk);
  const blocks = chunk.serialize();
  return { cx: req.cx, cz: req.cz, blocks, mesh, patches };
}
```

- [ ] **Step 2: Handle patches in chunkLoader.ts**

In `handleChunkGenerated`, after setting the chunk in ChunkManager, apply any patches:

```typescript
export function handleChunkGenerated(
  state: ChunkLoaderState,
  r: ChunkWorkerResponse,
  cm: ChunkManager,
  bus: EventBus,
): void {
  const chunk = Chunk.deserialize(r.cx, r.cz, r.blocks);
  cm.set(r.cx, r.cz, chunk);
  state.pending.delete(`${r.cx},${r.cz}`);
  bus.emit('ChunkMeshed', { cx: r.cx, cz: r.cz, data: r.mesh });

  // Apply patches to already-generated neighbor chunks
  if (r.patches) {
    for (const patch of r.patches) {
      const target = cm.get(patch.cx, patch.cz);
      if (!target) continue;
      for (const block of patch.blocks) {
        if (target.getBlock(block.lx, block.ly, block.lz) === 0) {
          // AIR
          target.setBlock(block.lx, block.ly, block.lz, block.type);
        }
      }
      // Re-mesh the patched chunk
      const neighbors = getNeighbors(cm, patch.cx, patch.cz);
      bus.emit('ChunkMeshed', {
        cx: patch.cx,
        cz: patch.cz,
        data: buildChunkMesh(target, neighbors),
      });
    }
  }

  if (r.cx === 0 && r.cz === 0) state.onSpawnChunkReady?.();
}
```

- [ ] **Step 3: Wire applyPendingDecorations into terrainGenerator**

In `src/world/generation/terrainGenerator.ts`, import and call after fillVoxels:

```typescript
import { applyPendingDecorations } from './pendingDecorations';

export function generateTerrain(chunk: Chunk, seed: number): void {
  const noise = new NoiseGenerator(seed);
  const caveNoise = new NoiseGenerator(seed + 1);
  const tempNoise = new NoiseGenerator(seed + 2);
  const humidNoise = new NoiseGenerator(seed + 3);

  const cols = computeColumns(chunk.cx, chunk.cz, noise, tempNoise, humidNoise);
  fillVoxels(chunk, noise, caveNoise, cols);
  applyPendingDecorations(chunk.cx, chunk.cz, chunk.blocks);
  dressCaveFloors(chunk, noise);
  placeTrees(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes);
  placeFlora(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes);
}
```

- [ ] **Step 4: Verify game loads and chunks generate**

Run: `npm run dev`
Expected: Game loads, chunks generate. No visual change yet (trees still use old setV).

- [ ] **Step 5: Commit**

```bash
git add src/world/workers/chunkWorker.ts src/world/chunkLoader.ts src/world/generation/terrainGenerator.ts
git commit -m "feat: integrate pending decorations into worker pipeline with patch support"
```

---

### Task 4: Update Tree Generators to Use setVGlobal

**Files:**

- Modify: `src/world/generation/treeGenerator.ts`
- Modify: `src/world/generation/decorationGenerator.ts`

- [ ] **Step 1: Refactor treeGenerator to accept chunk coords and use setVGlobal**

Replace all `setV`/`setVIfAir` calls in `src/world/generation/treeGenerator.ts` with `setVGlobal`:

```typescript
import { BlockType } from '../block/blockType';
import { setVGlobal } from './pendingDecorations';

export function placeOakTree(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setVGlobal(voxels, cx, cz, lx, y, lz, BlockType.WOOD_OAK);
  placeRoundedCanopy(voxels, cx, cz, lx, top, lz, BlockType.LEAVES_OAK);
}

export function placeBirchTree(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setVGlobal(voxels, cx, cz, lx, y, lz, BlockType.WOOD_BIRCH);
  placeRoundedCanopy(voxels, cx, cz, lx, top, lz, BlockType.LEAVES_BIRCH);
}

function placeRoundedCanopy(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  top: number,
  lz: number,
  leaf: BlockType,
): void {
  for (let dy = -1; dy <= 2; dy++) {
    const r = dy >= 1 ? 1 : 2;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        setVGlobal(voxels, cx, cz, lx + dx, top + dy, lz + dz, leaf, true);
      }
    }
  }
}

export function placeSpruceTree(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++)
    setVGlobal(voxels, cx, cz, lx, y, lz, BlockType.WOOD_SPRUCE);
  placeConicalCanopy(voxels, cx, cz, lx, top, lz, surf);
}

function placeConicalCanopy(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  top: number,
  lz: number,
  surf: number,
): void {
  const layers: [number, number][] = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-2, 2],
    [-3, 2],
    [-4, 3],
    [-5, 3],
  ];
  for (const [dy, r] of layers) {
    const ly = top + dy;
    if (ly <= surf) continue;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r >= 3 && Math.abs(dx) === r && Math.abs(dz) === r) continue;
        setVGlobal(voxels, cx, cz, lx + dx, ly, lz + dz, BlockType.LEAVES_SPRUCE, true);
      }
    }
  }
}

export function placeCactus(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  lx: number,
  surf: number,
  lz: number,
  height: number,
): void {
  for (let dy = 1; dy <= height; dy++) {
    setVGlobal(voxels, cx, cz, lx, surf + dy, lz, BlockType.CACTUS);
  }
}
```

- [ ] **Step 2: Update decorationGenerator to pass cx, cz to tree functions**

In `src/world/generation/decorationGenerator.ts`, update `placeTreeForBiome` and `placeTrees`:

The `placeTrees` function already has `cx, cz`. Pass them through to `placeTreeForBiome`, then to each tree function. Update the signature:

```typescript
function placeTreeForBiome(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  x: number,
  surf: number,
  z: number,
  biome: Biome,
  r1: number,
  r2: number,
): void {
  switch (biome) {
    case Biome.FOREST:
      if (r1 < 0.055) placeOakTree(voxels, cx, cz, x, surf, z, 4 + Math.floor(r2 * 3));
      break;
    case Biome.BIRCH_FOREST:
      if (r1 < 0.065) placeBirchTree(voxels, cx, cz, x, surf, z, 5 + Math.floor(r2 * 3));
      break;
    case Biome.TAIGA:
      if (r1 < 0.07) placeSpruceTree(voxels, cx, cz, x, surf, z, 6 + Math.floor(r2 * 4));
      break;
    case Biome.SNOW:
      if (r1 < 0.035) placeSpruceTree(voxels, cx, cz, x, surf, z, 5 + Math.floor(r2 * 4));
      break;
    case Biome.PLAINS:
      if (r1 < 0.012) placeOakTree(voxels, cx, cz, x, surf, z, 4 + Math.floor(r2 * 2));
      break;
    case Biome.DESERT:
      if (r1 < 0.018) placeCactus(voxels, cx, cz, x, surf, z, 1 + Math.floor(r2 * 3));
      break;
  }
}
```

And in the `placeTrees` loop, pass `cx, cz`:

```typescript
placeTreeForBiome(voxels, cx, cz, x, surf, z, biome, r1, r2);
```

- [ ] **Step 3: Verify trees no longer get cut at chunk boundaries**

Run: `npm run dev`
Walk to chunk boundaries in a forest biome. Trees near edges should now have complete canopies.

- [ ] **Step 4: Commit**

```bash
git add src/world/generation/treeGenerator.ts src/world/generation/decorationGenerator.ts
git commit -m "fix: trees no longer truncated at chunk boundaries via setVGlobal"
```

---

## Chunk 2: Biome Blending, Mountains & Rivers

### Task 5: Add MOUNTAIN Biome

**Files:**

- Modify: `src/world/generation/biome.ts`

- [ ] **Step 1: Add MOUNTAIN to enum and settings**

In `biome.ts`, add to the `Biome` enum:

```typescript
export enum Biome {
  PLAINS = 0,
  FOREST = 1,
  BIRCH_FOREST = 2,
  TAIGA = 3,
  SNOW = 4,
  DESERT = 5,
  MESA = 6,
  MOUNTAIN = 7,
}
```

Add settings:

```typescript
  [Biome.MOUNTAIN]: {
    surfaceBlock: BlockType.STONE,
    subsurfaceBlock: BlockType.STONE,
    treeChance: 0.01,
    floraChance: 0,
    heightBase: 28,
    heightRange: 22,
  },
```

- [ ] **Step 2: Add continentalness noise and mountain classification**

Update `sampleBiome` to accept an optional continentalness noise generator and override biome when high:

```typescript
export function sampleBiome(
  wx: number,
  wz: number,
  tempNoise: NoiseGenerator,
  humidNoise: NoiseGenerator,
  continentalNoise?: NoiseGenerator,
): Biome {
  // Mountain override
  if (continentalNoise) {
    const c = continentalNoise.raw2D(wx / 900, wz / 900);
    if (c > 0.45) return Biome.MOUNTAIN;
  }
  const temp = tempNoise.raw2D(wx / 600, wz / 600);
  const humid = humidNoise.raw2D(wx / 500 + 200, wz / 500 + 200);
  return classifyBiome(temp, humid);
}
```

- [ ] **Step 3: Handle mountain surface blocks by altitude**

Add a helper for altitude-dependent surface block in mountains. In `biome.ts`:

```typescript
/** Get the surface block for a biome, accounting for altitude. */
export function getSurfaceBlock(biome: Biome, surfaceY: number, underwater: boolean): BlockType {
  if (underwater) {
    return biome === Biome.MESA ? BlockType.RED_SAND : BlockType.SAND;
  }
  if (biome === Biome.MOUNTAIN) {
    if (surfaceY > 48) return BlockType.SNOW_BLOCK;
    if (surfaceY > 40) return BlockType.STONE;
    return BlockType.GRASS;
  }
  return getBiomeSettings(biome).surfaceBlock;
}
```

- [ ] **Step 4: Commit**

```bash
git add src/world/generation/biome.ts
git commit -m "feat: add MOUNTAIN biome with altitude-dependent surface blocks"
```

---

### Task 6: Biome Blending in Terrain Generator

**Files:**

- Modify: `src/world/generation/terrainGenerator.ts`

- [ ] **Step 1: Create continentalness noise in generateTerrain**

Add `seed + 5` noise and pass to `computeColumns`:

```typescript
export function generateTerrain(chunk: Chunk, seed: number): void {
  const noise = new NoiseGenerator(seed);
  const caveNoise = new NoiseGenerator(seed + 1);
  const tempNoise = new NoiseGenerator(seed + 2);
  const humidNoise = new NoiseGenerator(seed + 3);
  const continentalNoise = new NoiseGenerator(seed + 5);

  const cols = computeColumns(chunk.cx, chunk.cz, noise, tempNoise, humidNoise, continentalNoise);
  fillVoxels(chunk, noise, caveNoise, cols);
  applyPendingDecorations(chunk.cx, chunk.cz, chunk.blocks);
  dressCaveFloors(chunk, noise);
  placeTrees(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes);
  placeFlora(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes);
}
```

- [ ] **Step 2: Implement biome blending in computeColumns**

Replace the `computeColumns` function to blend height parameters from neighboring biomes in a 4-block radius:

```typescript
const BLEND_RADIUS = 4;

function computeColumns(
  cx: number,
  cz: number,
  noise: NoiseGenerator,
  tempNoise: NoiseGenerator,
  humidNoise: NoiseGenerator,
  continentalNoise: NoiseGenerator,
): ColumnData {
  const size = CHUNK_WIDTH * CHUNK_DEPTH;
  const surface = new Int32Array(size);
  const biomes = new Uint8Array(size);
  const ravBot = new Int32Array(size).fill(-1);
  const ravTop = new Int32Array(size).fill(-1);

  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = cx * CHUNK_WIDTH + x;
      const wz = cz * CHUNK_DEPTH + z;
      const idx = x + z * CHUNK_WIDTH;

      // Center biome (used for block types, trees, flora)
      const biome = sampleBiome(wx, wz, tempNoise, humidNoise, continentalNoise);
      biomes[idx] = biome;

      // Blended height: average heightBase/heightRange over 9x9 neighborhood
      let blendBase = 0;
      let blendRange = 0;
      let count = 0;
      for (let dz = -BLEND_RADIUS; dz <= BLEND_RADIUS; dz++) {
        for (let dx = -BLEND_RADIUS; dx <= BLEND_RADIUS; dx++) {
          const nb = sampleBiome(wx + dx, wz + dz, tempNoise, humidNoise, continentalNoise);
          const s = getBiomeSettings(nb);
          blendBase += s.heightBase;
          blendRange += s.heightRange;
          count++;
        }
      }
      blendBase /= count;
      blendRange /= count;

      surface[idx] = computeSurfaceHeightBlended(wx, wz, blendBase, blendRange, noise);

      const rv = ravineRange(wx, wz, surface[idx], noise);
      if (rv) {
        ravBot[idx] = rv[0];
        ravTop[idx] = rv[1];
      }
    }
  }

  return { surface, biomes, ravBot, ravTop };
}
```

- [ ] **Step 3: Add computeSurfaceHeightBlended function**

```typescript
function computeSurfaceHeightBlended(
  wx: number,
  wz: number,
  heightBase: number,
  heightRange: number,
  noise: NoiseGenerator,
): number {
  const continental = noise.fbm2D(wx / 512, wz / 512, 2, 0.5) * 0.35;
  const medium = noise.fbm2D(wx / 140, wz / 140, 3, 0.5) * 0.35;
  const detail = noise.fbm2D(wx / 45, wz / 45, 3, 0.5) * 0.3;
  const t = (continental + medium + detail + 1) * 0.5;

  const surf = Math.round(heightBase + t * heightRange);
  return Math.min(surf, CHUNK_HEIGHT - 4);
}
```

Remove or keep the old `computeSurfaceHeight` (it's no longer called).

- [ ] **Step 4: Update surfaceBlock call to use altitude-aware function**

In `terrainGenerator.ts`, update the `surfaceBlock` function to use the new `getSurfaceBlock` from `biome.ts`:

```typescript
import { Biome, sampleBiome, getBiomeSettings, getSurfaceBlock } from './biome';

function surfaceBlock(biome: Biome, underwater: boolean, surfaceY: number): BlockType {
  return getSurfaceBlock(biome, surfaceY, underwater);
}
```

Update the call in `computeBlock` to pass `surf`:

```typescript
if (y === surf) return surfaceBlock(biome, underwater, surf);
```

- [ ] **Step 5: Verify smooth terrain transitions**

Run: `npm run dev`
Walk between biomes. Height transitions should be gradual over ~8 blocks instead of abrupt.

- [ ] **Step 6: Commit**

```bash
git add src/world/generation/terrainGenerator.ts
git commit -m "feat: biome blending for smooth terrain transitions + mountain integration"
```

---

### Task 7: River Generation

**Files:**

- Create: `src/world/generation/riverGenerator.ts`
- Modify: `src/world/generation/terrainGenerator.ts`

- [ ] **Step 1: Create riverGenerator.ts**

```typescript
import { NoiseGenerator } from '../../core/math/noise';
import { SEA_LEVEL } from '../../core/utils/constants';

export interface RiverData {
  isRiver: boolean;
  isBank: boolean;
  bedBlock: 'sand' | 'gravel';
  isDry: boolean;
  carveFactor: number; // 0-1, multiplied by carve depth
}

/**
 * Detect if a column is a river, bank, or neither.
 */
export function sampleRiver(
  wx: number,
  wz: number,
  surfaceY: number,
  riverNoise: NoiseGenerator,
  riverWidthNoise: NoiseGenerator,
): RiverData {
  const riverValue = Math.abs(riverNoise.fbm2D(wx / 800, wz / 800, 3, 0.5));
  const widthMod = riverWidthNoise.raw2D(wx / 200, wz / 200) * 0.5 + 0.5;
  const threshold = 0.015 + widthMod * 0.015;

  // Mountain fade-out: smooth from Y=35 to Y=40
  const carveFactor = Math.max(0, Math.min(1, (40 - surfaceY) / 5));

  const isRiver = riverValue < threshold && carveFactor > 0;
  const isBank = !isRiver && riverValue < threshold * 1.8 && carveFactor > 0;

  // Bed block determined by noise
  const bedNoise = riverWidthNoise.raw2D(wx / 30 + 500, wz / 30 + 500);
  const bedBlock = bedNoise > 0.2 ? 'sand' : 'gravel';

  return { isRiver, isBank, bedBlock, isDry: false, carveFactor };
}

/** Get the Y level to carve river bed down to. */
export function getRiverBedY(carveFactor: number): number {
  return Math.floor(SEA_LEVEL - 2 * carveFactor);
}
```

- [ ] **Step 2: Integrate rivers into terrainGenerator**

Add river noise generators in `generateTerrain`:

```typescript
const riverNoise = new NoiseGenerator(seed + 4);
const riverWidthNoise = new NoiseGenerator(seed + 6);
```

Pass them to `computeColumns`. Add `isRiver` and `isBank` arrays to `ColumnData`:

```typescript
interface ColumnData {
  surface: Int32Array;
  biomes: Uint8Array;
  ravBot: Int32Array;
  ravTop: Int32Array;
  isRiver: Uint8Array; // 1 = river, 0 = no
  isBank: Uint8Array; // 1 = bank, 0 = no
  riverBedY: Int32Array;
}
```

In `computeColumns`, after computing surface height, sample river:

```typescript
const river = sampleRiver(wx, wz, surface[idx], riverNoise, riverWidthNoise);
isRiver[idx] = river.isRiver ? 1 : 0;
isBank[idx] = river.isBank ? 1 : 0;
riverBedY[idx] = getRiverBedY(river.carveFactor);
```

- [ ] **Step 3: Apply river carving in fillColumn**

In `fillColumn`, after the existing logic, if the column is a river:

```typescript
function fillColumn(
  chunk: Chunk,
  x: number,
  z: number,
  surf: number,
  biome: Biome,
  rBot: number,
  rTop: number,
  isRiver: boolean,
  isBank: boolean,
  riverBedY: number,
  noise: NoiseGenerator,
  caveNoise: NoiseGenerator,
): void {
  const wx = chunk.cx * CHUNK_WIDTH + x;
  const wz = chunk.cz * CHUNK_DEPTH + z;
  const underwater = surf <= SEA_LEVEL;

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    let block = computeBlock(wx, y, wz, surf, biome, underwater, rBot, rTop, noise, caveNoise);

    // River carving
    if (isRiver && y > riverBedY && y <= surf && y >= SEA_LEVEL - 2) {
      if (y === riverBedY + 1) {
        // River bed
        const bedNoise = noise.raw2D(wx / 30 + 500, wz / 30 + 500);
        block = bedNoise > 0.2 ? BlockType.SAND : BlockType.GRAVEL;
      } else if (y <= SEA_LEVEL) {
        // Dry rivers in desert/mesa, water otherwise
        block = biome === Biome.DESERT || biome === Biome.MESA ? BlockType.AIR : BlockType.WATER;
      } else {
        block = BlockType.AIR;
      }
    }

    // Bank surface override
    if (isBank && y === surf && !underwater) {
      block = BlockType.SAND;
    }

    if (block !== BlockType.AIR) {
      chunk.setBlock(x, y, z, block);
    }
  }
}
```

Update the `fillVoxels` call to pass river data from `ColumnData`.

- [ ] **Step 4: Verify rivers appear**

Run: `npm run dev`
Explore the world. Rivers should appear as winding water channels with sandy banks.

- [ ] **Step 5: Commit**

```bash
git add src/world/generation/riverGenerator.ts src/world/generation/terrainGenerator.ts
git commit -m "feat: procedural river generation with sinuous noise-based channels"
```

---

## Chunk 3: Structure Generation

### Task 8: Structure Generator Framework

**Files:**

- Create: `src/world/generation/structureGenerator.ts`

- [ ] **Step 1: Create the structure generator module**

```typescript
import { CHUNK_WIDTH, CHUNK_DEPTH, SEA_LEVEL } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { Biome, getBiomeSettings } from './biome';
import { columnHash } from './helpers';
import { setVGlobal } from './pendingDecorations';
import {
  buildWell,
  buildFarm,
  buildVillage,
  buildLumberCamp,
  buildCabin,
  buildHamlet,
  buildTotem,
  buildWatchtower,
  buildOutpost,
  buildIgloo,
  buildChalet,
  buildSnowVillage,
  buildGiantCactus,
  buildDesertTemple,
  buildOasis,
  buildRuin,
  buildAbandonedMine,
  buildPueblo,
  buildCairn,
  buildRefuge,
  buildMonastery,
  buildDungeon,
  type StructureBlock,
} from './structureBlueprints';

interface StructureInfo {
  originWx: number;
  originWz: number;
  sizeX: number;
  sizeZ: number;
  level: 'A' | 'B' | 'C';
  biome: Biome;
}

const REGION_SIZE = 4; // 4x4 chunks per region

/**
 * Determine if a region has a structure and return its info.
 * Returns null if no structure in this region.
 */
export function getRegionStructure(
  rx: number,
  rz: number,
  seed: number,
  biomeAt: (wx: number, wz: number) => Biome,
  surfaceAt: (wx: number, wz: number) => number,
): StructureInfo | null {
  const hash = columnHash(rx * 7877, rz * 7919, seed + 999);
  const roll = (hash & 0xffff) / 0xffff;

  let level: 'A' | 'B' | 'C';
  if (roll < 0.1) level = 'C';
  else if (roll < 0.35) level = 'B';
  else if (roll < 0.75) level = 'A';
  else return null;

  // Structure origin: center of region with small noise offset
  const centerWx = rx * REGION_SIZE * CHUNK_WIDTH + (REGION_SIZE * CHUNK_WIDTH) / 2;
  const centerWz = rz * REGION_SIZE * CHUNK_DEPTH + (REGION_SIZE * CHUNK_DEPTH) / 2;
  const offsetX = ((hash >>> 8) & 0xf) - 8;
  const offsetZ = ((hash >>> 12) & 0xf) - 8;
  const originWx = centerWx + offsetX;
  const originWz = centerWz + offsetZ;

  const biome = biomeAt(originWx, originWz);
  const size = getStructureSize(biome, level);

  return {
    originWx,
    originWz,
    sizeX: size[0],
    sizeZ: size[1],
    level,
    biome,
  };
}

function getStructureSize(biome: Biome, level: 'A' | 'B' | 'C'): [number, number] {
  const sizes: Record<string, [number, number]> = {
    A: [5, 5],
    B: [8, 8],
    C: [32, 32],
  };
  // Use defaults, specific overrides for known structures
  if (level === 'C') {
    if (biome === Biome.SNOW) return [28, 28];
    if (biome === Biome.DESERT) return [24, 24];
    if (biome === Biome.MESA) return [20, 20];
    if (biome === Biome.MOUNTAIN) return [24, 24];
    if (biome === Biome.FOREST || biome === Biome.BIRCH_FOREST) return [24, 24];
    if (biome === Biome.TAIGA) return [20, 20];
    return [32, 32]; // PLAINS
  }
  if (level === 'B') {
    if (biome === Biome.DESERT) return [10, 10];
    return [8, 8];
  }
  return [5, 5];
}

/**
 * Check if a local column (x, z) in chunk (cx, cz) falls within any structure footprint.
 */
export function isInStructureZone(
  wx: number,
  wz: number,
  seed: number,
  biomeAt: (wx: number, wz: number) => Biome,
  surfaceAt: (wx: number, wz: number) => number,
): boolean {
  const rx = Math.floor(wx / (REGION_SIZE * CHUNK_WIDTH));
  const rz = Math.floor(wz / (REGION_SIZE * CHUNK_DEPTH));

  // Check this region and adjacent (structures can overlap region edges)
  for (let drx = -1; drx <= 1; drx++) {
    for (let drz = -1; drz <= 1; drz++) {
      const info = getRegionStructure(rx + drx, rz + drz, seed, biomeAt, surfaceAt);
      if (!info) continue;
      const halfX = Math.floor(info.sizeX / 2);
      const halfZ = Math.floor(info.sizeZ / 2);
      if (
        wx >= info.originWx - halfX &&
        wx < info.originWx + halfX &&
        wz >= info.originWz - halfZ &&
        wz < info.originWz + halfZ
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Place structures for a chunk. Called as pass 5 in the pipeline.
 */
export function placeStructures(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
  biomeAt: (wx: number, wz: number) => Biome,
  surfaceAt: (wx: number, wz: number) => number,
): void {
  const rx = Math.floor(cx / REGION_SIZE);
  const rz = Math.floor(cz / REGION_SIZE);

  // Check this region and adjacent ones
  for (let drx = -1; drx <= 1; drx++) {
    for (let drz = -1; drz <= 1; drz++) {
      const info = getRegionStructure(rx + drx, rz + drz, seed, biomeAt, surfaceAt);
      if (!info) continue;
      placeStructureBlocks(voxels, cx, cz, seed, info, surfaceAt);
    }
  }

  // Underground dungeons
  placeDungeons(voxels, cx, cz, seed);
}

function placeStructureBlocks(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  info: StructureInfo,
  surfaceAt: (wx: number, wz: number) => number,
): void {
  const originY = surfaceAt(info.originWx, info.originWz);
  if (originY <= SEA_LEVEL) return; // Don't place underwater

  // Check max fill depth
  const halfX = Math.floor(info.sizeX / 2);
  const halfZ = Math.floor(info.sizeZ / 2);
  for (let dz = -halfZ; dz < halfZ; dz += Math.max(1, info.sizeZ / 4)) {
    for (let dx = -halfX; dx < halfX; dx += Math.max(1, info.sizeX / 4)) {
      const sy = surfaceAt(info.originWx + dx, info.originWz + dz);
      if (Math.abs(sy - originY) > 8) return; // Too uneven, skip
    }
  }

  // Get blueprint blocks
  const hash = columnHash(info.originWx, info.originWz, seed + 777);
  const blocks = getBlueprint(info.biome, info.level, info.sizeX, info.sizeZ, hash);

  const subsurface = getBiomeSettings(info.biome).subsurfaceBlock;

  // Place blocks
  for (const block of blocks) {
    const wx = info.originWx + block.rx;
    const wz = info.originWz + block.rz;
    const wy = originY + block.ry;

    // Convert to chunk-local coords
    const lx = wx - cx * CHUNK_WIDTH;
    const lz = wz - cz * CHUNK_DEPTH;

    setVGlobal(voxels, cx, cz, lx, wy, lz, block.type);
  }

  // Flatten ground under structure
  for (let dz = -halfZ; dz < halfZ; dz++) {
    for (let dx = -halfX; dx < halfX; dx++) {
      const wx = info.originWx + dx;
      const wz = info.originWz + dz;
      const lx = wx - cx * CHUNK_WIDTH;
      const lz = wz - cz * CHUNK_DEPTH;
      const sy = surfaceAt(wx, wz);

      // Fill below origin
      for (let y = sy + 1; y <= originY; y++) {
        setVGlobal(voxels, cx, cz, lx, y, lz, subsurface);
      }
      // Clear above origin (up to structure max height)
      for (let y = originY + 1; y < originY + 20; y++) {
        // Don't clear if a structure block is there
        // (structure blocks were placed first)
      }
    }
  }
}

function getBlueprint(
  biome: Biome,
  level: 'A' | 'B' | 'C',
  sizeX: number,
  sizeZ: number,
  hash: number,
): StructureBlock[] {
  switch (biome) {
    case Biome.PLAINS:
      if (level === 'A') return buildWell(hash);
      if (level === 'B') return buildFarm(hash);
      return buildVillage(hash);
    case Biome.FOREST:
    case Biome.BIRCH_FOREST:
      if (level === 'A') return buildLumberCamp(hash, biome);
      if (level === 'B') return buildCabin(hash, biome);
      return buildHamlet(hash, biome);
    case Biome.TAIGA:
      if (level === 'A') return buildTotem(hash);
      if (level === 'B') return buildWatchtower(hash);
      return buildOutpost(hash);
    case Biome.SNOW:
      if (level === 'A') return buildIgloo(hash);
      if (level === 'B') return buildChalet(hash);
      return buildSnowVillage(hash);
    case Biome.DESERT:
      if (level === 'A') return buildGiantCactus(hash);
      if (level === 'B') return buildDesertTemple(hash);
      return buildOasis(hash);
    case Biome.MESA:
      if (level === 'A') return buildRuin(hash);
      if (level === 'B') return buildAbandonedMine(hash);
      return buildPueblo(hash);
    case Biome.MOUNTAIN:
      if (level === 'A') return buildCairn(hash);
      if (level === 'B') return buildRefuge(hash);
      return buildMonastery(hash);
    default:
      return [];
  }
}

function placeDungeons(voxels: Uint8Array, cx: number, cz: number, seed: number): void {
  const rx = Math.floor(cx / REGION_SIZE);
  const rz = Math.floor(cz / REGION_SIZE);
  const hash = columnHash(rx * 3571, rz * 4219, seed + 1337);
  const roll = (hash & 0xffff) / 0xffff;
  if (roll >= 0.15) return; // 15% chance

  // Dungeon center within region
  const centerWx = rx * REGION_SIZE * CHUNK_WIDTH + ((hash >>> 4) & 0x3f);
  const centerWz = rz * REGION_SIZE * CHUNK_DEPTH + ((hash >>> 10) & 0x3f);
  const dungeonY = 8 + ((hash >>> 16) & 0x7); // Y = 8-15

  const lx = centerWx - cx * CHUNK_WIDTH;
  const lz = centerWz - cz * CHUNK_DEPTH;

  const blocks = buildDungeon(hash, dungeonY);
  for (const block of blocks) {
    setVGlobal(voxels, cx, cz, lx + block.rx, block.ry, lz + block.rz, block.type);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/world/generation/structureGenerator.ts
git commit -m "feat: structure generator framework with regional grid placement"
```

---

### Task 9: Structure Blueprints

**Files:**

- Create: `src/world/generation/structureBlueprints.ts`

- [ ] **Step 1: Create blueprint types and helper functions**

```typescript
import { BlockType } from '../block/blockType';
import { Biome } from './biome';

export interface StructureBlock {
  rx: number; // relative X from origin
  ry: number; // relative Y from origin (0 = surface level)
  rz: number; // relative Z from origin
  type: BlockType;
}

/** Helper: fill a box of blocks. */
function box(
  blocks: StructureBlock[],
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  type: BlockType,
): void {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++) blocks.push({ rx: x, ry: y, rz: z, type });
}

/** Helper: hollow box (walls only). */
function hollowBox(
  blocks: StructureBlock[],
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  type: BlockType,
): void {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++) {
        if (x === x1 || x === x2 || z === z1 || z === z2 || y === y1 || y === y2)
          blocks.push({ rx: x, ry: y, rz: z, type });
      }
}

/** Helper: floor only. */
function floor(
  blocks: StructureBlock[],
  x1: number,
  y: number,
  z1: number,
  x2: number,
  z2: number,
  type: BlockType,
): void {
  for (let z = z1; z <= z2; z++)
    for (let x = x1; x <= x2; x++) blocks.push({ rx: x, ry: y, rz: z, type });
}

/** Helper: walls only (no floor/ceiling). */
function walls(
  blocks: StructureBlock[],
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  type: BlockType,
): void {
  for (let y = y1; y <= y2; y++)
    for (let z = z1; z <= z2; z++)
      for (let x = x1; x <= x2; x++) {
        if (x === x1 || x === x2 || z === z1 || z === z2)
          blocks.push({ rx: x, ry: y, rz: z, type });
      }
}

/** Helper: column/pillar. */
function pillar(
  blocks: StructureBlock[],
  x: number,
  y1: number,
  y2: number,
  z: number,
  type: BlockType,
): void {
  for (let y = y1; y <= y2; y++) blocks.push({ rx: x, ry: y, rz: z, type });
}
```

- [ ] **Step 2: Implement PLAINS blueprints**

```typescript
// ─── PLAINS ──────────────────────────────────────────────

export function buildWell(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Stone brick base
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE_BRICKS);
  // Walls 1 block high
  walls(b, -2, 1, -2, 2, 1, 2, BlockType.COBBLESTONE);
  // Corner pillars up to 3
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ]) {
    pillar(b, x, 1, 3, z, BlockType.COBBLESTONE);
  }
  // Roof
  floor(b, -2, 3, -2, 2, 2, BlockType.PLANKS_OAK);
  // Water inside
  floor(b, -1, 0, -1, 1, 1, BlockType.WATER);
  return b;
}

export function buildFarm(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Fence perimeter
  for (let x = -4; x <= 4; x++) {
    b.push({ rx: x, ry: 1, rz: -4, type: BlockType.FENCE });
    b.push({ rx: x, ry: 1, rz: 4, type: BlockType.FENCE });
  }
  for (let z = -3; z <= 3; z++) {
    b.push({ rx: -4, ry: 1, rz: z, type: BlockType.FENCE });
    b.push({ rx: 4, ry: 1, rz: z, type: BlockType.FENCE });
  }
  // Farmland rows
  for (let z = -3; z <= 3; z += 2) {
    for (let x = -3; x <= 3; x++) {
      b.push({ rx: x, ry: 0, rz: z, type: BlockType.FARMLAND });
    }
  }
  // Water channel
  for (let x = -3; x <= 3; x++) {
    b.push({ rx: x, ry: 0, rz: 0, type: BlockType.WATER });
  }
  return b;
}

export function buildVillage(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Central well
  b.push(...buildWell(hash));

  // Grass paths radiating from center
  for (let x = -15; x <= 15; x++) {
    b.push({ rx: x, ry: 0, rz: 0, type: BlockType.DIRT });
  }
  for (let z = -15; z <= 15; z++) {
    b.push({ rx: 0, ry: 0, rz: z, type: BlockType.DIRT });
  }

  // 4 houses at cardinal positions
  const housePositions = [
    [-8, -8],
    [8, -8],
    [-8, 8],
    [8, 8],
  ];
  const variation = hash & 0x3;
  for (let i = 0; i < 3 + (variation > 1 ? 1 : 0); i++) {
    const [hx, hz] = housePositions[i];
    // Floor
    floor(b, hx - 2, 0, hz - 2, hx + 2, hz + 2, BlockType.PLANKS_OAK);
    // Walls 3 high
    walls(b, hx - 2, 1, hz - 2, hx + 2, 3, hz + 2, BlockType.PLANKS_OAK);
    // Door opening
    b.push({ rx: hx, ry: 1, rz: hz - 2, type: BlockType.AIR });
    b.push({ rx: hx, ry: 2, rz: hz - 2, type: BlockType.AIR });
    // Roof
    floor(b, hx - 3, 4, hz - 3, hx + 3, hz + 3, BlockType.COBBLESTONE);
    // Window
    b.push({ rx: hx + 2, ry: 2, rz: hz, type: BlockType.GLASS });
    b.push({ rx: hx - 2, ry: 2, rz: hz, type: BlockType.GLASS });
    // Lantern inside
    b.push({ rx: hx, ry: 3, rz: hz, type: BlockType.LANTERN });
  }
  return b;
}
```

- [ ] **Step 3: Implement FOREST / BIRCH_FOREST blueprints**

```typescript
// ─── FOREST / BIRCH_FOREST ──────────────────────────────

export function buildLumberCamp(hash: number, biome: Biome): StructureBlock[] {
  const b: StructureBlock[] = [];
  const log = biome === Biome.BIRCH_FOREST ? BlockType.WOOD_BIRCH : BlockType.WOOD_OAK;
  // Stacked logs
  for (let x = -2; x <= 0; x++) {
    for (let y = 1; y <= 2; y++) {
      b.push({ rx: x, ry: y, rz: 0, type: log });
    }
  }
  // Crafting table
  b.push({ rx: 2, ry: 1, rz: 0, type: BlockType.CRAFTING_TABLE });
  return b;
}

export function buildCabin(hash: number, biome: Biome): StructureBlock[] {
  const b: StructureBlock[] = [];
  const planks = biome === Biome.BIRCH_FOREST ? BlockType.PLANKS_BIRCH : BlockType.PLANKS_OAK;
  const log = biome === Biome.BIRCH_FOREST ? BlockType.WOOD_BIRCH : BlockType.WOOD_OAK;
  // Floor
  floor(b, -3, 0, -3, 3, 3, planks);
  // Log walls
  walls(b, -3, 1, -3, 3, 3, 3, log);
  // Door
  b.push({ rx: 0, ry: 1, rz: -3, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -3, type: BlockType.AIR });
  // Windows
  b.push({ rx: 3, ry: 2, rz: 0, type: BlockType.GLASS });
  b.push({ rx: -3, ry: 2, rz: 0, type: BlockType.GLASS });
  // Roof (sloped with stairs-like steps)
  for (let dx = -4; dx <= 4; dx++) {
    const rh = 4 - Math.abs(dx);
    if (rh > 0) {
      for (let dz = -4; dz <= 4; dz++) {
        b.push({ rx: dx, ry: 3 + rh, rz: dz, type: planks });
      }
    }
  }
  return b;
}

export function buildHamlet(hash: number, biome: Biome): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Path
  for (let x = -10; x <= 10; x++) {
    b.push({ rx: x, ry: 0, rz: 0, type: BlockType.DIRT });
  }
  // 2-3 cabins along path
  const count = 2 + (hash & 1);
  const positions = [
    [-6, -5],
    [6, -5],
    [0, 6],
  ];
  for (let i = 0; i < count; i++) {
    const [ox, oz] = positions[i];
    const cabin = buildCabin(hash + i, biome);
    for (const bl of cabin) {
      b.push({ rx: bl.rx + ox, ry: bl.ry, rz: bl.rz + oz, type: bl.type });
    }
  }
  // Fences along path
  for (let x = -10; x <= 10; x += 3) {
    b.push({ rx: x, ry: 1, rz: 1, type: BlockType.FENCE });
    b.push({ rx: x, ry: 1, rz: -1, type: BlockType.FENCE });
  }
  return b;
}
```

- [ ] **Step 4: Implement TAIGA blueprints**

```typescript
// ─── TAIGA ───────────────────────────────────────────────

export function buildTotem(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  pillar(b, 0, 1, 5, 0, BlockType.WOOD_SPRUCE);
  // Decorative arms
  b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.WOOD_SPRUCE });
  b.push({ rx: 1, ry: 3, rz: 0, type: BlockType.WOOD_SPRUCE });
  b.push({ rx: 0, ry: 5, rz: 0, type: BlockType.LEAVES_SPRUCE });
  return b;
}

export function buildWatchtower(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // 4 corner pillars
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ]) {
    pillar(b, x, 1, 8, z, BlockType.WOOD_SPRUCE);
  }
  // Platform at top
  floor(b, -3, 8, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  // Railing
  walls(b, -3, 9, -3, 3, 9, 3, BlockType.FENCE);
  // Ladder
  pillar(b, 0, 1, 7, -2, BlockType.LADDER);
  // Roof
  floor(b, -2, 10, -2, 2, 2, BlockType.PLANKS_SPRUCE);
  return b;
}

export function buildOutpost(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Palisade walls (fence perimeter)
  for (let x = -9; x <= 9; x++) {
    pillar(b, x, 1, 3, -9, BlockType.FENCE);
    pillar(b, x, 1, 3, 9, BlockType.FENCE);
  }
  for (let z = -8; z <= 8; z++) {
    pillar(b, -9, 1, 3, z, BlockType.FENCE);
    pillar(b, 9, 1, 3, z, BlockType.FENCE);
  }
  // Gate opening
  b.push({ rx: 0, ry: 1, rz: -9, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -9, type: BlockType.AIR });
  // 2 corner towers
  for (const [tx, tz] of [
    [-8, -8],
    [8, 8],
  ]) {
    const tower = buildWatchtower(hash);
    for (const bl of tower) {
      b.push({ rx: bl.rx + tx, ry: bl.ry, rz: bl.rz + tz, type: bl.type });
    }
  }
  // Interior building
  floor(b, -3, 0, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  walls(b, -3, 1, -3, 3, 3, 3, BlockType.WOOD_SPRUCE);
  floor(b, -3, 4, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  return b;
}
```

- [ ] **Step 5: Implement SNOW blueprints**

```typescript
// ─── SNOW ────────────────────────────────────────────────

export function buildIgloo(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Dome shape using snow blocks
  const r = 2;
  for (let dy = 0; dy <= 2; dy++) {
    const layerR = dy === 2 ? 1 : r - dy + 1;
    for (let dx = -layerR; dx <= layerR; dx++) {
      for (let dz = -layerR; dz <= layerR; dz++) {
        if (dx * dx + dz * dz <= layerR * layerR + 1) {
          // Shell only
          if (dy === 0 || dy === 2 || Math.abs(dx) === layerR || Math.abs(dz) === layerR) {
            b.push({ rx: dx, ry: dy + 1, rz: dz, type: BlockType.SNOW_BLOCK });
          }
        }
      }
    }
  }
  // Door
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.AIR });
  // Floor
  floor(b, -2, 0, -2, 2, 2, BlockType.SNOW_BLOCK);
  return b;
}

export function buildChalet(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Floor
  floor(b, -3, 0, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  // Spruce walls
  walls(b, -3, 1, -3, 3, 4, 3, BlockType.WOOD_SPRUCE);
  // Door
  b.push({ rx: 0, ry: 1, rz: -3, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -3, type: BlockType.AIR });
  // Windows
  b.push({ rx: 3, ry: 2, rz: 0, type: BlockType.GLASS });
  b.push({ rx: -3, ry: 2, rz: 0, type: BlockType.GLASS });
  // Roof
  for (let dx = -4; dx <= 4; dx++) {
    const rh = 4 - Math.abs(dx);
    if (rh > 0) {
      for (let dz = -4; dz <= 4; dz++) {
        b.push({ rx: dx, ry: 4 + rh, rz: dz, type: BlockType.PLANKS_SPRUCE });
      }
    }
  }
  // Chimney
  pillar(b, 2, 5, 8, 2, BlockType.COBBLESTONE);
  return b;
}

export function buildSnowVillage(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Snow paths
  for (let x = -12; x <= 12; x++) {
    b.push({ rx: x, ry: 0, rz: 0, type: BlockType.SNOW_BLOCK });
  }
  // 3-4 chalets
  const positions = [
    [-7, -6],
    [7, -6],
    [-7, 6],
    [7, 6],
  ];
  const count = 3 + (hash & 1);
  for (let i = 0; i < count; i++) {
    const chalet = buildChalet(hash + i);
    const [ox, oz] = positions[i];
    for (const bl of chalet) {
      b.push({ rx: bl.rx + ox, ry: bl.ry, rz: bl.rz + oz, type: bl.type });
    }
  }
  // Lanterns along path
  for (let x = -10; x <= 10; x += 5) {
    b.push({ rx: x, ry: 1, rz: 1, type: BlockType.LANTERN });
  }
  return b;
}
```

- [ ] **Step 6: Implement DESERT blueprints**

```typescript
// ─── DESERT ──────────────────────────────────────────────

export function buildGiantCactus(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const h = 4 + (hash & 0x3);
  pillar(b, 0, 1, h, 0, BlockType.CACTUS);
  // Arms
  if (h > 4) {
    b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.CACTUS });
    b.push({ rx: -1, ry: 4, rz: 0, type: BlockType.CACTUS });
  }
  b.push({ rx: 1, ry: h - 1, rz: 0, type: BlockType.CACTUS });
  return b;
}

export function buildDesertTemple(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Base platform
  floor(b, -4, 0, -4, 4, 4, BlockType.SANDSTONE);
  // Walls
  walls(b, -4, 1, -4, 4, 5, 4, BlockType.SANDSTONE);
  // Corner pillars taller
  for (const [x, z] of [
    [-4, -4],
    [4, -4],
    [-4, 4],
    [4, 4],
  ]) {
    pillar(b, x, 5, 7, z, BlockType.SANDSTONE);
  }
  // Entrance
  b.push({ rx: 0, ry: 1, rz: -4, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -4, type: BlockType.AIR });
  b.push({ rx: 0, ry: 3, rz: -4, type: BlockType.AIR });
  // Roof
  floor(b, -4, 6, -4, 4, 4, BlockType.SANDSTONE);
  // Hidden chamber below
  hollowBox(b, -2, -4, -2, 2, -1, 2, BlockType.SANDSTONE);
  return b;
}

export function buildOasis(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Water pool (circular)
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      if (dx * dx + dz * dz <= 10) {
        b.push({ rx: dx, ry: 0, rz: dz, type: BlockType.WATER });
      }
    }
  }
  // Sand banks
  for (let dx = -5; dx <= 5; dx++) {
    for (let dz = -5; dz <= 5; dz++) {
      const d = dx * dx + dz * dz;
      if (d > 10 && d <= 25) {
        b.push({ rx: dx, ry: 0, rz: dz, type: BlockType.SAND });
      }
    }
  }
  // Palm trees (oak logs + leaves)
  for (const [px, pz] of [
    [5, 0],
    [-5, 3],
    [0, -6],
  ]) {
    pillar(b, px, 1, 5, pz, BlockType.WOOD_OAK);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) + Math.abs(dz) <= 2) {
          b.push({ rx: px + dx, ry: 6, rz: pz + dz, type: BlockType.LEAVES_OAK });
        }
      }
    }
  }
  // Tent
  for (let dx = 7; dx <= 10; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      b.push({ rx: dx, ry: 1, rz: dz, type: BlockType.FENCE });
    }
    b.push({ rx: dx, ry: 2, rz: 0, type: BlockType.WOOL });
  }
  floor(b, 7, 3, -2, 10, 2, BlockType.WOOL);
  return b;
}
```

- [ ] **Step 7: Implement MESA blueprints**

```typescript
// ─── MESA ────────────────────────────────────────────────

export function buildRuin(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Broken walls
  for (let x = -2; x <= 2; x++) {
    const h = 1 + (((hash + x) >>> 0) & 1);
    pillar(b, x, 1, h, -2, BlockType.RED_SANDSTONE);
  }
  for (let z = -1; z <= 2; z++) {
    const h = 1 + (((hash + z) >>> 0) & 1);
    pillar(b, -2, 1, h, z, BlockType.RED_SANDSTONE);
  }
  return b;
}

export function buildAbandonedMine(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Entrance frame
  pillar(b, -1, 1, 3, 0, BlockType.WOOD_OAK);
  pillar(b, 1, 1, 3, 0, BlockType.WOOD_OAK);
  b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  b.push({ rx: 0, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  b.push({ rx: 1, ry: 3, rz: 0, type: BlockType.PLANKS_OAK });
  // Tunnel going in (air carved)
  for (let dz = 1; dz <= 4; dz++) {
    b.push({ rx: 0, ry: 1, rz: dz, type: BlockType.AIR });
    b.push({ rx: 0, ry: 2, rz: dz, type: BlockType.AIR });
    if (dz % 2 === 0) {
      pillar(b, -1, 1, 3, dz, BlockType.WOOD_OAK);
      pillar(b, 1, 1, 3, dz, BlockType.WOOD_OAK);
      b.push({ rx: 0, ry: 3, rz: dz, type: BlockType.PLANKS_OAK });
    }
  }
  return b;
}

export function buildPueblo(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Terraced buildings
  for (let tier = 0; tier < 3; tier++) {
    const size = 8 - tier * 2;
    const ox = tier * 2;
    const oy = tier * 3;
    floor(b, ox - size / 2, oy, -size / 2, ox + size / 2, size / 2, BlockType.RED_SANDSTONE);
    walls(
      b,
      ox - size / 2,
      oy + 1,
      -size / 2,
      ox + size / 2,
      oy + 2,
      size / 2,
      BlockType.RED_SANDSTONE,
    );
    // Door opening on front
    b.push({ rx: ox, ry: oy + 1, rz: -size / 2, type: BlockType.AIR });
    b.push({ rx: ox, ry: oy + 2, rz: -size / 2, type: BlockType.AIR });
  }
  // Ladders between tiers
  pillar(b, 3, 1, 8, 0, BlockType.LADDER);
  return b;
}
```

- [ ] **Step 8: Implement MOUNTAIN blueprints and dungeon**

```typescript
// ─── MOUNTAIN ────────────────────────────────────────────

export function buildCairn(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Stacked cobblestone pyramid
  for (let dy = 0; dy < 4; dy++) {
    const r = 2 - dy;
    if (r < 0) {
      b.push({ rx: 0, ry: dy + 1, rz: 0, type: BlockType.COBBLESTONE });
      continue;
    }
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        b.push({ rx: dx, ry: dy + 1, rz: dz, type: BlockType.COBBLESTONE });
      }
    }
  }
  return b;
}

export function buildRefuge(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Stone walls
  floor(b, -2, 0, -2, 2, 2, BlockType.STONE);
  walls(b, -2, 1, -2, 2, 3, 2, BlockType.STONE);
  // Door
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -2, type: BlockType.AIR });
  // Roof
  floor(b, -3, 4, -3, 3, 3, BlockType.COBBLESTONE);
  // Fireplace (cobblestone chimney)
  pillar(b, 2, 1, 5, 2, BlockType.COBBLESTONE);
  return b;
}

export function buildMonastery(hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Courtyard walls
  walls(b, -10, 1, -10, 10, 4, 10, BlockType.STONE_BRICKS);
  // Gate
  b.push({ rx: 0, ry: 1, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -10, type: BlockType.AIR });
  b.push({ rx: 0, ry: 3, rz: -10, type: BlockType.AIR });
  // Main building
  floor(b, -5, 0, 2, 5, 8, BlockType.STONE_BRICKS);
  walls(b, -5, 1, 2, 5, 5, 8, BlockType.STONE_BRICKS);
  floor(b, -5, 6, 2, 5, 8, BlockType.STONE_BRICKS);
  // Tower
  walls(b, -2, 1, -8, 2, 8, -4, BlockType.STONE_BRICKS);
  floor(b, -2, 9, -8, 2, -4, BlockType.STONE_BRICKS);
  // Windows
  for (let y = 3; y <= 7; y += 2) {
    b.push({ rx: 2, ry: y, rz: -6, type: BlockType.GLASS });
    b.push({ rx: -2, ry: y, rz: -6, type: BlockType.GLASS });
  }
  return b;
}

// ─── DUNGEON ─────────────────────────────────────────────

export function buildDungeon(hash: number, baseY: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  // Room: 7x7x5 in stone bricks
  hollowBox(b, -3, baseY, -3, 3, baseY + 4, 3, BlockType.STONE_BRICKS);
  // Interior air
  box(b, -2, baseY + 1, -2, 2, baseY + 3, 2, BlockType.AIR);
  // Mossy accents on floor
  for (let dx = -2; dx <= 2; dx += 2) {
    for (let dz = -2; dz <= 2; dz += 2) {
      b.push({ rx: dx, ry: baseY, rz: dz, type: BlockType.MOSSY_STONE_BRICKS });
    }
  }
  // Doorways on 2 sides
  for (const [dx, dz] of [
    [0, -3],
    [0, 3],
  ]) {
    b.push({ rx: dx, ry: baseY + 1, rz: dz, type: BlockType.AIR });
    b.push({ rx: dx, ry: baseY + 2, rz: dz, type: BlockType.AIR });
  }
  return b;
}
```

- [ ] **Step 9: Commit**

```bash
git add src/world/generation/structureBlueprints.ts
git commit -m "feat: add all structure blueprints for 7 biomes + dungeons"
```

---

### Task 10: Integrate Structures into Pipeline

**Files:**

- Modify: `src/world/generation/terrainGenerator.ts`
- Modify: `src/world/generation/decorationGenerator.ts`

- [ ] **Step 1: Add structure zone detection to ColumnData and computeColumns**

In `terrainGenerator.ts`, update `ColumnData`:

```typescript
interface ColumnData {
  surface: Int32Array;
  biomes: Uint8Array;
  ravBot: Int32Array;
  ravTop: Int32Array;
  isRiver: Uint8Array;
  isBank: Uint8Array;
  riverBedY: Int32Array;
  structureZone: Uint8Array; // 1 = inside structure footprint
}
```

In `computeColumns`, after all columns are computed, run structure zone detection:

```typescript
const structureZone = new Uint8Array(size);
for (let z = 0; z < CHUNK_DEPTH; z++) {
  for (let x = 0; x < CHUNK_WIDTH; x++) {
    const wx = cx * CHUNK_WIDTH + x;
    const wz = cz * CHUNK_DEPTH + z;
    const idx = x + z * CHUNK_WIDTH;
    if (isInStructureZone(wx, wz, seed, biomeAtFn, surfaceAtFn)) {
      structureZone[idx] = 1;
    }
  }
}
```

Create closure helpers `biomeAtFn` and `surfaceAtFn` that sample biome/surface for any world coord (using the noise generators already available in `computeColumns`). Pass `seed` through to `computeColumns`.

- [ ] **Step 2: Update generateTerrain to call placeStructures**

```typescript
import { placeStructures } from './structureGenerator';

export function generateTerrain(chunk: Chunk, seed: number): void {
  const noise = new NoiseGenerator(seed);
  const caveNoise = new NoiseGenerator(seed + 1);
  const tempNoise = new NoiseGenerator(seed + 2);
  const humidNoise = new NoiseGenerator(seed + 3);
  const riverNoise = new NoiseGenerator(seed + 4);
  const continentalNoise = new NoiseGenerator(seed + 5);
  const riverWidthNoise = new NoiseGenerator(seed + 6);

  const biomeAtFn = (wx: number, wz: number) =>
    sampleBiome(wx, wz, tempNoise, humidNoise, continentalNoise);
  const surfaceAtFn = (wx: number, wz: number) => {
    const biome = biomeAtFn(wx, wz);
    return computeSurfaceHeightBlended(
      wx,
      wz,
      getBiomeSettings(biome).heightBase,
      getBiomeSettings(biome).heightRange,
      noise,
    );
  };

  const cols = computeColumns(
    chunk.cx,
    chunk.cz,
    seed,
    noise,
    tempNoise,
    humidNoise,
    continentalNoise,
    riverNoise,
    riverWidthNoise,
    biomeAtFn,
    surfaceAtFn,
  );

  fillVoxels(chunk, noise, caveNoise, cols);
  applyPendingDecorations(chunk.cx, chunk.cz, chunk.blocks);
  dressCaveFloors(chunk, noise);
  placeStructures(
    chunk.blocks,
    chunk.cx,
    chunk.cz,
    seed,
    cols.surface,
    cols.biomes,
    biomeAtFn,
    surfaceAtFn,
  );
  placeTrees(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes, cols.structureZone);
  placeFlora(chunk.blocks, chunk.cx, chunk.cz, seed, cols.surface, cols.biomes, cols.structureZone);
}
```

- [ ] **Step 3: Update decorationGenerator to skip structure zones**

In `decorationGenerator.ts`, add `structureZone` parameter to `placeTrees` and `placeFlora`:

```typescript
export function placeTrees(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
  structureZone?: Uint8Array,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const idx = x + z * CHUNK_WIDTH;
      if (structureZone && structureZone[idx]) continue; // Skip structure zones
      // ... rest unchanged
    }
  }
}

export function placeFlora(
  voxels: Uint8Array,
  cx: number,
  cz: number,
  seed: number,
  surface: Int32Array,
  biomes: Uint8Array,
  structureZone?: Uint8Array,
): void {
  for (let z = 0; z < CHUNK_DEPTH; z++) {
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const idx = x + z * CHUNK_WIDTH;
      if (structureZone && structureZone[idx]) continue; // Skip structure zones
      // ... rest unchanged
    }
  }
}
```

- [ ] **Step 4: Also add MOUNTAIN tree support in decorationGenerator**

In `placeTreeForBiome`, add the MOUNTAIN case:

```typescript
case Biome.MOUNTAIN:
  if (r1 < 0.01) placeSpruceTree(voxels, cx, cz, x, surf, z, 5 + Math.floor(r2 * 3));
  break;
```

- [ ] **Step 5: Verify everything works**

Run: `npm run dev`
Explore the world. Check:

- Smooth biome transitions
- Rivers with sandy banks
- Mountain biome with stone/snow surfaces
- Structures appearing in different biomes
- Trees complete at chunk borders
- No trees/flora inside structures

- [ ] **Step 6: Commit**

```bash
git add src/world/generation/terrainGenerator.ts src/world/generation/decorationGenerator.ts
git commit -m "feat: integrate structures into pipeline with anti-overlap and mountain trees"
```

---

## Chunk 4: Texture Generation & Polish

### Task 11: Generate Textures for New Blocks

**Files:**

- Modify: `scripts/generate-textures.js`

- [ ] **Step 1: Read the generate-textures.js file fully to understand the block definition format**

Examine the existing block definitions to match the exact format for new entries.

- [ ] **Step 2: Add texture definitions for all new blocks**

Add entries to the `BLOCKS` array in the texture generation script for:

- `snow_block`, `mossy_stone_bricks`, `spruce_planks`, `birch_planks`
- `fence`, `ladder`, `lantern`, `wool`, `red_sandstone`, `farmland`

Use the same pixel-art procedural generation pattern as existing blocks. Match the 64x48 cube-net format.

- [ ] **Step 3: Run texture generation**

Run: `node scripts/generate-textures.js`
Expected: New PNG files appear in `public/assets/textures/blocks/`

- [ ] **Step 4: Verify all textures render in-game**

Run: `npm run dev`
Place new blocks via creative mode or find structures. All should render with correct textures (no magenta fallbacks).

- [ ] **Step 5: Commit**

```bash
git add scripts/generate-textures.js public/assets/textures/blocks/
git commit -m "feat: generate textures for all new block types"
```

---

### Task 12: Final Tuning & Verification

- [ ] **Step 1: Playtest world generation**

Run: `npm run dev`
Spend time exploring. Check for:

- No terrain holes or floating blocks
- Rivers flow naturally, no weird artifacts
- Biome transitions are smooth
- Structures are properly placed on terrain
- Trees are complete at all chunk boundaries
- Mountains have snow caps and stone surfaces
- Desert/mesa dry river beds work
- Dungeons generate underground

- [ ] **Step 2: Fix any visual issues found during playtesting**

Address any artifacts, z-fighting, misplaced blocks, etc.

- [ ] **Step 3: Final commit**

```bash
git add -A
git commit -m "fix: terrain generation polish and tuning"
```
