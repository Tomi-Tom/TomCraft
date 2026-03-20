# TomCraft Performance & Bundle Optimization Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Optimize TomCraft's runtime performance (FPS), reduce GC pressure, improve bundle splitting, and clean up dead code — targeting the 15-20 highest-impact issues identified during a full codebase audit.

**Architecture:** Surgical fixes to hot-path allocations, algorithm complexity, batching, and spatial query usage. No structural refactoring — preserves existing ECS architecture, file organization, and module boundaries.

**Tech Stack:** TypeScript, Three.js, Vite/Rollup, Web Workers, simplex-noise

---

## File Map

| File                                          | Action                          | Responsibility                                              |
| --------------------------------------------- | ------------------------------- | ----------------------------------------------------------- |
| `src/world/meshing/greedyMesher.ts`           | Modify:188-200,251-267          | Eliminate per-face array allocations in sampleAo + emitFace |
| `src/world/meshing/lodMesher.ts`              | Modify:158-188                  | Reuse Map in downsampleChunk instead of per-cell clear      |
| `src/world/fluid/fluidUtils.ts`               | Modify:62-78                    | Add batched remesh with deduplication                       |
| `src/world/fluid/fluidSimulation.ts`          | Modify:32-177                   | Use batched remesh instead of immediate calls               |
| `src/world/generation/terrainGenerator.ts`    | Modify:64-109                   | Cache biome samples during chunk generation                 |
| `src/world/chunk/chunk.ts`                    | Modify:67-75                    | Remove redundant buffer.slice(0) in serialize               |
| `src/gameplay/systems/behaviors/aiCombat.ts`  | Modify:86-139                   | Use spatial index for doDefend + alertPack                  |
| `src/gameplay/systems/pathfinding.ts`         | Modify:56-65                    | Replace Array.splice with binary heap                       |
| `src/gameplay/systems/redstonePropagation.ts` | Modify:30-98                    | Replace queue.shift() with index-based deque                |
| `src/render/chunkMeshManager.ts`              | Modify:75-77,99-100,116-117,136 | Cache parsed chunk coords, skip redundant bounding sphere   |
| `src/render/chunkLod.ts`                      | Modify:57-59                    | Cache parsed chunk coords                                   |
| `src/render/postProcessing.ts`                | Modify:66-70                    | Reuse temp Vector3/Vector2                                  |
| `src/render/effects/weatherSystem.ts`         | Modify:~143                     | Use updateRange for rain vertex upload                      |
| `vite.config.ts`                              | Modify:6-12                     | Add manual chunks + lower size warning                      |
| `src_old/`                                    | Delete                          | Remove dead code directory                                  |

---

### Task 1: Eliminate hot-path allocations in greedyMesher

**Files:**

- Modify: `src/world/meshing/greedyMesher.ts:188-200,251-267`
- Test: `src/tests/world/mesher.test.ts`

- [ ] **Step 1: Run existing mesher tests to establish baseline**

Run: `npx vitest run src/tests/world/mesher.test.ts`
Expected: All tests PASS

- [ ] **Step 2: Replace sampleAo array allocation with output parameter**

In `sampleAo` (line 188-200), change from returning a new array to filling a reusable one:

```typescript
// Module-level reusable buffer
const _aoBuffer: number[] = [0, 0, 0, 0];

function sampleAo(
  x: number,
  y: number,
  z: number,
  n: number[],
  offsets: number[][][],
  chunk: Chunk,
  neighbors?: NeighborChunks,
): number[] {
  for (let i = 0; i < 4; i++)
    _aoBuffer[i] = sampleAoCorner(x, y, z, n, offsets[i], chunk, neighbors);
  return _aoBuffer;
}
```

Note: This is safe because the caller (`meshBlock`) consumes the AO values immediately in `emitFace` before the next `sampleAo` call.

- [ ] **Step 3: Replace emitFace base.map() with pre-allocated fluid vertex buffer**

In `emitFace` (line 251-267), replace the `.map()` allocation:

