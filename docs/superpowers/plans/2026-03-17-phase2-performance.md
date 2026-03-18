# Phase 2: Performance & Optimization — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve FPS, reduce lag spikes, and enable larger render distances through chunk loading, rendering, and gameplay optimizations.

**Architecture:** Incremental optimizations — each task is independently testable. Start with quick wins (uniform batching, player caching, FPS limiting), then entity-level optimizations, then chunk-level.

**Tech Stack:** TypeScript 5.6, Three.js r170, Web Workers, Vitest 2.0

**Spec:** `docs/superpowers/specs/2026-03-17-grand-improvement-plan-design.md` (Phase 2)

---

## File Structure

**New files:**

- `src/core/utils/spatialHash.ts` — Grid-based spatial hash for entity lookups
- `src/tests/core/spatialHash.test.ts` — Spatial hash tests
- `src/world/workers/workerPool.ts` — Multi-worker pool for chunk generation
- `src/tests/world/workerPool.test.ts` — Worker pool tests
- `src/world/meshing/lodMesher.ts` — LOD mesh generator (2×2×2 voxel merging)
- `src/tests/world/lodMesher.test.ts` — LOD mesher tests

**Modified files:**

- `src/game.ts` — FPS limiting, deferred chunk loading
- `src/render/gameRenderer.ts` — Uniform dirty flags
- `src/render/systems/renderSystem.ts` — Player entity caching
- `src/render/systems/mobRenderSystem.ts` — Frustum culling, visibility caching
- `src/render/effects/blockLights.ts` — Event-driven light scanning
- `src/world/chunkLoader.ts` — Worker pool integration, distance-priority meshing
- `src/render/chunkMeshManager.ts` — LOD mesh support, dirty flag improvements
- `src/gameplay/systems/aiSystem.ts` — AI throttling for distant mobs
- `src/world/fluid/fluidSimulation.ts` — Fluid throttling

---

## Chunk 1: Quick Wins

### Task 1: FPS limiting in game loop

**Files:**

- Modify: `src/game.ts`
- Reference: `src/ui/settingsManager.ts` (fpsLimit setting already exists)

- [ ] **Step 1: Read game.ts game loop**

Read the `loop()` method in `src/game.ts` to understand the current requestAnimationFrame loop. The `fpsLimit` setting exists in settingsManager but is not enforced.

- [ ] **Step 2: Add FPS limiting**

In the game loop, before processing a frame, check if enough time has elapsed based on `settings.fpsLimit`. If `fpsLimit > 0`, skip rendering if the elapsed time since last render is less than `1000/fpsLimit` ms. Still call `requestAnimationFrame` to keep the loop alive.

```typescript
// At top of loop(timestamp):
if (settings.fpsLimit > 0) {
  const minFrameTime = 1000 / settings.fpsLimit;
  if (timestamp - lastRenderTime < minFrameTime) {
    requestAnimationFrame(loop);
    return;
  }
  lastRenderTime = timestamp;
}
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run`

- [ ] **Step 4: Commit**

```
feat: enforce FPS limiting from settings
```

---

### Task 2: Uniform dirty flags

**Files:**

- Modify: `src/render/gameRenderer.ts`

- [ ] **Step 1: Read gameRenderer.ts `updateSkyFrame()`**

The uniform updates happen in `updateSkyFrame()` (lines 147-173). It sets on both `rs.material` and `rs.waterMaterial`:

- `uFogColor` (THREE.Color, `.copy(fog)`)
- `uFogNear` (number, from `sceneFog.near`)
- `uFogFar` (number, from `sceneFog.far`)
- `uDaylight` (number, from `getDaylightFactor()`)

Note: `uTime` is incremented separately in `game.ts`, not here.

- [ ] **Step 2: Add dirty flag pattern**

Cache the last values for `uFogNear`, `uFogFar`, `uDaylight`. Only update when changed (epsilon 0.001). `uFogColor` is a THREE.Color — compare with `.equals()`.

