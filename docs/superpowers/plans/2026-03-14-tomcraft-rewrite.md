# TomCraft Full Rewrite Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite TomCraft from scratch with ECS architecture, aggressive modularity (<200 lines/file), performance optimizations, and beautiful shaders.

**Architecture:** Entity-Component-System with strict layer separation: core (pure TS) → world (voxel data) → gameplay (ECS mechanics) → render (Three.js) → ui (DOM). Fixed-timestep game loop with interpolated rendering.

**Tech Stack:** TypeScript 5.6, Three.js r170, Vite 6, simplex-noise 4, Vitest 2, Husky + lint-staged, vite-plugin-glsl

**Spec:** `docs/superpowers/specs/2026-03-14-tomcraft-rewrite-design.md`

---

## Chunk 1: Project Setup & Core ECS

### Task 1: Clean Slate & Tooling Setup

**Files:**
- Modify: `package.json`
- Modify: `eslint.config.js`
- Modify: `vite.config.ts`
- Modify: `tsconfig.json`
- Create: `.husky/pre-commit`
- Create: `.lintstagedrc.json`

- [ ] **Step 1: Remove old src/ and create new directory structure**

```bash
# Back up old source for reference
mv src src_old
mkdir -p src/core/ecs src/core/math src/core/events src/core/utils
mkdir -p src/world/block src/world/chunk src/world/generation src/world/meshing src/world/storage src/world/workers
mkdir -p src/gameplay/components src/gameplay/systems src/gameplay/crafting
mkdir -p src/render/shaders src/render/sky src/render/effects src/render/systems
mkdir -p src/ui src/audio
mkdir -p src/tests/core src/tests/world src/tests/gameplay
```

- [ ] **Step 2: Install new dependencies**

```bash
pnpm add -D vite-plugin-glsl husky lint-staged eslint-plugin-import
```

- [ ] **Step 3: Update vite.config.ts**

```ts
import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
  plugins: [glsl()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: { manualChunks: undefined },
    },
  },
  worker: { format: 'es' },
});
```

- [ ] **Step 4: Update eslint.config.js with strict rules**

```js
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 30, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-function-return-type': ['error', {
        allowExpressions: true,
        allowTypedFunctionExpressions: true,
      }],
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['three', 'three/*'], message: 'Three.js imports only allowed in render/' },
        ],
      }],
    },
  },
  {
    files: ['src/render/**/*.ts', 'src/game.ts', 'src/main.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['src/tests/**/*.ts'],
    rules: {
      'max-lines-per-function': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
    },
  },
  { ignores: ['dist/', 'src_old/'] },
);
```

- [ ] **Step 5: Set up Husky + lint-staged**

```bash
npx husky init
```

`.lintstagedrc.json`:
```json
{
  "*.ts": ["eslint --fix", "prettier --write"],
  "*.{json,md,glsl}": ["prettier --write"]
}
```

`.husky/pre-commit`:
```bash
npx lint-staged
npx tsc --noEmit
npx vitest run --passWithNoTests
```

- [ ] **Step 6: Create placeholder main.ts and index.html entry**

`src/main.ts`:
```ts
console.log('TomCraft v2 — bootstrapping...');
```

- [ ] **Step 7: Verify build works**

```bash
pnpm build
pnpm dev # should show console log in browser
```

---

### Task 2: Entity & Component Core

**Files:**
- Create: `src/core/ecs/entity.ts`
- Create: `src/core/ecs/component.ts`
- Test: `src/tests/core/ecs.test.ts`

- [ ] **Step 1: Write failing tests for entity creation and component storage**

`src/tests/core/ecs.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { createEntityManager } from '../../core/ecs/entity';
import { ComponentStore } from '../../core/ecs/component';

describe('EntityManager', () => {
  it('creates entities with incrementing IDs', () => {
    const em = createEntityManager();
    const e1 = em.create();
    const e2 = em.create();
    expect(e1).toBe(0);
    expect(e2).toBe(1);
  });

  it('recycles destroyed entity IDs', () => {
    const em = createEntityManager();
    const e1 = em.create();
    em.destroy(e1);
    const e2 = em.create();
    expect(e2).toBe(0);
  });

  it('tracks alive entities', () => {
    const em = createEntityManager();
    const e = em.create();
    expect(em.isAlive(e)).toBe(true);
    em.destroy(e);
    expect(em.isAlive(e)).toBe(false);
  });
});

describe('ComponentStore', () => {
  it('sets and gets component data', () => {
    const store = new ComponentStore<{ x: number; y: number }>();
    store.set(0, { x: 1, y: 2 });
    expect(store.get(0)).toEqual({ x: 1, y: 2 });
  });

  it('removes component data', () => {
    const store = new ComponentStore<{ val: number }>();
    store.set(0, { val: 42 });
    store.remove(0);
    expect(store.has(0)).toBe(false);
  });

  it('iterates over all entries', () => {
    const store = new ComponentStore<{ n: number }>();
    store.set(0, { n: 1 });
    store.set(2, { n: 3 });
    const entries = [...store.entries()];
    expect(entries).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm vitest run src/tests/core/ecs.test.ts
```
Expected: FAIL — modules not found

- [ ] **Step 3: Implement entity.ts**

`src/core/ecs/entity.ts`:
```ts
export type Entity = number;

export interface EntityManager {
  create(): Entity;
  destroy(entity: Entity): void;
  isAlive(entity: Entity): boolean;
  all(): ReadonlySet<Entity>;
}

export function createEntityManager(): EntityManager {
  let nextId = 0;
  const alive = new Set<Entity>();
  const recycled: Entity[] = [];

  return {
    create(): Entity {
      const id = recycled.length > 0 ? recycled.pop()! : nextId++;
      alive.add(id);
      return id;
    },
    destroy(entity: Entity): void {
      if (alive.delete(entity)) {
        recycled.push(entity);
      }
    },
    isAlive(entity: Entity): boolean {
      return alive.has(entity);
    },
    all(): ReadonlySet<Entity> {
      return alive;
    },
  };
}
```

- [ ] **Step 4: Implement component.ts**

`src/core/ecs/component.ts`:
```ts
import type { Entity } from './entity';

export class ComponentStore<T> {
  private data = new Map<Entity, T>();

  set(entity: Entity, value: T): void {
    this.data.set(entity, value);
  }

  get(entity: Entity): T | undefined {
    return this.data.get(entity);
  }

  has(entity: Entity): boolean {
    return this.data.has(entity);
  }

  remove(entity: Entity): boolean {
    return this.data.delete(entity);
  }

  entries(): IterableIterator<[Entity, T]> {
    return this.data.entries();
  }

  values(): IterableIterator<T> {
    return this.data.values();
  }

  get size(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }
}
```

- [ ] **Step 5: Run tests and verify they pass**

```bash
pnpm vitest run src/tests/core/ecs.test.ts
```
Expected: all PASS

---

### Task 3: Query System

**Files:**
- Create: `src/core/ecs/query.ts`
- Modify: `src/tests/core/ecs.test.ts`

- [ ] **Step 1: Write failing tests for query**

Add to `src/tests/core/ecs.test.ts`:
```ts
import { queryEntities } from '../../core/ecs/query';

describe('queryEntities', () => {
  it('returns entities that have all required components', () => {
    const storeA = new ComponentStore<{ a: number }>();
    const storeB = new ComponentStore<{ b: string }>();
    storeA.set(0, { a: 1 });
    storeA.set(1, { a: 2 });
    storeB.set(1, { b: 'x' });
    storeB.set(2, { b: 'y' });

    const result = queryEntities([storeA, storeB]);
    expect(result).toEqual([1]);
  });

  it('returns empty array when no entities match', () => {
    const storeA = new ComponentStore<{ a: number }>();
    const storeB = new ComponentStore<{ b: number }>();
    storeA.set(0, { a: 1 });
    storeB.set(1, { b: 2 });

    const result = queryEntities([storeA, storeB]);
    expect(result).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm vitest run src/tests/core/ecs.test.ts
```

- [ ] **Step 3: Implement query.ts**