```typescript
// Module-level reusable fluid verts buffer (4 vertices, each [x,y,z])
const _fluidVerts: number[][] = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

function emitFace(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  face: BlockFace,
  ao: number[],
  block: BlockType,
  h = 1.0,
  blockLight = 0,
  animType = 0,
): void {
  const base = FACE_VERTS[face];
  let verts = base;
  if (h < 1.0) {
    for (let i = 0; i < 4; i++) {
      const v = base[i];
      _fluidVerts[i][0] = v[0];
      _fluidVerts[i][1] = v[1] === 1 ? h : v[1];
      _fluidVerts[i][2] = v[2];
    }
    verts = _fluidVerts;
  }
  emitFaceVerts(buf, x, y, z, face, ao, verts, blockLight, animType);
  emitFaceIndices(buf, ao, block, face);
}
```

- [ ] **Step 4: Also eliminate the offsets array allocation in smoothFluidH**

In `smoothFluidH` (line 224-249), the `offsets` array is allocated every call. Move it to module level:

```typescript
const FLUID_NEIGHBOR_OFFSETS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
```

Then replace `offsets` usage on line 235-241 with `FLUID_NEIGHBOR_OFFSETS`.

- [ ] **Step 5: Run tests to verify correctness**

Run: `npx vitest run src/tests/world/mesher.test.ts`
Expected: All tests PASS

- [ ] **Step 6: Commit**

```bash
git add src/world/meshing/greedyMesher.ts
git commit -m "perf: eliminate per-face array allocations in greedy mesher"
```

---

### Task 2: Reuse Map in lodMesher downsampleChunk

**Files:**

- Modify: `src/world/meshing/lodMesher.ts:158-188`
- Test: `src/tests/world/lodMesher.test.ts`

- [ ] **Step 1: Run existing LOD tests**

Run: `npx vitest run src/tests/world/lodMesher.test.ts`
Expected: All tests PASS

- [ ] **Step 2: Move Map allocation outside the triple loop**

The Map is already created at line 160 and cleared at line 165. The issue is that `counts.clear()` on a Map that previously held entries is O(entries). Replace with a simple array counter since BlockType is a small uint8 enum:

```typescript
export function downsampleChunk(chunk: Chunk): Uint8Array {
  const ds = new Uint8Array(LOD_VOL);
  // BlockType fits in uint8, use flat array instead of Map
  const counts = new Uint16Array(256);

  for (let ly = 0; ly < LOD_H; ly++)
    for (let lz = 0; lz < LOD_D; lz++)
      for (let lx = 0; lx < LOD_W; lx++) {
        // Reset only the entries we used (tracked below)
        const used: number[] = [];
        const bx = lx * 2,
          by = ly * 2,
          bz = lz * 2;
        for (let dx = 0; dx < 2; dx++)
          for (let dy = 0; dy < 2; dy++)
            for (let dz = 0; dz < 2; dz++) {
              const bt = chunk.getBlock(bx + dx, by + dy, bz + dz);
              if (bt === BlockType.AIR || isCrossSprite(bt) || (isTransparent(bt) && !isSolid(bt)))
                continue;
              if (counts[bt] === 0) used.push(bt);
              counts[bt]++;
            }
        let best = BlockType.AIR;
        let bestCount = 0;
        for (const bt of used) {
          if (counts[bt] > bestCount) {
            bestCount = counts[bt];
            best = bt as BlockType;
          }
          counts[bt] = 0; // Reset for next cell
        }
        ds[lodIndex(lx, ly, lz)] = best;
      }
  return ds;
}
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run src/tests/world/lodMesher.test.ts`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/world/meshing/lodMesher.ts
git commit -m "perf: replace Map with flat array in LOD downsampling"
```

---

### Task 3: Batch fluid remesh calls with deduplication

**Files:**

- Modify: `src/world/fluid/fluidUtils.ts:62-78`
- Modify: `src/world/fluid/fluidSimulation.ts:32-177`
- Test: `src/tests/world/fluid.test.ts`

- [ ] **Step 1: Run existing fluid tests**

Run: `npx vitest run src/tests/world/fluid.test.ts`
Expected: All tests PASS

- [ ] **Step 2: Add a batched remesh system to fluidUtils.ts**

Add a pending set and flush function at the top of `fluidUtils.ts`:

```typescript
const pendingRemesh = new Set<string>();