```typescript
let lastFogNear = -1;
let lastFogFar = -1;
let lastDaylight = -1;
const lastFogColor = new THREE.Color(-1, -1, -1);

function setUniformsIfChanged(
  mat: THREE.ShaderMaterial,
  fog: THREE.Color,
  fogNear: number,
  fogFar: number,
  dl: number,
): void {
  if (!lastFogColor.equals(fog)) {
    mat.uniforms['uFogColor'].value.copy(fog);
    lastFogColor.copy(fog);
  }
  if (Math.abs(fogNear - lastFogNear) > 0.001) {
    mat.uniforms['uFogNear'].value = fogNear;
    lastFogNear = fogNear;
  }
  if (Math.abs(fogFar - lastFogFar) > 0.001) {
    mat.uniforms['uFogFar'].value = fogFar;
    lastFogFar = fogFar;
  }
  if (Math.abs(dl - lastDaylight) > 0.001) {
    mat.uniforms['uDaylight'].value = dl;
    lastDaylight = dl;
  }
}
```

Apply to both `rs.material` and `rs.waterMaterial` in `updateSkyFrame()`.

- [ ] **Step 3: Run tests & manual check**

Run: `npx vitest run`
Manual: verify day/night transitions still work smoothly.

- [ ] **Step 4: Commit**

```
perf: add dirty flag pattern for shader uniform updates
```

---

### Task 3: Cache player entity reference

**Files:**

- Modify: `src/render/systems/renderSystem.ts`
- Modify: `src/render/systems/mobRenderSystem.ts`

- [ ] **Step 1: Read renderSystem.ts**

Find where it loops through all entities to find the player (`playerTags`). Currently does `for (const entity of ecs.allEntities())` to find player.

- [ ] **Step 2: Cache player entity**

Instead of scanning all entities every frame, cache the player entity ID after first discovery. Clear cache on player death/respawn.

```typescript
let cachedPlayer: Entity | null = null;

function getPlayer(): Entity | null {
  if (cachedPlayer !== null && playerTags.has(cachedPlayer)) return cachedPlayer;
  for (const entity of ecs.allEntities()) {
    if (playerTags.has(entity)) {
      cachedPlayer = entity;
      return entity;
    }
  }
  return null;
}
```

Apply the same pattern in `mobRenderSystem.ts` if it also scans for the player.

- [ ] **Step 3: Run tests**

Run: `npx vitest run`

- [ ] **Step 4: Commit**

```
perf: cache player entity reference to avoid per-frame scan
```

---

### Task 4: Deferred chunk loading

**Files:**

- Modify: `src/game.ts`

- [ ] **Step 1: Read game.ts updateWorld**

Find where `updateChunkLoading()` is called — currently runs every frame.

- [ ] **Step 2: Defer to every 3rd frame**

Add a frame counter. Only call chunk loading logic every 3 frames instead of every frame. This reduces the overhead of chunk distance calculations and spiral scanning.

```typescript
let frameCount = 0;
// In loop:
frameCount++;
if (frameCount % 3 === 0) {
  updateChunkLoading();
}
```

- [ ] **Step 3: Run tests & manual check**

Run: `npx vitest run`
Manual: walk around, verify chunks still load smoothly (just slightly delayed).

- [ ] **Step 4: Commit**

```
perf: defer chunk loading to every 3rd frame
```

---

## Chunk 2: Entity Optimizations

### Task 5: Spatial hash (TDD)

**Files:**

- Create: `src/core/utils/spatialHash.ts`
- Create: `src/tests/core/spatialHash.test.ts`

- [ ] **Step 1: Write tests**

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { SpatialHash } from '../../core/utils/spatialHash';

describe('SpatialHash', () => {
  let grid: SpatialHash<number>;

  beforeEach(() => {
    grid = new SpatialHash<number>(16); // 16-block cells
  });

  it('inserts and queries entities', () => {
    grid.insert(1, 10, 0, 10);
    const result = grid.query(5, 0, 5, 20);
    expect(result).toContain(1);
  });

  it('returns empty for empty region', () => {
    grid.insert(1, 100, 0, 100);
    const result = grid.query(0, 0, 0, 10);
    expect(result).not.toContain(1);
  });

  it('handles multiple entities in same cell', () => {
    grid.insert(1, 5, 0, 5);
    grid.insert(2, 7, 0, 7);
    const result = grid.query(0, 0, 0, 16);
    expect(result).toContain(1);
    expect(result).toContain(2);
  });

  it('clear removes all entities', () => {
    grid.insert(1, 5, 0, 5);
    grid.clear();
    const result = grid.query(0, 0, 0, 16);
    expect(result).toHaveLength(0);
  });

  it('queries correct radius', () => {
    grid.insert(1, 0, 0, 0);
    grid.insert(2, 50, 0, 50);
    const nearby = grid.query(0, 0, 0, 20);
    expect(nearby).toContain(1);
    expect(nearby).not.toContain(2);
  });

  it('update moves entity to new cell', () => {
    grid.insert(1, 5, 0, 5);
    grid.update(1, 5, 0, 5, 100, 0, 100);
    const oldCell = grid.query(0, 0, 0, 16);
    expect(oldCell).not.toContain(1);
    const newCell = grid.query(95, 0, 95, 16);
    expect(newCell).toContain(1);
  });
});
```

- [ ] **Step 2: Run tests — verify fail**

- [ ] **Step 3: Implement SpatialHash**

```typescript
export class SpatialHash<T> {
  private cellSize: number;
  private cells = new Map<string, Set<T>>();
  private entityCells = new Map<T, string>();