`src/core/ecs/query.ts`:
```ts
import type { Entity } from './entity';
import type { ComponentStore } from './component';

export function queryEntities(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  stores: ComponentStore<any>[],
): Entity[] {
  if (stores.length === 0) return [];

  // Use smallest store as base for iteration
  let smallest = stores[0];
  for (let i = 1; i < stores.length; i++) {
    if (stores[i].size < smallest.size) {
      smallest = stores[i];
    }
  }

  const result: Entity[] = [];
  for (const [entity] of smallest.entries()) {
    let hasAll = true;
    for (const store of stores) {
      if (store === smallest) continue;
      if (!store.has(entity)) {
        hasAll = false;
        break;
      }
    }
    if (hasAll) result.push(entity);
  }

  return result;
}
```

- [ ] **Step 4: Run tests and verify they pass**

```bash
pnpm vitest run src/tests/core/ecs.test.ts
```

---

### Task 4: System Scheduler

**Files:**
- Create: `src/core/ecs/system.ts`

- [ ] **Step 1: Implement system.ts**

`src/core/ecs/system.ts`:
```ts
export interface System {
  readonly name: string;
  update(dt: number): void;
}

export class SystemScheduler {
  private systems: System[] = [];

  register(system: System): void {
    this.systems.push(system);
  }

  update(dt: number): void {
    for (const system of this.systems) {
      system.update(dt);
    }
  }

  getAll(): readonly System[] {
    return this.systems;
  }
}
```

---

### Task 5: ECS World (Facade)

**Files:**
- Create: `src/core/ecs/world.ts`
- Modify: `src/tests/core/ecs.test.ts`

- [ ] **Step 1: Write failing test for ECS World**

Add to `src/tests/core/ecs.test.ts`:
```ts
import { EcsWorld } from '../../core/ecs/world';

describe('EcsWorld', () => {
  it('creates entities and manages components', () => {
    const world = new EcsWorld();
    const store = new ComponentStore<{ hp: number }>();
    const entity = world.spawn();
    store.set(entity, { hp: 100 });

    expect(world.isAlive(entity)).toBe(true);
    expect(store.get(entity)?.hp).toBe(100);

    world.despawn(entity);
    expect(world.isAlive(entity)).toBe(false);
  });

  it('runs registered systems in order', () => {
    const world = new EcsWorld();
    const order: string[] = [];
    world.registerSystem({
      name: 'A',
      update: () => order.push('A'),
    });
    world.registerSystem({
      name: 'B',
      update: () => order.push('B'),
    });
    world.update(1 / 60);
    expect(order).toEqual(['A', 'B']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement world.ts**

`src/core/ecs/world.ts`:
```ts
import { createEntityManager, type Entity, type EntityManager } from './entity';
import { SystemScheduler, type System } from './system';

export class EcsWorld {
  private entities: EntityManager;
  private scheduler: SystemScheduler;

  constructor() {
    this.entities = createEntityManager();
    this.scheduler = new SystemScheduler();
  }

  spawn(): Entity {
    return this.entities.create();
  }

  despawn(entity: Entity): void {
    this.entities.destroy(entity);
  }

  isAlive(entity: Entity): boolean {
    return this.entities.isAlive(entity);
  }

  allEntities(): ReadonlySet<Entity> {
    return this.entities.all();
  }

  registerSystem(system: System): void {
    this.scheduler.register(system);
  }

  update(dt: number): void {
    this.scheduler.update(dt);
  }
}
```

- [ ] **Step 4: Run tests and verify they pass**

```bash
pnpm vitest run src/tests/core/ecs.test.ts
```

---

### Task 6: EventBus

**Files:**
- Create: `src/core/events/eventBus.ts`
- Create: `src/tests/core/eventBus.test.ts`

- [ ] **Step 1: Write failing tests**

`src/tests/core/eventBus.test.ts`:
```ts
import { describe, it, expect, vi } from 'vitest';
import { EventBus } from '../../core/events/eventBus';