export function markChunkForRemesh(cm: ChunkManager, wx: number, wz: number): void {
  const cx = worldToChunk(wx),
    cz = worldToChunk(wz);
  pendingRemesh.add(`${cx},${cz}`);
  const lx = worldToLocal(wx),
    lz = worldToLocal(wz);
  if (lx === 0) pendingRemesh.add(`${cx - 1},${cz}`);
  if (lx === CHUNK_WIDTH - 1) pendingRemesh.add(`${cx + 1},${cz}`);
  if (lz === 0) pendingRemesh.add(`${cx},${cz - 1}`);
  if (lz === CHUNK_DEPTH - 1) pendingRemesh.add(`${cx},${cz + 1}`);
}

export function flushFluidRemesh(cm: ChunkManager, bus: EventBus): void {
  for (const key of pendingRemesh) {
    const [cx, cz] = key.split(',').map(Number);
    const chunk = cm.get(cx, cz);
    if (!chunk) continue;
    bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(chunk, getNeighbors(cm, cx, cz)) });
  }
  pendingRemesh.clear();
}
```

- [ ] **Step 3: Replace all remeshWithNeighbors calls in fluidSimulation.ts**

Replace the 4 calls to `remeshWithNeighbors(cm, bus, x, z)` at lines 48, 72, 124, 153 with `markChunkForRemesh(cm, x, z)` (dropping the `bus` parameter).

- [ ] **Step 4: Call flushFluidRemesh at end of tickFluidSimulation**

```typescript
export function tickFluidSimulation(cm: ChunkManager, bus: EventBus): void {
  tickFluidQueue(cm, bus, updateFluidBlock);
  flushFluidRemesh(cm, bus);
}
```

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/tests/world/fluid.test.ts`
Expected: All tests PASS

- [ ] **Step 6: Commit**

```bash
git add src/world/fluid/fluidUtils.ts src/world/fluid/fluidSimulation.ts
git commit -m "perf: batch fluid remesh calls with deduplication"
```

---

### Task 4: Cache biome samples during terrain generation

**Files:**

- Modify: `src/world/generation/terrainGenerator.ts:64-109,137-151`
- Test: `src/tests/world/terrain.test.ts`

- [ ] **Step 1: Run existing terrain tests**

Run: `npx vitest run src/tests/world/terrain.test.ts`
Expected: All tests PASS

- [ ] **Step 2: Create a memoized biome function in generateTerrain and pass it to computeColumns**

The key insight: `computeColumns` (line 137-151) creates its OWN `biomeAt` closure at line 139, which is uncached. The `blendedHeight` function inside `fillColumnData` calls this uncached biome function 81 times per column (9x9 blend). We must pass the cached version INTO `computeColumns`.

First, modify `computeColumns` to accept a `biomeAt` parameter instead of creating its own:

```typescript
function computeColumns(
  cx: number,
  cz: number,
  seed: number,
  ns: NoiseSet,
  biomeAt: BiomeFn,
): ColumnData {
  const cols = allocColumns(CHUNK_WIDTH * CHUNK_DEPTH);
  // Remove: const biomeAt: BiomeFn = (wx, wz) => sampleBiome(wx, wz, ns.temp, ns.humid, ns.continental);
  for (let z = 0; z < CHUNK_DEPTH; z++)
    for (let x = 0; x < CHUNK_WIDTH; x++)
      fillColumnData(
        cols,
        x + z * CHUNK_WIDTH,
        cx * CHUNK_WIDTH + x,
        cz * CHUNK_DEPTH + z,
        seed,
        ns,
        biomeAt,
      );
  return cols;
}
```

Then in `generateTerrain`, create one cached biome function and pass it everywhere:

```typescript
export function generateTerrain(chunk: Chunk, seed: number): TerrainResult {
  const ns = createNoiseSet(seed);
  const biomeCache = new Map<string, Biome>();
  const biomeAtFn: BiomeFn = (wx, wz) => {
    const key = `${wx},${wz}`;
    let b = biomeCache.get(key);
    if (b === undefined) {
      b = sampleBiome(wx, wz, ns.temp, ns.humid, ns.continental);
      biomeCache.set(key, b);
    }
    return b;
  };
  const cols = computeColumns(chunk.cx, chunk.cz, seed, ns, biomeAtFn);
  // ... rest unchanged, biomeAtFn is already used for surfaceAtFn and placeStructures
```