  constructor(cellSize: number) {
    this.cellSize = cellSize;
  }

  private key(x: number, z: number): string {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    return `${cx},${cz}`;
  }

  insert(entity: T, x: number, _y: number, z: number): void {
    const k = this.key(x, z);
    if (!this.cells.has(k)) this.cells.set(k, new Set());
    this.cells.get(k)!.add(entity);
    this.entityCells.set(entity, k);
  }

  remove(entity: T): void {
    const k = this.entityCells.get(entity);
    if (k) {
      this.cells.get(k)?.delete(entity);
      this.entityCells.delete(entity);
    }
  }

  update(
    entity: T,
    oldX: number,
    _oldY: number,
    oldZ: number,
    newX: number,
    _newY: number,
    newZ: number,
  ): void {
    const oldK = this.key(oldX, oldZ);
    const newK = this.key(newX, newZ);
    if (oldK === newK) return;
    this.cells.get(oldK)?.delete(entity);
    if (!this.cells.has(newK)) this.cells.set(newK, new Set());
    this.cells.get(newK)!.add(entity);
    this.entityCells.set(entity, newK);
  }

  query(cx: number, _cy: number, cz: number, radius: number): T[] {
    const results: T[] = [];
    const cellRadius = Math.ceil(radius / this.cellSize);
    const baseCx = Math.floor(cx / this.cellSize);
    const baseCz = Math.floor(cz / this.cellSize);
    for (let dx = -cellRadius; dx <= cellRadius; dx++) {
      for (let dz = -cellRadius; dz <= cellRadius; dz++) {
        const k = `${baseCx + dx},${baseCz + dz}`;
        const cell = this.cells.get(k);
        if (cell) {
          for (const entity of cell) results.push(entity);
        }
      }
    }
    return results;
  }