describe('EventBus', () => {
  it('delivers events to subscribers', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.on('test', handler);
    bus.emit('test', { value: 42 });
    expect(handler).toHaveBeenCalledWith({ value: 42 });
  });

  it('allows unsubscribing', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    const unsub = bus.on('test', handler);
    unsub();
    bus.emit('test', { value: 1 });
    expect(handler).not.toHaveBeenCalled();
  });

  it('supports multiple subscribers', () => {
    const bus = new EventBus();
    const a = vi.fn();
    const b = vi.fn();
    bus.on('evt', a);
    bus.on('evt', b);
    bus.emit('evt', null);
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement eventBus.ts**

`src/core/events/eventBus.ts`:
```ts
type Handler<T = unknown> = (data: T) => void;

export class EventBus {
  private listeners = new Map<string, Set<Handler>>();

  on<T>(event: string, handler: Handler<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const handlers = this.listeners.get(event)!;
    handlers.add(handler as Handler);
    return () => handlers.delete(handler as Handler);
  }

  emit<T>(event: string, data: T): void {
    const handlers = this.listeners.get(event);
    if (!handlers) return;
    for (const handler of handlers) {
      handler(data);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
```

- [ ] **Step 4: Run tests and verify they pass**

```bash
pnpm vitest run src/tests/core/eventBus.test.ts
```

---

### Task 7: Math Utilities

**Files:**
- Create: `src/core/math/vector3.ts`
- Create: `src/core/math/aabb.ts`
- Create: `src/core/utils/constants.ts`
- Create: `src/core/utils/pool.ts`

- [ ] **Step 1: Implement vector3.ts**

`src/core/math/vector3.ts`:
```ts
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return { x, y, z };
}

export function vec3Add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function vec3Sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function vec3Scale(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function vec3Length(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

export function vec3DistSq(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

export function vec3Normalize(v: Vec3): Vec3 {
  const len = vec3Length(v);
  if (len === 0) return { x: 0, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}
```

- [ ] **Step 2: Implement aabb.ts**

`src/core/math/aabb.ts`:
```ts
import type { Vec3 } from './vector3';

export interface AABB {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
}

export function aabbFromCenter(pos: Vec3, w: number, h: number, d: number): AABB {
  const hw = w / 2;
  const hd = d / 2;
  return {
    minX: pos.x - hw, minY: pos.y, minZ: pos.z - hd,
    maxX: pos.x + hw, maxY: pos.y + h, maxZ: pos.z + hd,
  };
}

export function aabbIntersects(a: AABB, b: AABB): boolean {
  return (
    a.minX < b.maxX && a.maxX > b.minX &&
    a.minY < b.maxY && a.maxY > b.minY &&
    a.minZ < b.maxZ && a.maxZ > b.minZ
  );
}

export function aabbContainsPoint(box: AABB, p: Vec3): boolean {
  return (
    p.x >= box.minX && p.x <= box.maxX &&
    p.y >= box.minY && p.y <= box.maxY &&
    p.z >= box.minZ && p.z <= box.maxZ
  );
}
```

- [ ] **Step 3: Implement constants.ts**

`src/core/utils/constants.ts`:
```ts
export const CHUNK_WIDTH = 16;
export const CHUNK_DEPTH = 16;
export const CHUNK_HEIGHT = 64;
export const CHUNK_VOLUME = CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT;

export const TICK_RATE = 1 / 60;
export const SEA_LEVEL = 18;
export const GRAVITY = 22;
export const JUMP_VELOCITY = 7.5;

export const PLAYER_WIDTH = 0.6;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_CROUCH_HEIGHT = 1.5;

export const WALK_SPEED = 5;
export const SPRINT_SPEED = 8;
export const CROUCH_SPEED = 2.2;

export const REACH_DISTANCE = 6;
export const DAY_CYCLE_DURATION = 600;
```

- [ ] **Step 4: Implement pool.ts**

`src/core/utils/pool.ts`:
```ts
export class ObjectPool<T> {
  private pool: T[] = [];

  constructor(
    private factory: () => T,
    private reset: (obj: T) => void,
    preallocate = 0,
  ) {
    for (let i = 0; i < preallocate; i++) {
      this.pool.push(factory());
    }
  }

  acquire(): T {
    if (this.pool.length > 0) {
      return this.pool.pop()!;
    }
    return this.factory();
  }

  release(obj: T): void {
    this.reset(obj);
    this.pool.push(obj);
  }

  get available(): number {
    return this.pool.length;
  }
}
```

---

### Task 8: Noise Wrapper

**Files:**
- Create: `src/core/math/noise.ts`
- Create: `src/tests/core/noise.test.ts`

- [ ] **Step 1: Write failing tests**

`src/tests/core/noise.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { NoiseGenerator } from '../../core/math/noise';

describe('NoiseGenerator', () => {
  it('produces deterministic output for same seed', () => {
    const a = new NoiseGenerator(12345);
    const b = new NoiseGenerator(12345);
    expect(a.fbm2D(10, 20, 4, 0.5)).toBe(b.fbm2D(10, 20, 4, 0.5));
  });

  it('produces different output for different seeds', () => {
    const a = new NoiseGenerator(111);
    const b = new NoiseGenerator(222);
    expect(a.fbm2D(10, 20, 4, 0.5)).not.toBe(b.fbm2D(10, 20, 4, 0.5));
  });

  it('returns values in roughly [-1, 1] range', () => {
    const ng = new NoiseGenerator(42);
    for (let i = 0; i < 100; i++) {
      const val = ng.fbm2D(i * 0.1, i * 0.3, 4, 0.5);
      expect(val).toBeGreaterThanOrEqual(-2);
      expect(val).toBeLessThanOrEqual(2);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement noise.ts**

`src/core/math/noise.ts`:
```ts
import { createNoise2D, createNoise3D } from 'simplex-noise';

function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class NoiseGenerator {
  private noise2D: ReturnType<typeof createNoise2D>;
  private noise3D: ReturnType<typeof createNoise3D>;

  constructor(seed: number) {
    const rng = mulberry32(seed);
    this.noise2D = createNoise2D(rng);
    this.noise3D = createNoise3D(rng);
  }

  fbm2D(x: number, y: number, octaves: number, persistence: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;

    for (let i = 0; i < octaves; i++) {
      value += this.noise2D(x * frequency, y * frequency) * amplitude;
      maxAmp += amplitude;
      amplitude *= persistence;
      frequency *= 2;
    }

    return value / maxAmp;
  }

  fbm3D(x: number, y: number, z: number, octaves: number, persistence: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;

    for (let i = 0; i < octaves; i++) {
      value += this.noise3D(x * frequency, y * frequency, z * frequency) * amplitude;
      maxAmp += amplitude;
      amplitude *= persistence;
      frequency *= 2;
    }

    return value / maxAmp;
  }

  raw2D(x: number, y: number): number {
    return this.noise2D(x, y);
  }

  raw3D(x: number, y: number, z: number): number {
    return this.noise3D(x, y, z);
  }
}
```

- [ ] **Step 4: Run tests and verify they pass**

```bash
pnpm vitest run src/tests/core/noise.test.ts
```

---

## Chunk 2: World Layer (Blocks, Chunks, Meshing)

### Task 9: Block Type System

**Files:**
- Create: `src/world/block/blockType.ts`
- Create: `src/world/block/blockRegistry.ts`
- Create: `src/world/block/blockFace.ts`

- [ ] **Step 1: Implement blockType.ts**

`src/world/block/blockType.ts`:
```ts
export enum BlockType {
  AIR = 0,
  STONE = 1,
  DIRT = 2,
  GRASS = 3,
  SAND = 4,
  WATER = 5,
  WOOD_OAK = 6,
  LEAVES_OAK = 7,
  BEDROCK = 8,
  GRAVEL = 9,
  COAL_ORE = 10,
  IRON_ORE = 11,
  GOLD_ORE = 12,
  DIAMOND_ORE = 13,
  SNOW = 14,
  ICE = 15,
  CLAY = 16,
  SANDSTONE = 17,
  OBSIDIAN = 18,
  PLANKS_OAK = 19,
  GLASS = 20,
  STONE_BRICKS = 21,
  CRAFTING_TABLE = 22,
  WOOD_BIRCH = 23,
  LEAVES_BIRCH = 24,
  WOOD_SPRUCE = 25,
  LEAVES_SPRUCE = 26,
  RED_SAND = 27,
  TERRACOTTA = 28,
  CACTUS = 29,
  TALL_GRASS = 30,
  FLOWER_RED = 31,
  FLOWER_YELLOW = 32,
}
```

- [ ] **Step 2: Implement blockFace.ts**

`src/world/block/blockFace.ts`:
```ts
export enum BlockFace {
  TOP = 0,
  BOTTOM = 1,
  FRONT = 2,
  BACK = 3,
  LEFT = 4,
  RIGHT = 5,
}

export const FACE_NORMALS: Record<BlockFace, [number, number, number]> = {
  [BlockFace.TOP]: [0, 1, 0],
  [BlockFace.BOTTOM]: [0, -1, 0],
  [BlockFace.FRONT]: [0, 0, 1],
  [BlockFace.BACK]: [0, 0, -1],
  [BlockFace.LEFT]: [-1, 0, 0],
  [BlockFace.RIGHT]: [1, 0, 0],
};

export const FACE_LIGHT: Record<BlockFace, number> = {
  [BlockFace.TOP]: 1.0,
  [BlockFace.BOTTOM]: 0.5,
  [BlockFace.FRONT]: 0.75,
  [BlockFace.BACK]: 0.6,
  [BlockFace.LEFT]: 0.7,
  [BlockFace.RIGHT]: 0.85,
};
```

- [ ] **Step 3: Implement blockRegistry.ts**

`src/world/block/blockRegistry.ts`:
```ts
import { BlockType } from './blockType';

export interface BlockDef {
  solid: boolean;
  transparent: boolean;
  crossSprite: boolean;
  hardness: number;
  textureIndex: number;
}

const defs = new Map<BlockType, BlockDef>();

function register(type: BlockType, def: BlockDef): void {
  defs.set(type, def);
}

export function getBlockDef(type: BlockType): BlockDef {
  return defs.get(type) ?? { solid: false, transparent: true, crossSprite: false, hardness: 0, textureIndex: 0 };
}

export function isSolid(type: BlockType): boolean {
  return getBlockDef(type).solid;
}

export function isTransparent(type: BlockType): boolean {
  return getBlockDef(type).transparent;
}

export function isCrossSprite(type: BlockType): boolean {
  return getBlockDef(type).crossSprite;
}

// Register all blocks
register(BlockType.STONE, { solid: true, transparent: false, crossSprite: false, hardness: 4, textureIndex: 1 });
register(BlockType.DIRT, { solid: true, transparent: false, crossSprite: false, hardness: 1, textureIndex: 2 });
register(BlockType.GRASS, { solid: true, transparent: false, crossSprite: false, hardness: 1, textureIndex: 3 });
register(BlockType.SAND, { solid: true, transparent: false, crossSprite: false, hardness: 0.8, textureIndex: 4 });
register(BlockType.WATER, { solid: false, transparent: true, crossSprite: false, hardness: 0, textureIndex: 5 });
register(BlockType.WOOD_OAK, { solid: true, transparent: false, crossSprite: false, hardness: 2, textureIndex: 6 });
register(BlockType.LEAVES_OAK, { solid: true, transparent: true, crossSprite: false, hardness: 0.3, textureIndex: 7 });
register(BlockType.BEDROCK, { solid: true, transparent: false, crossSprite: false, hardness: Infinity, textureIndex: 8 });
register(BlockType.GRAVEL, { solid: true, transparent: false, crossSprite: false, hardness: 1, textureIndex: 9 });
register(BlockType.COAL_ORE, { solid: true, transparent: false, crossSprite: false, hardness: 4, textureIndex: 10 });
register(BlockType.IRON_ORE, { solid: true, transparent: false, crossSprite: false, hardness: 5, textureIndex: 11 });
register(BlockType.GOLD_ORE, { solid: true, transparent: false, crossSprite: false, hardness: 5, textureIndex: 12 });
register(BlockType.DIAMOND_ORE, { solid: true, transparent: false, crossSprite: false, hardness: 6, textureIndex: 13 });
register(BlockType.SNOW, { solid: true, transparent: false, crossSprite: false, hardness: 0.5, textureIndex: 14 });
register(BlockType.ICE, { solid: true, transparent: true, crossSprite: false, hardness: 1.5, textureIndex: 15 });
register(BlockType.CLAY, { solid: true, transparent: false, crossSprite: false, hardness: 1, textureIndex: 16 });
register(BlockType.SANDSTONE, { solid: true, transparent: false, crossSprite: false, hardness: 3, textureIndex: 17 });
register(BlockType.OBSIDIAN, { solid: true, transparent: false, crossSprite: false, hardness: 50, textureIndex: 18 });
register(BlockType.PLANKS_OAK, { solid: true, transparent: false, crossSprite: false, hardness: 2, textureIndex: 19 });
register(BlockType.GLASS, { solid: true, transparent: true, crossSprite: false, hardness: 0.3, textureIndex: 20 });
register(BlockType.STONE_BRICKS, { solid: true, transparent: false, crossSprite: false, hardness: 4, textureIndex: 21 });
register(BlockType.CRAFTING_TABLE, { solid: true, transparent: false, crossSprite: false, hardness: 2, textureIndex: 22 });
register(BlockType.WOOD_BIRCH, { solid: true, transparent: false, crossSprite: false, hardness: 2, textureIndex: 23 });
register(BlockType.LEAVES_BIRCH, { solid: true, transparent: true, crossSprite: false, hardness: 0.3, textureIndex: 24 });
register(BlockType.WOOD_SPRUCE, { solid: true, transparent: false, crossSprite: false, hardness: 2, textureIndex: 25 });
register(BlockType.LEAVES_SPRUCE, { solid: true, transparent: true, crossSprite: false, hardness: 0.3, textureIndex: 26 });
register(BlockType.RED_SAND, { solid: true, transparent: false, crossSprite: false, hardness: 0.8, textureIndex: 27 });
register(BlockType.TERRACOTTA, { solid: true, transparent: false, crossSprite: false, hardness: 3, textureIndex: 28 });
register(BlockType.CACTUS, { solid: true, transparent: false, crossSprite: false, hardness: 0.5, textureIndex: 29 });
register(BlockType.TALL_GRASS, { solid: false, transparent: true, crossSprite: true, hardness: 0, textureIndex: 30 });
register(BlockType.FLOWER_RED, { solid: false, transparent: true, crossSprite: true, hardness: 0, textureIndex: 31 });
register(BlockType.FLOWER_YELLOW, { solid: false, transparent: true, crossSprite: true, hardness: 0, textureIndex: 32 });
```

---

### Task 10: Chunk Data

**Files:**
- Create: `src/world/chunk/chunk.ts`
- Create: `src/world/chunk/chunkCoord.ts`
- Create: `src/tests/world/chunk.test.ts`

- [ ] **Step 1: Write failing tests**

`src/tests/world/chunk.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { worldToChunk, localToIndex } from '../../world/chunk/chunkCoord';

describe('Chunk', () => {
  it('starts filled with AIR', () => {
    const chunk = new Chunk(0, 0);
    expect(chunk.getBlock(0, 0, 0)).toBe(BlockType.AIR);
  });

  it('sets and gets blocks', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(5, 10, 3, BlockType.STONE);
    expect(chunk.getBlock(5, 10, 3)).toBe(BlockType.STONE);
  });

  it('returns AIR for out-of-bounds', () => {
    const chunk = new Chunk(0, 0);
    expect(chunk.getBlock(-1, 0, 0)).toBe(BlockType.AIR);
    expect(chunk.getBlock(16, 0, 0)).toBe(BlockType.AIR);
  });

  it('tracks dirty state', () => {
    const chunk = new Chunk(0, 0);
    expect(chunk.isDirty).toBe(true); // new chunks are dirty
    chunk.clearDirty();
    expect(chunk.isDirty).toBe(false);
    chunk.setBlock(0, 0, 0, BlockType.DIRT);
    expect(chunk.isDirty).toBe(true);
  });
});

describe('chunkCoord', () => {
  it('converts world coords to chunk coords', () => {
    expect(worldToChunk(17)).toBe(1);
    expect(worldToChunk(-1)).toBe(-1);
    expect(worldToChunk(0)).toBe(0);
    expect(worldToChunk(15)).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement chunkCoord.ts**

`src/world/chunk/chunkCoord.ts`:
```ts
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';

export function worldToChunk(coord: number): number {
  return Math.floor(coord / CHUNK_WIDTH);
}

export function worldToLocal(coord: number): number {
  return ((coord % CHUNK_WIDTH) + CHUNK_WIDTH) % CHUNK_WIDTH;
}

export function localToIndex(x: number, y: number, z: number): number {
  return x + z * CHUNK_WIDTH + y * CHUNK_WIDTH * CHUNK_DEPTH;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function isInBounds(x: number, y: number, z: number): boolean {
  return x >= 0 && x < CHUNK_WIDTH && y >= 0 && y < CHUNK_HEIGHT && z >= 0 && z < CHUNK_DEPTH;
}
```

- [ ] **Step 4: Implement chunk.ts**

`src/world/chunk/chunk.ts`:
```ts
import { CHUNK_VOLUME } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { localToIndex, isInBounds } from './chunkCoord';

export class Chunk {
  readonly cx: number;
  readonly cz: number;
  readonly blocks: Uint8Array;
  readonly light: Uint8Array;
  private dirty = true;

  constructor(cx: number, cz: number) {
    this.cx = cx;
    this.cz = cz;
    this.blocks = new Uint8Array(CHUNK_VOLUME);
    this.light = new Uint8Array(CHUNK_VOLUME);
  }

  getBlock(x: number, y: number, z: number): BlockType {
    if (!isInBounds(x, y, z)) return BlockType.AIR;
    return this.blocks[localToIndex(x, y, z)] as BlockType;
  }

  setBlock(x: number, y: number, z: number, type: BlockType): void {
    if (!isInBounds(x, y, z)) return;
    this.blocks[localToIndex(x, y, z)] = type;
    this.dirty = true;
  }

  get isDirty(): boolean {
    return this.dirty;
  }

  markDirty(): void {
    this.dirty = true;
  }

  clearDirty(): void {
    this.dirty = false;
  }

  serialize(): ArrayBuffer {
    return this.blocks.buffer.slice(0);
  }

  static deserialize(cx: number, cz: number, buffer: ArrayBuffer): Chunk {
    const chunk = new Chunk(cx, cz);
    chunk.blocks.set(new Uint8Array(buffer));
    return chunk;
  }
}
```

- [ ] **Step 5: Run tests and verify they pass**

```bash
pnpm vitest run src/tests/world/chunk.test.ts
```

---

### Task 11: Greedy Mesher

**Files:**
- Create: `src/world/meshing/greedyMesher.ts`
- Create: `src/world/meshing/crossMesher.ts`
- Create: `src/world/meshing/meshBuilder.ts`
- Create: `src/tests/world/mesher.test.ts`

- [ ] **Step 1: Write failing test**

`src/tests/world/mesher.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { buildChunkMesh, type MeshData } from '../../world/meshing/meshBuilder';

describe('buildChunkMesh', () => {
  it('produces no geometry for empty chunk', () => {
    const chunk = new Chunk(0, 0);
    const mesh = buildChunkMesh(chunk);
    expect(mesh.positions.length).toBe(0);
  });

  it('produces geometry for a single block', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(8, 8, 8, BlockType.STONE);
    const mesh = buildChunkMesh(chunk);
    // 6 faces × 4 vertices × 3 components = 72
    expect(mesh.positions.length).toBe(72);
  });

  it('culls internal faces between adjacent blocks', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(8, 8, 8, BlockType.STONE);
    chunk.setBlock(9, 8, 8, BlockType.STONE);
    const mesh = buildChunkMesh(chunk);
    // 2 blocks = 12 faces, minus 2 shared = 10 faces × 4 verts × 3 = 120
    expect(mesh.positions.length).toBe(120);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement meshBuilder.ts (output types)**

`src/world/meshing/meshBuilder.ts`:
```ts
import type { Chunk } from '../chunk/chunk';
import { greedyMesh } from './greedyMesher';
import { buildCrossSprites } from './crossMesher';

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  ao: Float32Array;
  tileIndices: Float32Array;
}

export function buildChunkMesh(chunk: Chunk): MeshData {
  const solidGeo = greedyMesh(chunk);
  const crossGeo = buildCrossSprites(chunk);

  const totalVerts = solidGeo.vertCount + crossGeo.vertCount;
  const totalIdx = solidGeo.indexCount + crossGeo.indexCount;

  if (totalVerts === 0) {
    return {
      positions: new Float32Array(0),
      normals: new Float32Array(0),
      uvs: new Float32Array(0),
      colors: new Float32Array(0),
      indices: new Uint32Array(0),
      ao: new Float32Array(0),
      tileIndices: new Float32Array(0),
    };
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);
  const ao = new Float32Array(totalVerts);
  const tileIndices = new Float32Array(totalVerts);

  // Copy solid geometry
  positions.set(solidGeo.positions);
  normals.set(solidGeo.normals);
  uvs.set(solidGeo.uvs);
  colors.set(solidGeo.colors);
  indices.set(solidGeo.indices);
  ao.set(solidGeo.ao);
  tileIndices.set(solidGeo.tileIndices);

  // Copy cross geometry with offset
  const vOff = solidGeo.vertCount;
  positions.set(crossGeo.positions, vOff * 3);
  normals.set(crossGeo.normals, vOff * 3);
  uvs.set(crossGeo.uvs, vOff * 2);
  colors.set(crossGeo.colors, vOff * 3);
  ao.set(crossGeo.ao, vOff);
  tileIndices.set(crossGeo.tileIndices, vOff);

  for (let i = 0; i < crossGeo.indexCount; i++) {
    indices[solidGeo.indexCount + i] = crossGeo.indices[i] + vOff;
  }

  return { positions, normals, uvs, colors, indices, ao, tileIndices };
}
```

- [ ] **Step 4: Implement greedyMesher.ts**

Reference `src_old/engine/mesher.ts` for the greedy meshing algorithm. Adapt to new structure with AO computation.

`src/world/meshing/greedyMesher.ts`:
```ts
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import type { Chunk } from '../chunk/chunk';
import { BlockType } from '../block/blockType';
import { isSolid, isTransparent, isCrossSprite } from '../block/blockRegistry';
import { BlockFace, FACE_NORMALS, FACE_LIGHT } from '../block/blockFace';

export interface RawGeometry {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  ao: Float32Array;
  tileIndices: Float32Array;
  vertCount: number;
  indexCount: number;
}

export function greedyMesh(chunk: Chunk): RawGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indexArr: number[] = [];
  const aoArr: number[] = [];
  const tileIdx: number[] = [];
  let vertCount = 0;

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (block === BlockType.AIR || isCrossSprite(block)) continue;

        for (const face of [BlockFace.TOP, BlockFace.BOTTOM, BlockFace.FRONT, BlockFace.BACK, BlockFace.LEFT, BlockFace.RIGHT]) {
          if (shouldCullFace(chunk, x, y, z, face)) continue;

          const [nx, ny, nz] = FACE_NORMALS[face];
          const light = FACE_LIGHT[face];
          const faceVerts = getFaceVertices(x, y, z, face);
          const faceAO = computeFaceAO(chunk, x, y, z, face);

          for (let v = 0; v < 4; v++) {
            positions.push(faceVerts[v * 3], faceVerts[v * 3 + 1], faceVerts[v * 3 + 2]);
            normals.push(nx, ny, nz);
            colors.push(light, light, light);
            aoArr.push(faceAO[v]);
            tileIdx.push(block * 6 + face);
          }

          uvs.push(0, 0, 1, 0, 1, 1, 0, 1);

          // Flip quad winding based on AO to fix diagonal lighting artifacts
          if (faceAO[0] + faceAO[2] > faceAO[1] + faceAO[3]) {
            indexArr.push(vertCount, vertCount + 1, vertCount + 2, vertCount, vertCount + 2, vertCount + 3);
          } else {
            indexArr.push(vertCount + 1, vertCount + 2, vertCount + 3, vertCount + 1, vertCount + 3, vertCount);
          }
          vertCount += 4;
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indexArr),
    ao: new Float32Array(aoArr),
    tileIndices: new Float32Array(tileIdx),
    vertCount,
    indexCount: indexArr.length,
  };
}

function shouldCullFace(chunk: Chunk, x: number, y: number, z: number, face: BlockFace): boolean {
  const [nx, ny, nz] = FACE_NORMALS[face];
  const adj = chunk.getBlock(x + nx, y + ny, z + nz);
  if (adj === BlockType.AIR) return false;
  const current = chunk.getBlock(x, y, z);
  if (isTransparent(current) && isTransparent(adj) && current === adj) return true;
  return isSolid(adj) && !isTransparent(adj);
}

function computeFaceAO(chunk: Chunk, x: number, y: number, z: number, face: BlockFace): [number, number, number, number] {
  // Simplified AO: check 3 neighbors per vertex corner
  const [nx, ny, nz] = FACE_NORMALS[face];
  const result: [number, number, number, number] = [1, 1, 1, 1];
  const corners = getAOCorners(face);

  for (let v = 0; v < 4; v++) {
    const [s1x, s1y, s1z] = corners[v][0];
    const [s2x, s2y, s2z] = corners[v][1];
    const side1 = isSolid(chunk.getBlock(x + nx + s1x, y + ny + s1y, z + nz + s1z)) ? 1 : 0;
    const side2 = isSolid(chunk.getBlock(x + nx + s2x, y + ny + s2y, z + nz + s2z)) ? 1 : 0;
    const corner = (side1 && side2) ? 1 : isSolid(chunk.getBlock(x + nx + s1x + s2x, y + ny + s1y + s2y, z + nz + s1z + s2z)) ? 1 : 0;
    const ao = 3 - (side1 + side2 + corner);
    result[v] = ao / 3;
  }

  return result;
}

function getAOCorners(face: BlockFace): [[[number, number, number], [number, number, number]]] & { length: 4 } {
  // Returns two neighbor offsets per vertex for AO sampling
  switch (face) {
    case BlockFace.TOP:
      return [[[-1, 0, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1]]] as never;
    case BlockFace.BOTTOM:
      return [[[-1, 0, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1]]] as never;
    case BlockFace.FRONT:
      return [[[-1, 0, 0], [0, -1, 0]], [[1, 0, 0], [0, -1, 0]], [[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]]] as never;
    case BlockFace.BACK:
      return [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 1, 0]]] as never;
    case BlockFace.LEFT:
      return [[[0, 0, -1], [0, -1, 0]], [[0, 0, 1], [0, -1, 0]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]]] as never;
    case BlockFace.RIGHT:
      return [[[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]], [[0, 0, -1], [0, 1, 0]], [[0, 0, 1], [0, 1, 0]]] as never;
  }
}