This eliminates 20k+ redundant Simplex noise calls per chunk since `blendedHeight` samples 81 overlapping positions per column, and neighbor columns share most of those positions.

- [ ] **Step 3: Also fix double biomeAt call in surfaceAtFn**

Lines 67-74 call `biomeAtFn(wx, wz)` twice to get heightBase and heightRange. Fix:

```typescript
const surfaceAtFn = (wx: number, wz: number): number => {
  const s = getBiomeSettings(biomeAtFn(wx, wz));
  return computeSurfaceHeightBlended(wx, wz, s.heightBase, s.heightRange, ns.main);
};
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/tests/world/terrain.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/world/generation/terrainGenerator.ts
git commit -m "perf: cache biome samples during terrain generation (~20k fewer noise calls/chunk)"
```

---

### Task 5: Avoid redundant buffer copy in chunk worker serialization

**Files:**

- Modify: `src/world/workers/chunkWorker.ts:38-60`
- Test: `src/tests/world/chunk.test.ts`

**IMPORTANT:** Do NOT modify `chunk.ts` `serialize()` methods. They are also used by `worldStorage.ts` which needs the copy because the chunk lives on after saving. Only optimize the worker path where the chunk is discarded after `postMessage`.

- [ ] **Step 1: Run existing chunk tests**

Run: `npx vitest run src/tests/world/chunk.test.ts`
Expected: All tests PASS

- [ ] **Step 2: In chunkWorker.ts, pass raw buffers directly instead of calling serialize()**

In `processChunk()` (line 38-60), the chunk is created locally and never reused after `postMessage`. Pass `.buffer` directly and skip the copy:

```typescript
export function processChunk(req: ChunkWorkerRequest): ChunkWorkerResponse {
  const chunk = new Chunk(req.cx, req.cz);
  const result = generateTerrain(chunk, req.seed);
  markGenerated(req.cx, req.cz);
  const patches = collectPatches();
  propagateLight(chunk);
  const mesh = buildChunkMesh(chunk);
  // Use raw buffers directly — chunk is not reused after postMessage transfer
  const blocks = chunk.blocks.buffer as ArrayBuffer;
  const light = chunk.light.buffer as ArrayBuffer;
  const meta = chunk.meta.buffer as ArrayBuffer;
  return {
    cx: req.cx,
    cz: req.cz,
    blocks,
    light,
    meta,
    mesh,
    patches,
    chests: result.chests,
    spawners: result.spawners,
    villagerSpawns: result.villagerSpawns,
  };
}
```

The `getTransferables()` function (line 77-85) already includes `resp.blocks`, `resp.light`, `resp.meta` in the transfer list, so these buffers are transferred (not copied) to the main thread.

- [ ] **Step 3: Run tests**

Run: `npx vitest run src/tests/world/chunk.test.ts`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/world/workers/chunkWorker.ts
git commit -m "perf: skip redundant buffer copy in chunk worker (48KB saved per chunk)"
```

---

### Task 6: Use spatial index in AI combat behaviors

**Files:**

- Modify: `src/gameplay/systems/behaviors/aiCombat.ts:86-139`
- Test: `src/tests/gameplay/combat.test.ts`

- [ ] **Step 1: Run existing tests**

Run: `npx vitest run src/tests/gameplay/combat.test.ts`
Expected: All tests PASS

- [ ] **Step 2: Replace doDefend full scan with spatial query**

Replace lines 96-107 in `doDefend`:

```typescript
import { getNearbyEntities } from '../entitySpatialIndex';