  clear(): void {
    this.cells.clear();
    this.entityCells.clear();
  }
}
```

- [ ] **Step 4: Run tests — verify pass**

- [ ] **Step 5: Commit tests then implementation**

```
test: add SpatialHash tests
feat: implement SpatialHash for entity spatial queries
```

---

### Task 6: Frustum culling for mob rendering

**Files:**

- Modify: `src/render/systems/mobRenderSystem.ts`
- Reference: `src/render/renderer.ts` (frustum)

- [ ] **Step 1: Read mobRenderSystem.ts and renderer.ts**

Understand how mob meshes are created, positioned, and rendered. Find the frustum object in renderer.ts.

- [ ] **Step 2: Add frustum check**

Before updating/animating a mob mesh each frame, check if the mob's position is within the camera frustum. If not, set `mesh.visible = false` and skip animation. If visible, proceed as normal.

```typescript
// In mob render update loop:
const pos = transforms.get(entity);
if (pos) {
  tempVec.set(pos.x, pos.y, pos.z);
  if (!frustum.containsPoint(tempVec)) {
    group.visible = false;
    continue; // skip animation for off-screen mobs
  }
  group.visible = true;
}
```

Use a reusable `THREE.Vector3` (avoid allocation). Import the frustum from renderer.ts or pass it as parameter.

- [ ] **Step 3: Run tests & manual check**

Run: `npx vitest run`
Manual: verify mobs still appear when walking toward them, disappear off-screen.

- [ ] **Step 4: Commit**

```
perf: add frustum culling for mob rendering
```

---

### Task 7: AI throttling for distant mobs

**Files:**

- Modify: `src/gameplay/systems/aiSystem.ts`
- Reference: `src/gameplay/data/gameplayConstants.ts`

- [ ] **Step 1: Read aiSystem.ts**

Understand the AI tick loop — how it iterates entities and calls behavior functions.

- [ ] **Step 2: Add distance-based throttling**

Add `AI_SLEEP_DISTANCE = 48` to `gameplayConstants.ts`. Add a module-level tick counter to `aiSystem.ts`:

```typescript
let aiTickCount = 0;
// In update():
aiTickCount++;
```

In the AI system entity loop:

- Calculate horizontal distance from player to mob
- If distance > AI_SLEEP_DISTANCE: only update every 10th tick (stagger using `entity % 10 !== aiTickCount % 10`)
- If distance <= AI_SLEEP_DISTANCE: update every tick (current behavior)

```typescript
const playerPos = getPlayerPosition(); // cached from Task 3
if (playerPos) {
  const dist = hDist(mobPos, playerPos);
  if (dist > AI_SLEEP_DISTANCE && entity % 10 !== aiTickCount % 10) {
    continue; // skip this mob this tick
  }
}
```

Note: `entity` is a numeric ID from the ECS, so `entity % 10` distributes mobs across ticks evenly.

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
The existing AI tests should still pass since they don't depend on distance.

- [ ] **Step 4: Commit**

```
perf: throttle AI updates for mobs beyond 48 blocks
```

---

### Task 8: Mob visibility state caching

**Files:**

- Modify: `src/render/systems/mobRenderSystem.ts`

- [ ] **Step 1: Read mobRenderSystem.ts animation section**

Find where it calls `getObjectByName()` for leg/body mesh toggling (perch state, etc.).

- [ ] **Step 2: Cache mesh references**

Instead of calling `group.getObjectByName('leftLeg')` etc. every frame, cache the mesh references in a Map after first lookup:

```typescript
const meshCache = new Map<number, { legs: THREE.Object3D[]; body: THREE.Object3D | null }>();

function getCachedMeshParts(entity: number, group: THREE.Group) {
  if (meshCache.has(entity)) return meshCache.get(entity)!;
  const parts = {
    legs: ['leftLeg', 'rightLeg', 'leftBackLeg', 'rightBackLeg', 'leftFrontLeg', 'rightFrontLeg']
      .map((n) => group.getObjectByName(n))
      .filter(Boolean) as THREE.Object3D[],
    body: group.getObjectByName('body') ?? null,
  };
  meshCache.set(entity, parts);
  return parts;
}
```

Clean up cache when entity is despawned.

- [ ] **Step 3: Run tests**

Run: `npx vitest run`

- [ ] **Step 4: Commit**

```
perf: cache mob mesh references to avoid per-frame getObjectByName
```

---

## Chunk 3: Block Lights & Fluid Optimization

### Task 9: Event-driven block light scanning

**Files:**

- Modify: `src/render/effects/blockLights.ts`
- Reference: `src/world/blockEvents.ts` (event bus)

- [ ] **Step 1: Read blockLights.ts**

Understand the current scanning: triple-nested loop over 3×3 chunks, 442K block lookups every 0.5s.

- [ ] **Step 2: Switch to event-driven + dirty flag**

Instead of rescanning every 0.5s:

1. Mark light cache as dirty when a `BlockPlaced` or `BlockBroken` event fires for a light-emitting block (torch, lantern, redstone lamp, furnace_lit, etc.)
2. Only rescan when dirty flag is set
3. After rescan, clear the dirty flag
4. Keep the 0.5s timer as a fallback maximum interval (don't rescan more often than every 0.5s even if dirty)

```typescript
let lightsDirty = true; // start dirty to do initial scan

bus.on('BlockPlaced', (ev) => {
  if (isLightEmitter(ev.blockType)) lightsDirty = true;
});
bus.on('BlockBroken', (ev) => {
  if (isLightEmitter(ev.blockType)) lightsDirty = true;
});

// In update:
if (lightsDirty && timeSinceLastScan >= 0.5) {
  rescanLights();
  lightsDirty = false;
  timeSinceLastScan = 0;
}
```

- [ ] **Step 3: Run tests & manual check**

Run: `npx vitest run`
Manual: place/break torches, verify lights update.

- [ ] **Step 4: Commit**

```
perf: switch block lights to event-driven scanning with dirty flag
```

---

### Task 10: Fluid simulation throttling

**Files:**

- Modify: `src/world/fluid/fluidSimulation.ts`

- [ ] **Step 1: Read fluidSimulation.ts**

Understand `tickFluids()` — how many blocks it processes per tick, how the spread queue works.

- [ ] **Step 2: Add per-tick budget**

If not already limited, add a maximum number of fluid updates per tick (e.g., 256). Process closest-to-player updates first if position data is available, otherwise FIFO.

```typescript
const MAX_FLUID_UPDATES_PER_TICK = 256;