function getFaceVertices(x: number, y: number, z: number, face: BlockFace): number[] {
  switch (face) {
    case BlockFace.TOP:
      return [x, y + 1, z, x + 1, y + 1, z, x + 1, y + 1, z + 1, x, y + 1, z + 1];
    case BlockFace.BOTTOM:
      return [x, y, z + 1, x + 1, y, z + 1, x + 1, y, z, x, y, z];
    case BlockFace.FRONT:
      return [x, y, z + 1, x + 1, y, z + 1, x + 1, y + 1, z + 1, x, y + 1, z + 1];
    case BlockFace.BACK:
      return [x + 1, y, z, x, y, z, x, y + 1, z, x + 1, y + 1, z];
    case BlockFace.LEFT:
      return [x, y, z, x, y, z + 1, x, y + 1, z + 1, x, y + 1, z];
    case BlockFace.RIGHT:
      return [x + 1, y, z + 1, x + 1, y, z, x + 1, y + 1, z, x + 1, y + 1, z + 1];
  }
}
```

- [ ] **Step 5: Implement crossMesher.ts**

`src/world/meshing/crossMesher.ts`:
```ts
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import type { Chunk } from '../chunk/chunk';
import { BlockType } from '../block/blockType';
import { isCrossSprite } from '../block/blockRegistry';
import type { RawGeometry } from './greedyMesher';