export function doDefend(
  ai: AiTimer & { targetEntity: number | null },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
): void {
  let closestDist = Infinity;
  let closestPos: Pos | null = null;
  let closestEntity: number | null = null;
  const nearby = getNearbyEntities(tf.x, tf.z, mob.detectionRange);
  for (const e of nearby) {
    if (e === entity) continue;
    const m = mobTags.get(e);
    if (!m || !HOSTILE_MOBS.has(m.mobType)) continue;
    const ot = transforms.get(e);
    if (!ot) continue;
    const d = hDist(tf, ot);
    if (d < mob.detectionRange && d < closestDist) {
      closestDist = d;
      closestPos = ot;
      closestEntity = e;
    }
  }
  // ... rest unchanged from line 108
```

- [ ] **Step 3: Replace alertPack full scan with spatial query**

Replace lines 126-139:

```typescript
export function alertPack(hitEntity: number): void {
  const mob = mobTags.get(hitEntity);
  if (!mob || !NEUTRAL_MOBS.has(mob.mobType)) return;
  mob.retaliating = true;
  const tf = transforms.get(hitEntity);
  if (!tf) return;
  const nearby = getNearbyEntities(tf.x, tf.z, PACK_ALERT_RANGE);
  for (const o of nearby) {
    if (o === hitEntity) continue;
    const om = mobTags.get(o),
      ot = transforms.get(o);
    if (om && ot && om.mobType === mob.mobType && hDist(tf, ot) <= PACK_ALERT_RANGE)
      om.retaliating = true;
  }
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/tests/gameplay/combat.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/gameplay/systems/behaviors/aiCombat.ts
git commit -m "perf: use spatial index for golem defense and pack alert (O(1) vs O(n))"
```

---

### Task 7: Replace Array.splice with binary heap in pathfinding

**Files:**

- Modify: `src/gameplay/systems/pathfinding.ts:56-65,100-165,167+`
- Test: `src/tests/gameplay/pathfinding.test.ts`

- [ ] **Step 1: Run existing pathfinding tests**

Run: `npx vitest run src/tests/gameplay/pathfinding.test.ts`
Expected: All tests PASS

- [ ] **Step 2: Add MinHeap class and remove insertSorted**

Replace the `insertSorted` function (lines 56-65) with a MinHeap class:

```typescript
class MinHeap {
  private data: AStarNode[] = [];

  get length(): number {
    return this.data.length;
  }

  push(node: AStarNode): void {
    this.data.push(node);
    this._bubbleUp(this.data.length - 1);
  }

  pop(): AStarNode | undefined {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0 && last) {
      this.data[0] = last;
      this._sinkDown(0);
    }
    return top;
  }

  private _bubbleUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[parent].f <= this.data[i].f) break;
      [this.data[parent], this.data[i]] = [this.data[i], this.data[parent]];
      i = parent;
    }
  }

  private _sinkDown(i: number): void {
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const l = 2 * i + 1,
        r = 2 * i + 2;
      if (l < n && this.data[l].f < this.data[smallest].f) smallest = l;
      if (r < n && this.data[r].f < this.data[smallest].f) smallest = r;
      if (smallest === i) break;
      [this.data[smallest], this.data[i]] = [this.data[i], this.data[smallest]];
      i = smallest;
    }
  }
}
```

- [ ] **Step 3: Update ALL call sites to use MinHeap**

The `open` list is passed as `AStarNode[]` through several functions. All must be updated:

1. **`expandNeighbors`** (line 79-98): Change parameter type `open: AStarNode[]` → `open: MinHeap`
2. **`expandLevel`** (line 100-126): Change parameter type `open: AStarNode[]` → `open: MinHeap`. Replace `insertSorted(open, { ... })` at line 118 with `open.push({ ... })`
3. **`expandStepUp`** (line 128-146): Change parameter type `open: AStarNode[]` → `open: MinHeap`. (It calls `expandLevel` which does the push.)
4. **`expandStepDown`** (line 148-165): Same change as `expandStepUp`.
5. **`findPath`** (line 167+): Change `const open: AStarNode[] = []` to `const open = new MinHeap()`. Change `open.shift()` to `open.pop()`. The initial node insertion `insertSorted(open, ...)` becomes `open.push(...)`.

Delete the `insertSorted` function entirely.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/tests/gameplay/pathfinding.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/gameplay/systems/pathfinding.ts
git commit -m "perf: replace O(n) sorted array with O(log n) binary heap in A* pathfinding"
```

---

### Task 8: Replace queue.shift() with index-based deque in redstone

**Files:**

- Modify: `src/gameplay/systems/redstonePropagation.ts:30-98`
- Test: `src/tests/gameplay/redstone.test.ts`

- [ ] **Step 1: Run existing redstone tests**