export function tickFluids(cm: ChunkManager): void {
  let processed = 0;
  while (fluidQueue.length > 0 && processed < MAX_FLUID_UPDATES_PER_TICK) {
    const update = fluidQueue.shift()!;
    processFluidUpdate(cm, update);
    processed++;
  }
}
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run`

- [ ] **Step 4: Commit**

```
perf: add per-tick budget for fluid simulation (max 256 updates/tick)
```

---

## Chunk 4: Chunk Loading & Worker Pool

### Task 11: Worker pool for chunk generation (TDD)

**Files:**

- Create: `src/world/workers/workerPool.ts`
- Create: `src/tests/world/workerPool.test.ts`
- Modify: `src/world/chunkLoader.ts`

- [ ] **Step 1: Read chunkWorker.ts and chunkLoader.ts**

Understand the current single-worker pattern: how messages are sent, how results are received.

- [ ] **Step 2: Write worker pool tests**

Test that:

- Pool creates N workers
- Tasks are distributed round-robin
- Results are returned correctly
- Pool can be terminated
- Handles worker errors gracefully

Note: Testing actual Web Workers in vitest/jsdom is tricky. Write the pool logic as a class that accepts a worker factory, and test with mock workers.

- [ ] **Step 3: Implement WorkerPool**

The pool uses chunk key (`cx,cz`) as the request identifier. **Important:** The existing `chunkWorker.ts` does NOT echo a key field back. Two options:

- Option A: Modify `chunkWorker.ts` to echo a `key` field from the request into the response
- Option B: Use `cx,cz` from the response as the key (these are already returned)

Option B is simpler — use the chunk coords as the natural key:

```typescript
export class WorkerPool {
  private workers: Worker[];
  private nextWorker = 0;
  private pending = new Map<string, (data: ChunkWorkerResponse) => void>();

  constructor(workerFactory: () => Worker, count: number) {
    this.workers = Array.from({ length: count }, () => {
      const w = workerFactory();
      w.onmessage = (ev: MessageEvent<ChunkWorkerResponse>) => this.handleMessage(ev.data);
      return w;
    });
  }

  post(cx: number, cz: number, seed: number): Promise<ChunkWorkerResponse> {
    const key = `${cx},${cz}`;
    return new Promise((resolve) => {
      this.pending.set(key, resolve);
      this.workers[this.nextWorker].postMessage({ cx, cz, seed });
      this.nextWorker = (this.nextWorker + 1) % this.workers.length;
    });
  }

  private handleMessage(data: ChunkWorkerResponse): void {
    const key = `${data.cx},${data.cz}`;
    const resolve = this.pending.get(key);
    if (resolve) {
      this.pending.delete(key);
      resolve(data);
    }
  }