export function buildCrossSprites(chunk: Chunk): RawGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indexArr: number[] = [];
  const aoArr: number[] = [];
  const tileIdx: number[] = [];
  let vertCount = 0;

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (!isCrossSprite(block)) continue;

        const cx = x + 0.5;
        const cz = z + 0.5;

        // Two diagonal quads forming an X
        for (const [dx, dz] of [[0.45, 0.45], [0.45, -0.45]]) {
          positions.push(
            cx - dx, y, cz - dz,
            cx + dx, y, cz + dz,
            cx + dx, y + 1, cz + dz,
            cx - dx, y + 1, cz - dz,
          );
          normals.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
          uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
          colors.push(0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8);
          aoArr.push(1, 1, 1, 1);
          tileIdx.push(block, block, block, block);

          indexArr.push(
            vertCount, vertCount + 1, vertCount + 2,
            vertCount, vertCount + 2, vertCount + 3,
          );
          vertCount += 4;
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indexArr),
    ao: new Float32Array(aoArr),
    tileIndices: new Float32Array(tileIdx),
    vertCount,
    indexCount: indexArr.length,
  };
}
```

- [ ] **Step 6: Run tests and verify they pass**

```bash
pnpm vitest run src/tests/world/mesher.test.ts
```

---

### Task 12: Chunk Manager & Storage

**Files:**
- Create: `src/world/chunk/chunkManager.ts`
- Create: `src/world/storage/worldStorage.ts`

- [ ] **Step 1: Implement worldStorage.ts**

`src/world/storage/worldStorage.ts`:
```ts
const DB_NAME = 'TomCraftV2';
const DB_VERSION = 1;
const CHUNK_STORE = 'chunks';
const META_STORE = 'worlds';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CHUNK_STORE)) {
        db.createObjectStore(CHUNK_STORE);
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function saveChunk(worldId: string, key: string, data: ArrayBuffer): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(CHUNK_STORE, 'readwrite');
  tx.objectStore(CHUNK_STORE).put(data, `${worldId}:${key}`);
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadChunk(worldId: string, key: string): Promise<ArrayBuffer | null> {
  const db = await openDB();
  const tx = db.transaction(CHUNK_STORE, 'readonly');
  const req = tx.objectStore(CHUNK_STORE).get(`${worldId}:${key}`);
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

export interface WorldMeta {
  name: string;
  seed: number;
  createdAt: number;
}

export async function saveWorldMeta(id: string, meta: WorldMeta): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(META_STORE, 'readwrite');
  tx.objectStore(META_STORE).put(meta, id);
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadWorldMeta(id: string): Promise<WorldMeta | null> {
  const db = await openDB();
  const tx = db.transaction(META_STORE, 'readonly');
  const req = tx.objectStore(META_STORE).get(id);
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function listWorlds(): Promise<{ id: string; meta: WorldMeta }[]> {
  const db = await openDB();
  const tx = db.transaction(META_STORE, 'readonly');
  const store = tx.objectStore(META_STORE);
  const req = store.getAllKeys();
  const reqVals = store.getAll();
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      const keys = req.result as string[];
      const vals = reqVals.result as WorldMeta[];
      resolve(keys.map((id, i) => ({ id, meta: vals[i] })));
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteWorld(id: string): Promise<void> {
  const db = await openDB();
  // Delete metadata
  const metaTx = db.transaction(META_STORE, 'readwrite');
  metaTx.objectStore(META_STORE).delete(id);
  await new Promise<void>((res, rej) => { metaTx.oncomplete = () => res(); metaTx.onerror = () => rej(metaTx.error); });
  // Delete all chunks for this world
  const chunkTx = db.transaction(CHUNK_STORE, 'readwrite');
  const store = chunkTx.objectStore(CHUNK_STORE);
  const keys = await new Promise<IDBValidKey[]>((res, rej) => {
    const r = store.getAllKeys();
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  for (const key of keys) {
    if (String(key).startsWith(`${id}:`)) store.delete(key);
  }
}
```

- [ ] **Step 2: Implement chunkManager.ts**

`src/world/chunk/chunkManager.ts`:
```ts
import { Chunk } from './chunk';
import { chunkKey } from './chunkCoord';
import type { EventBus } from '../../core/events/eventBus';

export class ChunkManager {
  private chunks = new Map<string, Chunk>();
  private loadRadius = 4;

  constructor(private events: EventBus) {}

  getChunk(cx: number, cz: number): Chunk | undefined {
    return this.chunks.get(chunkKey(cx, cz));
  }

  setChunk(cx: number, cz: number, chunk: Chunk): void {
    this.chunks.set(chunkKey(cx, cz), chunk);
    this.events.emit('ChunkLoaded', { cx, cz });
  }

  removeChunk(cx: number, cz: number): Chunk | undefined {
    const key = chunkKey(cx, cz);
    const chunk = this.chunks.get(key);
    this.chunks.delete(key);
    return chunk;
  }

  hasChunk(cx: number, cz: number): boolean {
    return this.chunks.has(chunkKey(cx, cz));
  }

  allChunks(): IterableIterator<Chunk> {
    return this.chunks.values();
  }

  get size(): number {
    return this.chunks.size;
  }

  getLoadRadius(): number {
    return this.loadRadius;
  }

  setLoadRadius(radius: number): void {
    this.loadRadius = radius;
  }

  getDirtyChunks(): Chunk[] {
    const dirty: Chunk[] = [];
    for (const chunk of this.chunks.values()) {
      if (chunk.isDirty) dirty.push(chunk);
    }
    return dirty;
  }

  spiralOrder(centerCx: number, centerCz: number): [number, number][] {
    const coords: [number, number][] = [];
    const r = this.loadRadius;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        coords.push([centerCx + dx, centerCz + dz]);
      }
    }
    coords.sort((a, b) => {
      const da = (a[0] - centerCx) ** 2 + (a[1] - centerCz) ** 2;
      const db = (b[0] - centerCx) ** 2 + (b[1] - centerCz) ** 2;
      return da - db;
    });
    return coords;
  }
}
```

---

## Chunk 3: Terrain Generation & Workers

### Task 13: Terrain Generation Pipeline

**Files:**
- Create: `src/world/generation/biome.ts`
- Create: `src/world/generation/terrainGenerator.ts`
- Create: `src/world/generation/oreGenerator.ts`
- Create: `src/world/generation/treeGenerator.ts`
- Create: `src/world/generation/caveGenerator.ts`
- Create: `src/world/generation/decorationGenerator.ts`
- Create: `src/tests/world/terrain.test.ts`

These files should be ported from `src_old/workers/chunkWorker.ts` (710 lines), split into focused modules. Each generator takes a `Chunk` and a `NoiseGenerator` and modifies the chunk's block data in place.

- [ ] **Step 1: Implement biome.ts**

Reference `src_old/workers/chunkWorker.ts` biome logic. Define biome enum, temperature/humidity thresholds, and biome selection function.

- [ ] **Step 2: Implement terrainGenerator.ts**

Main pipeline: base height → biome selection → surface blocks → water fill. Reference the surface generation in `src_old/workers/chunkWorker.ts`.

- [ ] **Step 3: Implement oreGenerator.ts**

3D noise-based ore vein placement. Reference ore section of `src_old/workers/chunkWorker.ts`.

- [ ] **Step 4: Implement caveGenerator.ts**

3D FBM worm caves + noodle caves + ravines. Reference cave section of `src_old/workers/chunkWorker.ts`.

- [ ] **Step 5: Implement treeGenerator.ts**

Oak, birch, spruce tree templates. Reference tree section of `src_old/workers/chunkWorker.ts`.

- [ ] **Step 6: Implement decorationGenerator.ts**

Tall grass, flowers, cacti. Reference decoration section of `src_old/workers/chunkWorker.ts`.

- [ ] **Step 7: Write determinism test**

`src/tests/world/terrain.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { generateTerrain } from '../../world/generation/terrainGenerator';

describe('Terrain Generation', () => {
  it('is deterministic for the same seed and coords', () => {
    const a = new Chunk(3, 7);
    const b = new Chunk(3, 7);
    generateTerrain(a, 12345);
    generateTerrain(b, 12345);
    expect(a.blocks).toEqual(b.blocks);
  });

  it('produces different terrain for different seeds', () => {
    const a = new Chunk(0, 0);
    const b = new Chunk(0, 0);
    generateTerrain(a, 111);
    generateTerrain(b, 222);
    expect(a.blocks).not.toEqual(b.blocks);
  });
});
```

- [ ] **Step 8: Run tests**

```bash
pnpm vitest run src/tests/world/terrain.test.ts
```

---

### Task 14: Chunk Worker

**Files:**
- Create: `src/world/workers/chunkWorker.ts`

- [ ] **Step 1: Implement chunk worker**

The worker receives `{ cx, cz, seed }` messages, generates terrain, meshes it, and transfers the mesh data back via `postMessage` with transferable buffers.

```ts
import { Chunk } from '../chunk/chunk';
import { generateTerrain } from '../generation/terrainGenerator';
import { buildChunkMesh } from '../meshing/meshBuilder';

self.onmessage = (e: MessageEvent<{ cx: number; cz: number; seed: number }>) => {
  const { cx, cz, seed } = e.data;
  const chunk = new Chunk(cx, cz);
  generateTerrain(chunk, seed);

  const mesh = buildChunkMesh(chunk);

  self.postMessage(
    { cx, cz, blocks: chunk.blocks.buffer, mesh },
    {
      transfer: [
        chunk.blocks.buffer,
        mesh.positions.buffer,
        mesh.normals.buffer,
        mesh.uvs.buffer,
        mesh.colors.buffer,
        mesh.indices.buffer,
        mesh.ao.buffer,
        mesh.tileIndices.buffer,
      ],
    },
  );
};
```

---

## Chunk 4: Gameplay Components & Systems

### Task 15: ECS Components

**Files:**
- Create: `src/gameplay/components/transform.ts`
- Create: `src/gameplay/components/velocity.ts`
- Create: `src/gameplay/components/collider.ts`
- Create: `src/gameplay/components/health.ts`
- Create: `src/gameplay/components/inventory.ts`
- Create: `src/gameplay/components/aiState.ts`
- Create: `src/gameplay/components/playerTag.ts`
- Create: `src/gameplay/components/mobTag.ts`
- Create: `src/gameplay/components/itemDrop.ts`

Each component file exports the component interface and a factory for its `ComponentStore`. All are pure data — no methods.

- [ ] **Step 1: Implement all component files**

Example pattern for each:
```ts
// src/gameplay/components/transform.ts
import { ComponentStore } from '../../core/ecs/component';

export interface Transform {
  x: number; y: number; z: number;
  rx: number; ry: number; rz: number;
}

export const transformStore = new ComponentStore<Transform>();
```

Repeat for: `Velocity { dx, dy, dz }`, `Collider { width, height, depth }`, `Health { current, max }`, `Inventory { slots, size }`, `AIState { state, target, timer }`, `PlayerTag {}`, `MobTag { type }`, `ItemDrop { blockType, count }`.

---

### Task 16: Physics & Collision Systems

**Files:**
- Create: `src/gameplay/systems/physicsSystem.ts`
- Create: `src/gameplay/systems/collisionSystem.ts`
- Create: `src/tests/gameplay/physics.test.ts`

- [ ] **Step 1: Write failing physics test**

Test gravity integration, velocity application.

- [ ] **Step 2: Implement physicsSystem.ts**

Apply gravity to `Velocity.dy`, integrate velocity into `Transform`.

- [ ] **Step 3: Implement collisionSystem.ts**

AABB sweep per-axis against world blocks. Reference `src_old/render/controls.ts` for collision logic.

- [ ] **Step 4: Run tests**

---

### Task 17: Input, Player Movement, Block Interaction Systems

**Files:**
- Create: `src/gameplay/systems/inputSystem.ts`
- Create: `src/gameplay/systems/playerMovement.ts`
- Create: `src/gameplay/systems/blockInteraction.ts`

- [ ] **Step 1: Implement inputSystem.ts**

Reads keyboard state and mouse events, writes to an `InputState` singleton (or component on player entity).

- [ ] **Step 2: Implement playerMovement.ts**

Converts input state → velocity. Sprint (double-tap W), crouch (shift), jump (space). Reference `src_old/render/controls.ts`.

- [ ] **Step 3: Implement blockInteraction.ts**

DDA raycast, block breaking with hardness/tool system, block placement. Reference `src_old/engine/blockInteraction.ts`.

---

### Task 18: AI, Combat, Spawn, DayNight Systems

**Files:**
- Create: `src/gameplay/systems/aiSystem.ts`
- Create: `src/gameplay/systems/combatSystem.ts`
- Create: `src/gameplay/systems/spawnSystem.ts`
- Create: `src/gameplay/systems/itemPickupSystem.ts`
- Create: `src/gameplay/systems/dayNightSystem.ts`

- [ ] **Step 1: Implement aiSystem.ts**

State machine: idle → wander → chase → attack. Reference `src_old/engine/mob.ts`.

- [ ] **Step 2: Implement combatSystem.ts**

Damage application, knockback, death → item drops.

- [ ] **Step 3: Implement spawnSystem.ts**

Mob spawning rules based on time of day, distance from player.

- [ ] **Step 4: Implement itemPickupSystem.ts**

Proximity check, transfer to inventory.

- [ ] **Step 5: Implement dayNightSystem.ts**

Advance time, emit `DayPhaseChanged` events. Reference `src_old/engine/dayNight.ts`.

---

### Task 19: Crafting System

**Files:**
- Create: `src/gameplay/crafting/recipe.ts`
- Create: `src/gameplay/crafting/recipeRegistry.ts`
- Create: `src/gameplay/crafting/craftingResolver.ts`
- Create: `src/tests/gameplay/crafting.test.ts`

- [ ] **Step 1: Write failing test**

```ts
import { describe, it, expect } from 'vitest';
import { matchRecipe } from '../../gameplay/crafting/craftingResolver';
import { BlockType } from '../../world/block/blockType';

describe('Crafting', () => {
  it('matches planks recipe from wood', () => {
    const grid = [[BlockType.WOOD_OAK, 0], [0, 0]];
    const result = matchRecipe(grid, 2);
    expect(result).not.toBeNull();
    expect(result!.result.type).toBe(BlockType.PLANKS_OAK);
  });
});
```

- [ ] **Step 2: Implement recipe types, registry, and resolver**

Port from `src_old/engine/craftingRecipes.ts`.

- [ ] **Step 3: Run tests**

---

## Chunk 5: Rendering Layer

### Task 20: Texture Atlas & Shader Material

**Files:**
- Create: `src/render/textureAtlas.ts`
- Create: `src/render/shaders/terrain.vert.glsl`
- Create: `src/render/shaders/terrain.frag.glsl`
- Create: `src/render/shaders/terrainMaterial.ts`

- [ ] **Step 1: Implement textureAtlas.ts**

Port from `src_old/render/textureAtlas.ts`. Same 512x192 atlas assembly.

- [ ] **Step 2: Write terrain vertex shader**

`src/render/shaders/terrain.vert.glsl`:
```glsl
attribute float ao;
attribute float tileIndex;

varying vec2 vUv;
varying vec3 vColor;
varying float vAo;
varying float vTileIndex;
varying float vFogDepth;

void main() {
  vUv = uv;
  vColor = color;
  vAo = ao;
  vTileIndex = tileIndex;

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
```

- [ ] **Step 3: Write terrain fragment shader with AO, smooth lighting, exponential fog**

`src/render/shaders/terrain.frag.glsl`:
```glsl
uniform sampler2D uAtlas;
uniform float uAtlasWidth;
uniform float uAtlasHeight;
uniform float uDaylight;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;

varying vec2 vUv;
varying vec3 vColor;
varying float vAo;
varying float vTileIndex;
varying float vFogDepth;

void main() {
  // Decode tile index → atlas UV
  float tilesPerRow = uAtlasWidth / 64.0;
  float tileIdx = floor(vTileIndex);
  float blockIdx = floor(tileIdx / 6.0);
  float faceIdx = tileIdx - blockIdx * 6.0;

  float cellCol = mod(blockIdx, tilesPerRow);
  float cellRow = floor(blockIdx / tilesPerRow);

  // Cube-net face mapping (4x3 per block: 64x48 px)
  float netCol = 0.0;
  float netRow = 0.0;

  if (faceIdx == 0.0) { netCol = 1.0; netRow = 0.0; }       // top
  else if (faceIdx == 1.0) { netCol = 1.0; netRow = 2.0; }   // bottom
  else if (faceIdx == 2.0) { netCol = 1.0; netRow = 1.0; }   // front
  else if (faceIdx == 3.0) { netCol = 3.0; netRow = 1.0; }   // back
  else if (faceIdx == 4.0) { netCol = 0.0; netRow = 1.0; }   // left
  else { netCol = 2.0; netRow = 1.0; }                        // right

  vec2 tileUV = fract(vUv);
  float u = (cellCol * 4.0 + netCol + tileUV.x) * 16.0 / uAtlasWidth;
  float v = (cellRow * 3.0 + netRow + tileUV.y) * 16.0 / uAtlasHeight;

  vec4 texColor = texture2D(uAtlas, vec2(u, v));
  if (texColor.a < 0.1) discard;

  // Apply face lighting
  vec3 lit = texColor.rgb * vColor;

  // Apply ambient occlusion
  float aoFactor = mix(0.4, 1.0, vAo);
  lit *= aoFactor;

  // Day/night modulation
  float brightness = mix(0.08, 1.0, uDaylight);
  lit *= brightness;

  // Exponential height fog
  float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
  vec3 finalColor = mix(lit, uFogColor, fogFactor);

  gl_FragColor = vec4(finalColor, texColor.a);
}
```

- [ ] **Step 4: Implement terrainMaterial.ts**

```ts
import * as THREE from 'three';
import vertexShader from './terrain.vert.glsl';
import fragmentShader from './terrain.frag.glsl';

export function createTerrainMaterial(atlas: THREE.Texture, atlasW: number, atlasH: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uAtlas: { value: atlas },
      uAtlasWidth: { value: atlasW },
      uAtlasHeight: { value: atlasH },
      uDaylight: { value: 1.0 },
      uFogColor: { value: new THREE.Color(0x87ceeb) },
      uFogNear: { value: 60 },
      uFogFar: { value: 130 },
    },
    vertexColors: true,
    transparent: true,
    side: THREE.FrontSide,
    depthWrite: true,
  });
}
```

---

### Task 21: Renderer, Scene Manager, Camera

**Files:**
- Create: `src/render/renderer.ts`
- Create: `src/render/sceneManager.ts`
- Create: `src/render/camera.ts`
- Create: `src/render/chunkMeshManager.ts`

- [ ] **Step 1: Implement camera.ts**

PerspectiveCamera with YXZ Euler order. Port from `src_old/render/camera.ts`.

- [ ] **Step 2: Implement sceneManager.ts**

Two scenes: world (terrain, entities) and sky (sun, moon, stars). Manages fog, ambient/directional lights.

- [ ] **Step 3: Implement chunkMeshManager.ts**

Subscribes to `ChunkMeshed` events. Creates/updates/disposes BufferGeometry. Manages geometry recycling pool.

- [ ] **Step 4: Implement renderer.ts**

WebGLRenderer setup, shadow maps, render loop (renders sky scene first, then world scene). Frustum culling.

---

### Task 22: Sky Rendering

**Files:**
- Create: `src/render/sky/skyColors.ts`
- Create: `src/render/sky/skyRenderer.ts`

- [ ] **Step 1: Implement skyColors.ts**

Time-based color interpolation for sky gradient, fog color. Reference `src_old/render/renderer.ts` sky logic.

- [ ] **Step 2: Implement skyRenderer.ts**

Sun mesh with glow halo, moon, 1800 stars on Fibonacci sphere, noise-based scrolling clouds. Reference `src_old/render/renderer.ts`.

---

### Task 23: Effects

**Files:**
- Create: `src/render/effects/particles.ts`
- Create: `src/render/effects/blockHighlight.ts`

- [ ] **Step 1: Implement blockHighlight.ts**

Wireframe cube + crack overlay. Reference `src_old/render/renderer.ts` highlight logic.

- [ ] **Step 2: Implement particles.ts**

GPU point sprite particle system. Block break particles, footstep dust. Uses a single Points object with shader-driven animation.

---

### Task 24: Render Systems (ECS ↔ Three.js bridge)

**Files:**
- Create: `src/render/systems/renderSystem.ts`
- Create: `src/render/systems/mobRenderSystem.ts`

- [ ] **Step 1: Implement renderSystem.ts**

Reads Transform components, updates Three.js Object3D positions. Syncs camera to player entity.

- [ ] **Step 2: Implement mobRenderSystem.ts**

Creates InstancedMesh per mob type. Updates instance matrices from Transform components. Walk animation via leg rotation.

---

## Chunk 6: UI, Audio, Game Bootstrap

### Task 25: Audio System

**Files:**
- Create: `src/audio/audioManager.ts`
- Create: `src/audio/soundBank.ts`
- Create: `src/audio/soundPlayer.ts`

- [ ] **Step 1: Implement audioManager.ts**

AudioContext lifecycle (lazy init on first interaction). Port from `src_old/audio/soundEngine.ts`.

- [ ] **Step 2: Implement soundBank.ts**

Sound buffer registry with lazy loading and LRU eviction.

- [ ] **Step 3: Implement soundPlayer.ts**

Play sound by name, positional audio (distance-based volume), ambient loops.

---

### Task 26: UI Layer

**Files:**
- Create: `src/ui/menu.ts`
- Create: `src/ui/hud.ts`
- Create: `src/ui/hotbar.ts`
- Create: `src/ui/inventoryUI.ts`
- Create: `src/ui/craftingTableUI.ts`
- Create: `src/ui/pauseMenu.ts`

- [ ] **Step 1: Implement menu.ts**

State machine: main → create → select → loading → playing → paused. World list from IndexedDB. Port from `src_old/ui/menu.ts`.

- [ ] **Step 2: Implement hud.ts**

Position display, FPS counter, health hearts, chunk count. Reads ECS state.

- [ ] **Step 3: Implement hotbar.ts**

9 slots, scroll wheel selection, tooltips. Port from `src_old/ui/hotbar.ts`.

- [ ] **Step 4: Implement inventoryUI.ts**

27-slot grid + 2x2 crafting. Drag-and-drop. Port from `src_old/ui/inventory.ts` (split — this file handles only the UI, crafting logic is in `gameplay/crafting/`).

- [ ] **Step 5: Implement craftingTableUI.ts**

3x3 grid. Port from `src_old/ui/craftingTable.ts`.

- [ ] **Step 6: Implement pauseMenu.ts**

Resume, settings, return to menu.

---

### Task 27: Game Class & Main Entry

**Files:**
- Create: `src/game.ts`
- Modify: `src/main.ts`
- Modify: `index.html`

- [ ] **Step 1: Implement game.ts**

```ts
// Bootstraps ECS world, registers all systems, owns the game loop.
// Uses factory functions to register render systems without importing Three.js.
// Fixed timestep with interpolation.
```

Key responsibilities:
- Create EcsWorld
- Register all component stores
- Register systems in correct order (see spec Section 2)
- Fixed timestep loop with accumulator
- State management (menu / loading / playing / paused)

- [ ] **Step 2: Update main.ts**

DOM setup, create Game instance, wire menu callbacks. Pointer lock management. Canvas resize handling.

- [ ] **Step 3: Update index.html**

Keep existing CSS/HTML structure but ensure it works with new module entry point.

- [ ] **Step 4: Verify the game boots and renders terrain**

```bash
pnpm dev
```

Open browser, create a world, verify:
- Terrain generates and renders
- Player can move with WASD
- Blocks can be broken/placed
- Day/night cycle works
- Mobs spawn and have AI

---

## Chunk 7: Polish & Quality Gates

### Task 28: Post-Processing Effects

**Files:**
- Modify: `src/render/renderer.ts`

- [ ] **Step 1: Add toggleable vignette**

Fullscreen quad with radial gradient darkening at edges.

- [ ] **Step 2: Add color grading**

Time-based color shift: warm at sunset, cool at night. Applied as a final pass.

---

### Task 29: Water Shader

**Files:**
- Modify: `src/render/shaders/terrain.frag.glsl`

- [ ] **Step 1: Add water detection in fragment shader**

Check if tileIndex corresponds to water block.

- [ ] **Step 2: Add animated UV scrolling**

Time-based UV offset for flow illusion.

- [ ] **Step 3: Add depth-based opacity**

Water gets more opaque the deeper you look.

- [ ] **Step 4: Add surface wobble**

Slight vertex displacement in vertex shader for water surface blocks.

---

### Task 30: Final Quality Gates

- [ ] **Step 1: Run full ESLint pass and fix all errors**

```bash
pnpm eslint src/ --fix
```

- [ ] **Step 2: Run full type check**

```bash
pnpm tsc --noEmit
```

- [ ] **Step 3: Run all tests with coverage**

```bash
pnpm vitest run --coverage
```

- [ ] **Step 4: Verify no file exceeds 200 lines**

```bash
find src -name '*.ts' | xargs wc -l | sort -rn | head -20
```

- [ ] **Step 5: Build production bundle**

```bash
pnpm build
```

- [ ] **Step 6: Remove src_old/ after verifying everything works**

```bash
rm -rf src_old
```

---

## Task Dependency Graph

```
Task 1 (Setup) → Task 2-8 (Core) → Task 9-12 (World) → Task 13-14 (Generation/Workers)
                                                                ↓
Task 15 (Components) → Task 16-19 (Gameplay Systems) → Task 20-24 (Rendering)
                                                                ↓
                                                    Task 25-26 (Audio/UI)
                                                                ↓
                                                    Task 27 (Game Bootstrap)
                                                                ↓
                                                    Task 28-30 (Polish)
```

Core → World → Gameplay → Render → UI/Audio → Bootstrap → Polish