Run: `npx vitest run src/tests/gameplay/redstone.test.ts`
Expected: All tests PASS

- [ ] **Step 2: Replace queue.shift() with index-based iteration**

In `clearFrom` (line 35-36) and `bfsPropagateWire` (line 79-80), replace `queue.shift()` with a head index:

```typescript
// clearFrom - replace the while loop:
let head = 0;
while (head < queue.length && budget > 0) {
  const pos = queue[head++];
  // ... rest unchanged
}

// bfsPropagateWire - replace the while loop:
let head = 0;
while (head < queue.length && budget > 0) {
  const { x, y, z, s } = queue[head++];
  // ... rest unchanged
}
```

This changes `shift()` from O(n) to O(1) by avoiding array reindexing.

- [ ] **Step 3: Run tests**

Run: `npx vitest run src/tests/gameplay/redstone.test.ts`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/gameplay/systems/redstonePropagation.ts
git commit -m "perf: replace O(n) queue.shift() with O(1) head index in redstone BFS"
```

---

### Task 9: Cache parsed chunk coordinates in mesh manager & LOD

**Files:**

- Modify: `src/render/chunkMeshManager.ts:75-77,99-100,136`
- Modify: `src/render/chunkLod.ts:57-59`

- [ ] **Step 1: Add a coord cache Map to ChunkMeshManagerState**

Add a `coordCache: Map<string, [number, number]>` to the state. Populate it when keys are first encountered, look up instead of parsing.

Create a helper function:

```typescript
function parseChunkKey(key: string, cache: Map<string, [number, number]>): [number, number] {
  let coords = cache.get(key);
  if (!coords) {
    const sep = key.indexOf(',');
    coords = [parseInt(key, 10), parseInt(key.substring(sep + 1), 10)];
    cache.set(key, coords);
  }
  return coords;
}
```

Replace all `key.split(',').map(Number)` calls in both files with `parseChunkKey(key, state.coordCache)`.

- [ ] **Step 2: Build and verify no runtime errors**

Run: `npx vite build`
Expected: Build succeeds

- [ ] **Step 3: Commit**

```bash
git add src/render/chunkMeshManager.ts src/render/chunkLod.ts
git commit -m "perf: cache parsed chunk coordinates instead of re-parsing strings each frame"
```

---

### Task 10: Reuse temp vectors in postProcessing

**Files:**

- Modify: `src/render/postProcessing.ts:66-70`

- [ ] **Step 1: Replace per-frame allocations with module-level reusable vectors**

```typescript
// Module-level temp vectors
const _sunPos = new THREE.Vector3();
const _sunScreen = new THREE.Vector2();