  terminate(): void {
    for (const w of this.workers) w.terminate();
  }
}
```

- [ ] **Step 4: Integrate into chunkLoader.ts**

Replace single worker usage with WorkerPool. Use `navigator.hardwareConcurrency` to determine pool size (default: `Math.min(navigator.hardwareConcurrency || 2, 4)`). The `post()` method signature matches the existing worker message format, so no changes to `chunkWorker.ts` are needed.

- [ ] **Step 5: Run tests & manual check**

Run: `npx vitest run`
Manual: load a world, verify chunks generate faster (especially at startup).

- [ ] **Step 6: Commit**

```
feat: implement worker pool for parallel chunk generation
```

---

### Task 12: Distance-priority chunk meshing

**Files:**

- Modify: `src/render/chunkMeshManager.ts`

- [ ] **Step 1: Read chunkMeshManager.ts processPendingMeshes**

Currently processes up to `MAX_DIRTY_PER_FRAME = 8` meshes in FIFO order.

- [ ] **Step 2: Sort pending meshes by distance to player**

Before processing, sort the pending mesh queue by: (1) frustum visibility (in-frustum first), then (2) distance to player. This satisfies the spec requirement for frustum-aware meshing priority.

```typescript
// In processPendingMeshes:
const playerPos = getPlayerPosition();
const frustum = getFrustum(); // from renderer.ts
if (playerPos) {
  const tempVec = new THREE.Vector3();
  pendingMeshes.sort((a, b) => {
    // Frustum priority: in-frustum chunks first
    const aInFrustum = frustum.containsPoint(tempVec.set(a.cx * 16 + 8, 32, a.cz * 16 + 8));
    const bInFrustum = frustum.containsPoint(tempVec.set(b.cx * 16 + 8, 32, b.cz * 16 + 8));
    if (aInFrustum !== bInFrustum) return aInFrustum ? -1 : 1;
    // Then by distance
    const da = (a.cx * 16 - playerPos.x) ** 2 + (a.cz * 16 - playerPos.z) ** 2;
    const db = (b.cx * 16 - playerPos.x) ** 2 + (b.cz * 16 - playerPos.z) ** 2;
    return da - db;
  });
}
```

Note: The `tempVec` should be a module-level reusable vector, not allocated per sort.

- [ ] **Step 3: Run tests & manual check**

Run: `npx vitest run`
Manual: load world, verify nearby terrain appears first.

- [ ] **Step 4: Commit**

```
perf: prioritize chunk meshing by distance to player
```

---

## Chunk 5: Batch Block Events & Extended Object Pooling

### Task 12b: Batch block events into single re-mesh

**Files:**

- Modify: `src/world/blockEvents.ts`
- Reference: `src/world/blockUpdateScheduler.ts`

This is a Phase 3 dependency — the redstone system needs batched block updates.

- [ ] **Step 1: Read current blockEvents.ts**

After Phase 1, block events go through the BlockUpdateScheduler. Currently each scheduled update triggers `remeshWithNeighbors()` individually. If 5 blocks change in the same chunk on the same tick, that's 5 remeshes.

- [ ] **Step 2: Deduplicate remesh calls**

In the flush handler, collect all unique chunk coordinates that need remeshing, then remesh each chunk only once:

```typescript
// In flush handler:
const chunksToRemesh = new Set<string>();
scheduler.flush((x, y, z) => {
  const cx = worldToChunk(x),
    cz = worldToChunk(z);
  chunksToRemesh.add(`${cx},${cz}`);
  // Still run gravity and fluid per-block
  applyGravityBlocks(ecs, cm, bus, x, y, z);
  onBlockChangedForFluids(cm, x, y, z);
});
// Batch remesh
for (const key of chunksToRemesh) {
  const [cx, cz] = key.split(',').map(Number);
  remeshChunkAt(cm, bus, cx * 16, cz * 16);
  // Also remesh neighbors if needed
}
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run`

- [ ] **Step 4: Manual test**

Break/place multiple blocks rapidly. Verify remeshing still works but feels smoother.

- [ ] **Step 5: Commit**

```
perf: batch block events into single remesh per chunk per tick
```

---

### Task 12c: Extended object pooling

**Files:**

- Modify: `src/core/utils/pool.ts`
- Modify: `src/render/systems/mobRenderSystem.ts` (use pooled vectors)
- Modify: `src/render/effects/particles.ts` (if not already pooled)

- [ ] **Step 1: Read pool.ts**

Understand the current Pool implementation.

- [ ] **Step 2: Add Vector3 pool**

Create a pool for `THREE.Vector3` to avoid allocations in hot render loops:

```typescript
import * as THREE from 'three';

const vec3Pool: THREE.Vector3[] = [];
let vec3Index = 0;

export function getPooledVec3(x = 0, y = 0, z = 0): THREE.Vector3 {
  if (vec3Index < vec3Pool.length) {
    return vec3Pool[vec3Index++].set(x, y, z);
  }
  const v = new THREE.Vector3(x, y, z);
  vec3Pool.push(v);
  vec3Index++;
  return v;
}

export function resetVec3Pool(): void {
  vec3Index = 0;
}
```

Call `resetVec3Pool()` at the start of each frame in the game loop.

- [ ] **Step 3: Use pooled vectors in mob render system**

Replace `new THREE.Vector3()` allocations in the mob render update loop with `getPooledVec3()`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run`

- [ ] **Step 5: Commit**

```
perf: add Vector3 object pool and use in render hot paths
```

---

## Chunk 6: LOD System