function sunToScreen(sunDir: THREE.Vector3, camera: THREE.PerspectiveCamera): THREE.Vector2 {
  _sunPos.copy(sunDir).multiplyScalar(500).add(camera.position);
  const ndc = _sunPos.project(camera);
  _sunScreen.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5);
  return _sunScreen;
}
```

- [ ] **Step 2: Verify build**

Run: `npx vite build`
Expected: Build succeeds

- [ ] **Step 3: Commit**

```bash
git add src/render/postProcessing.ts
git commit -m "perf: reuse temp Vector3/Vector2 in post-processing sun calculation"
```

---

### Task 11: Throttle weather vertex upload with addUpdateRange (Three.js r168+)

**Files:**

- Modify: `src/render/effects/weatherSystem.ts:~143`

**NOTE:** The project uses Three.js `^0.170.0`. The old `BufferAttribute.updateRange` property was removed in r168. Use the new `addUpdateRange(start, count)` + `clearUpdateRanges()` API.

- [ ] **Step 1: Replace full needsUpdate with partial update using new API**

The rain system uploads 2000 vertices every frame. Use partial buffer upload:

```typescript
// After moving drops, instead of just:
// attr.needsUpdate = true;
// Use:
attr.clearUpdateRanges();
attr.addUpdateRange(0, activeDropCount * 3);
attr.needsUpdate = true;
```

If the system already updates all drops each frame (all 2000 are always active), this saves nothing. In that case, consider adding an `activeDropCount` that tracks how many drops are actually visible and only upload those.

- [ ] **Step 2: Verify rain still renders correctly**

Run: `npx vite build && npx vite preview`
Manual test: Enable rain in-game, verify it looks correct.

- [ ] **Step 3: Commit**

```bash
git add src/render/effects/weatherSystem.ts
git commit -m "perf: use partial buffer upload for rain vertices (Three.js r168+ API)"
```

---

### Task 12: Configure Vite code splitting and bundle optimization

**Files:**

- Modify: `vite.config.ts`

- [ ] **Step 1: Add manual chunks configuration**

```typescript
import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
  plugins: [glsl()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/simplex-noise')) return 'simplex';
          if (id.includes('src/world/generation/')) return 'worldgen';
          if (id.includes('src/render/')) return 'render';
          if (id.includes('src/ui/')) return 'ui';
          if (id.includes('src/audio/')) return 'audio';
          if (id.includes('src/network/')) return 'network';
        },
      },
    },
  },
  worker: { format: 'es' },
});
```

- [ ] **Step 2: Build and check output**

Run: `npx vite build`
Expected: Build succeeds, output shows multiple chunks instead of one monolithic bundle.

- [ ] **Step 3: Commit**

```bash
git add vite.config.ts
git commit -m "build: add code splitting for Three.js, worldgen, render, UI, audio, network"
```

---

### Task 13: Remove dead src_old/ directory

**Files:**

- Delete: `src_old/` (entire directory)

- [ ] **Step 1: Verify no references to src_old**

Run: `grep -r "src_old" --include="*.ts" --include="*.html" --include="*.json" .`
Expected: No matches (confirming dead code)

- [ ] **Step 2: Delete the directory**

```bash
rm -rf src_old/
```

- [ ] **Step 3: Verify build still works**

Run: `npx vite build`
Expected: Build succeeds

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: remove dead src_old/ directory"
```

---

### Task 14: Skip redundant computeBoundingSphere in chunk mesh builds

**Files:**

- Modify: `src/render/chunkMeshManager.ts:116-117`

- [ ] **Step 1: Set bounding sphere manually instead of computing**

Chunk meshes have known bounds (CHUNK_WIDTH x CHUNK_HEIGHT x CHUNK_DEPTH). Set them directly:

```typescript
function buildMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.ShaderMaterial,
  x: number,
  z: number,
  shadow: boolean,
  order: number,
): THREE.Mesh {
  // Set known bounding box directly instead of computing from vertices
  geo.boundingBox = new THREE.Box3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(CHUNK_WIDTH, CHUNK_HEIGHT, CHUNK_DEPTH),
  );
  // Derive bounding sphere from known box
  geo.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(CHUNK_WIDTH / 2, CHUNK_HEIGHT / 2, CHUNK_DEPTH / 2),
    Math.sqrt(CHUNK_WIDTH ** 2 + CHUNK_HEIGHT ** 2 + CHUNK_DEPTH ** 2) / 2,
  );
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, 0, z);
  m.frustumCulled = true;
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.renderOrder = order;
  return m;
}
```

This avoids an O(vertices) scan per chunk mesh rebuild.

- [ ] **Step 2: Verify build and frustum culling**

Run: `npx vite build`
Expected: Build succeeds. In-game: chunks behind camera should not render (frustum culling works).

- [ ] **Step 3: Commit**

```bash
git add src/render/chunkMeshManager.ts
git commit -m "perf: set chunk bounding sphere directly instead of computing from vertices"
```

---

## Execution Order

Tasks are independent and can be executed in any order. Recommended grouping for parallel dispatch:

**Group 1 - Hot path allocations (Tasks 1, 2, 10):** Module-level buffer reuse, zero cross-file deps.

**Group 2 - Algorithm improvements (Tasks 7, 8):** Pathfinding heap + redstone deque, independent systems.

**Group 3 - Batching & caching (Tasks 3, 4, 5):** Fluid remesh, biome cache, buffer copy. Task 3 modifies two fluid files.

**Group 4 - Spatial index usage (Task 6):** AI combat uses existing spatial index API.

**Group 5 - Render pipeline (Tasks 9, 11, 14):** Chunk coord cache, weather upload, bounding sphere.

**Group 6 - Build & cleanup (Tasks 12, 13):** Vite config + dead code removal. Fully independent.