### Task 13: LOD mesher (TDD)

**Files:**

- Create: `src/world/meshing/lodMesher.ts`
- Create: `src/tests/world/lodMesher.test.ts`
- Reference: `src/world/meshing/greedyMesher.ts`

- [ ] **Step 1: Write LOD mesher tests**

Test that:

- LOD mesher produces fewer vertices than full mesher for the same chunk
- Transparent blocks (flowers, grass) are omitted in LOD
- Custom geometry blocks are treated as their base block type
- 2×2×2 voxel merging uses dominant block type
- Empty chunks produce empty mesh in both LOD and full mode
- Deterministic output

- [ ] **Step 2: Implement lodMesher**

The LOD mesher takes a chunk and produces a simplified mesh:

1. Downsample the chunk: for each 2×2×2 group of blocks, pick the most common solid block type
2. Run a simplified greedy mesh on the downsampled data (8×8×32 instead of 16×16×64)
3. Skip transparent/decorative blocks entirely
4. Skip custom block geometry (no doors, fences, etc.)
5. Return mesh data in the same format as `buildChunkMesh`

```typescript
export function buildLodMesh(chunk: Chunk, neighbors: NeighborChunks): ChunkMeshData {
  // 1. Downsample 16x16x64 → 8x8x32
  const downsampled = downsampleChunk(chunk);
  // 2. Run greedy mesh on downsampled data
  return greedyMeshLod(downsampled, neighbors);
}
```

- [ ] **Step 3: Run tests — verify pass**

- [ ] **Step 4: Commit**

```
feat: implement LOD mesher with 2x2x2 voxel merging
```

---

### Task 14: Integrate LOD into chunk mesh manager

**Files:**

- Modify: `src/render/chunkMeshManager.ts`
- Modify: `src/world/chunkLoader.ts`
- Reference: `src/ui/settingsManager.ts` (renderDistance)

- [ ] **Step 1: Read chunkMeshManager.ts**

Understand how meshes are created, stored, and swapped.

- [ ] **Step 2: Add LOD level tracking**

Each chunk gets a LOD level based on distance to player:

- Distance 0-4 chunks (0-64 blocks): LOD 0 (full mesh)
- Distance 5-12 chunks (64-192 blocks): LOD 1 (simplified mesh)

Note: Spec defines boundaries in blocks; implementation uses chunk coordinates (1 chunk = 16 blocks).

Store LOD level per chunk. When a chunk transitions between LOD levels (player moves), re-mesh it.

- [ ] **Step 3: Use lodMesher for distant chunks**

When processing pending meshes for LOD 1 chunks, use `buildLodMesh()` instead of `buildChunkMesh()`.

- [ ] **Step 4: Add LOD transition**

When a chunk transitions from LOD 1 to LOD 0 (player approaching), prioritize it for re-meshing with full detail.

- [ ] **Step 5: Run tests & manual check**

Run: `npx vitest run`
Manual: increase render distance, verify distant chunks have fewer details but no visual artifacts at distance.

- [ ] **Step 6: Commit**

```
feat: integrate LOD system with distance-based mesh quality
```

---

## Chunk 7: Final Verification

Note on instanced mob rendering: The spec calls for instanced rendering of same-type mobs using `THREE.InstancedMesh`. This requires a significant refactor of the mob mesh pipeline (each mob type currently builds unique geometry per instance). Given the effort vs. impact ratio with the frustum culling and mesh caching already in place, this is deferred as a stretch goal. If FPS is still an issue after all other optimizations, implement it as a follow-up task.

### Task 15: Full Phase 2 verification

- [ ] **Step 1: Run full test suite**

Run: `npx vitest run`
Expected: All tests pass

- [ ] **Step 2: Run lint**

Run: `npx eslint src`
Expected: No new errors

- [ ] **Step 3: Run build**

Run: `npx tsc --noEmit && npx vite build`
Expected: Successful build

- [ ] **Step 4: Manual performance test**

Run `npx vite`, play the game:

1. Set render distance to 8 — should be smoother than before
2. Walk into a mob-heavy area — FPS should stay higher
3. Place/break torches — lights should update correctly
4. Pour water — should spread without lag spikes
5. Open settings, try different FPS limits — should work

- [ ] **Step 5: Compare chunk loading speed**

Load a new world. Time how long until all visible chunks are loaded. Should be noticeably faster than before (worker pool).
