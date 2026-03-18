# Phase 1: Technical Quality & Refactoring — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Assainir la codebase pour faciliter les phases suivantes — tests, refactoring des gros fichiers, centralisation des constantes, block update scheduler, et versioning des saves.

**Architecture:** TDD-first. Chaque refactoring commence par des tests qui capturent le comportement existant, puis split/move le code sans changer la logique. Le BlockUpdateScheduler est une nouvelle abstraction (priority queue) qui s'intègre dans le système d'événements existant.

**Tech Stack:** TypeScript 5.6, Vitest 2.0, jsdom environment (for THREE.js compat)

**Spec:** `docs/superpowers/specs/2026-03-17-grand-improvement-plan-design.md` (Phase 1)

---

## Chunk 1: Test Infrastructure & Core Tests

### Task 1: Combat system tests

**Files:**

- Create: `src/tests/gameplay/combat.test.ts`
- Reference: `src/gameplay/systems/combatSystem.ts`

- [ ] **Step 1: Write combat system tests**

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { healths } from '../../gameplay/components/health';
import { mobTags } from '../../gameplay/components/mobTag';
import { playerTags } from '../../gameplay/components/playerTag';
import { colliders } from '../../gameplay/components/collider';
import { createCombatSystem } from '../../gameplay/systems/combatSystem';
import { EcsWorld } from '../../core/ecs/world';
import { EventBus } from '../../core/events/eventBus';

describe('CombatSystem', () => {
  let world: EcsWorld;
  let bus: EventBus;
  let system: ReturnType<typeof createCombatSystem>;

  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    healths.clear();
    mobTags.clear();
    playerTags.clear();
    colliders.clear();
    world = new EcsWorld();
    bus = new EventBus();
    system = createCombatSystem(world, bus);
  });

  it('does not crash with no entities', () => {
    expect(() => system.update(1 / 60)).not.toThrow();
  });

  it('does not damage mob outside attack range', () => {
    const player = world.spawn();
    transforms.set(player, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(player, { creative: false });

    const mob = world.spawn();
    transforms.set(mob, { x: 100, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    healths.set(mob, { current: 20, max: 20 });
    mobTags.set(mob, {
      mobType: 'zombie',
      attackCooldown: 0,
      detectionRange: 16,
      attackDamage: 3,
      moveSpeed: 3,
      personality: 'aggressive',
      retaliating: false,
      isFlying: false,
      variant: 0,
      hunger: 0,
      fatigue: 0,
      homeX: 0,
      homeZ: 0,
      territoryRadius: 0,
      packId: 0,
    });

    system.update(1 / 60);

    const hp = healths.get(mob);
    expect(hp?.current).toBe(20);
  });
});
```

- [ ] **Step 2: Run test to verify it passes**

Run: `npx vitest run src/tests/gameplay/combat.test.ts`
Expected: PASS (these are non-destructive smoke tests)

- [ ] **Step 3: Commit**

```bash
git add src/tests/gameplay/combat.test.ts
git commit -m "test: add combat system smoke tests"
```

---

### Task 2: Hunger system tests

**Files:**

- Create: `src/tests/gameplay/hunger.test.ts`
- Reference: `src/gameplay/systems/hungerSystem.ts`

- [ ] **Step 1: Write hunger system tests**

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { createEntityManager } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { hungers } from '../../gameplay/components/hunger';
import { healths } from '../../gameplay/components/health';
import { createHungerSystem } from '../../gameplay/systems/hungerSystem';

describe('HungerSystem', () => {
  const system = createHungerSystem();

  beforeEach(() => {
    transforms.clear();
    playerTags.clear();
    hungers.clear();
    healths.clear();
  });

  it('does not crash with no entities', () => {
    expect(() => system.update(1 / 60)).not.toThrow();
  });

  it('skips creative mode players', () => {
    const em = createEntityManager();
    const e = em.create();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(e, { creative: true });
    hungers.set(e, { food: 20, saturation: 5, exhaustion: 0 });
    healths.set(e, { current: 20, max: 20, iframes: 0 });

    system.update(1 / 60);

    const h = hungers.get(e);
    expect(h?.food).toBe(20);
    expect(h?.exhaustion).toBe(0);
  });
});
```

- [ ] **Step 2: Run test**

Run: `npx vitest run src/tests/gameplay/hunger.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/tests/gameplay/hunger.test.ts
git commit -m "test: add hunger system tests"
```

---

### Task 3: Fluid simulation tests

**Files:**

- Create: `src/tests/world/fluid.test.ts`
- Reference: `src/world/fluid/fluidSimulation.ts`, `src/world/fluid/fluidUtils.ts`

- [ ] **Step 1: Write fluid simulation tests**

Test that `onBlockChangedForFluids` triggers fluid spread, that `setFluidLevel` and `getFluidLevel` round-trip correctly, and that fluid doesn't spread into solid blocks.

Read `src/world/fluid/fluidUtils.ts` and `src/world/fluid/fluidSimulation.ts` to understand the exact API, then write tests that:

1. Create a ChunkManager with a single chunk
2. Place water at a position, verify fluid level is set
3. Verify fluid does not overwrite solid blocks
4. Verify `FLUID_LEVEL_MAX` constant is used correctly

- [ ] **Step 2: Run test**

Run: `npx vitest run src/tests/world/fluid.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/tests/world/fluid.test.ts
git commit -m "test: add fluid simulation tests"
```

---

### Task 4: AI state machine tests

**Files:**

- Create: `src/tests/gameplay/aiState.test.ts`
- Reference: `src/gameplay/systems/aiSystem.ts`, `src/gameplay/components/aiState.ts`

- [ ] **Step 1: Write AI state dispatch tests**

Read `src/gameplay/systems/aiSystem.ts` and `src/gameplay/components/aiState.ts` to understand the state machine interface. Write tests that:

1. Create a mob entity with an initial AI state
2. Verify the AI system dispatches to the correct behavior function
3. Verify state transitions (e.g., idle → wander after timer expires)
4. Verify mobs without aiState component are skipped

- [ ] **Step 2: Run test**

Run: `npx vitest run src/tests/gameplay/aiState.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/tests/gameplay/aiState.test.ts
git commit -m "test: add AI state machine tests"
```

---

### Task 5: Block interaction helpers tests

**Files:**

- Create: `src/tests/gameplay/blockInteraction.test.ts`
- Reference: `src/gameplay/systems/blockInteractionHelpers.ts`

- [ ] **Step 1: Write block interaction helper tests**

```typescript
import { describe, it, expect } from 'vitest';
import {
  blockHardness,
  isPlaceableBlock,
  miningSpeedFor,
} from '../../gameplay/systems/blockInteractionHelpers';
import { BlockType } from '../../world/block/blockType';

describe('blockInteractionHelpers', () => {
  describe('blockHardness', () => {
    it('returns -1 for bedrock (unbreakable)', () => {
      expect(blockHardness(BlockType.BEDROCK)).toBe(-1);
    });

    it('returns 0 for instant-break blocks', () => {
      expect(blockHardness(BlockType.TALL_GRASS)).toBe(0);
    });

    it('returns positive value for normal blocks', () => {
      expect(blockHardness(BlockType.STONE)).toBeGreaterThan(0);
    });
  });

  describe('isPlaceableBlock', () => {
    it('returns false for AIR', () => {
      expect(isPlaceableBlock(BlockType.AIR)).toBe(false);
    });

    it('returns true for DIRT', () => {
      expect(isPlaceableBlock(BlockType.DIRT)).toBe(true);
    });

    it('returns false for tool items', () => {
      expect(isPlaceableBlock(BlockType.WOODEN_PICKAXE)).toBe(false);
    });
  });
});
```

- [ ] **Step 2: Run test**

Run: `npx vitest run src/tests/gameplay/blockInteraction.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/tests/gameplay/blockInteraction.test.ts
git commit -m "test: add block interaction helper tests"
```

---

### Task 6: Terrain generation determinism & biome tests

**Files:**

- Create: `src/tests/world/biome.test.ts`
- Reference: `src/world/generation/biome.ts`, `src/world/generation/terrainGenerator.ts`

- [ ] **Step 1: Write biome and terrain tests**

Read `src/world/generation/biome.ts` to understand the biome interface. The actual exports are `classifyBiome(temp, humid)`, `sampleBiome(...)`, and `getBiomeSettings(biome)`. Write tests that:

1. Verify `classifyBiome(temp, humid)` returns consistent results for same inputs
2. Verify different temperature/humidity values produce different biomes
3. Verify `getBiomeSettings(biome)` returns valid surface block types
4. Verify surface block selection matches biome (desert → sand, snow → snow_block, etc.)

- [ ] **Step 2: Run test**

Run: `npx vitest run src/tests/world/biome.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/tests/world/biome.test.ts
git commit -m "test: add biome generation tests"
```

---

### Task 7: Cave & ore generation tests

**Files:**

- Create: `src/tests/world/caves.test.ts`
- Reference: `src/world/generation/caveGenerator.ts`, `src/world/generation/oreGenerator.ts`

- [ ] **Step 1: Write cave and ore tests**

Read `src/world/generation/caveGenerator.ts` and `src/world/generation/oreGenerator.ts`. Write tests that:

1. Verify cave generator produces air blocks within expected depth range
2. Verify determinism (same seed → same caves)
3. Verify ore generator places ores at correct depth ranges (diamond only below y=16, etc.)
4. Verify ore veins don't extend beyond chunk boundaries

- [ ] **Step 2: Run test**

Run: `npx vitest run src/tests/world/caves.test.ts`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/tests/world/caves.test.ts
git commit -m "test: add cave and ore generation tests"
```

---

### Task 8: Run full test suite & verify coverage

- [ ] **Step 1: Run all tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 2: Check coverage**

Run: `npx vitest run --coverage`
Look at the coverage report. We should be around 15-20% at this point. Note which areas still need coverage.

- [ ] **Step 3: Commit any fixes needed**

---

## Chunk 2: Large File Refactoring

### Task 9: Split aiBehaviors.ts — Extract utilities

**Files:**

- Create: `src/gameplay/systems/behaviors/aiUtils.ts`
- Modify: `src/gameplay/systems/aiBehaviors.ts`

- [ ] **Step 1: Read the full aiBehaviors.ts**

Read `src/gameplay/systems/aiBehaviors.ts` to identify exact function boundaries and dependencies.

- [ ] **Step 2: Create aiUtils.ts with shared utilities**

Extract these functions (lines ~33-68 from aiBehaviors.ts):

- `hDist(a, b)` — horizontal distance
- `enterIdle(ai, duration?)` — reset to idle state
- `getBlock(x, y, z)` — world block lookup via chunk manager (currently private — add `export`)
- `hasCliffAhead(x, y, z, angle)` — cliff detection (currently private — add `export`)
- `hasBlockAhead(x, y, z, angle, height)` — obstacle detection (currently private — add `export`)
- `setAiChunkManager(cm)` — chunk manager setter

Note: `getBlock`, `hasCliffAhead`, `hasBlockAhead` are currently non-exported private functions. They must be exported from the new `aiUtils.ts` module. Re-export from `aiBehaviors.ts` for backward compatibility with any internal callers.

- [ ] **Step 3: Update aiBehaviors.ts imports**

Replace the extracted function bodies with imports from `./behaviors/aiUtils`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run`
Expected: All tests PASS (no behavior change)

- [ ] **Step 5: Commit**

```bash
git add src/gameplay/systems/behaviors/aiUtils.ts src/gameplay/systems/aiBehaviors.ts
git commit -m "refactor: extract AI utility functions to behaviors/aiUtils"
```

---

### Task 10: Split aiBehaviors.ts — Extract pathfinding

**Files:**

- Create: `src/gameplay/systems/behaviors/aiPathfinding.ts`
- Modify: `src/gameplay/systems/aiBehaviors.ts`

- [ ] **Step 1: Create aiPathfinding.ts**

Extract `findSafeAngle` and its side memory state (lines ~71-110).

- [ ] **Step 2: Update aiBehaviors.ts imports**

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/gameplay/systems/behaviors/aiPathfinding.ts src/gameplay/systems/aiBehaviors.ts
git commit -m "refactor: extract AI pathfinding to behaviors/aiPathfinding"
```

---

### Task 11: Split aiBehaviors.ts — Extract combat behaviors

**Files:**

- Create: `src/gameplay/systems/behaviors/aiCombat.ts`
- Modify: `src/gameplay/systems/aiBehaviors.ts`

- [ ] **Step 1: Create aiCombat.ts**

Extract: `doChase`, `doAttack`, `doFlee`, `doDefend`, `alertPack`

- [ ] **Step 2: Update imports in aiBehaviors.ts**

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/gameplay/systems/behaviors/aiCombat.ts src/gameplay/systems/aiBehaviors.ts
git commit -m "refactor: extract AI combat behaviors"
```

---

### Task 12: Split aiBehaviors.ts — Extract ecosystem behaviors

**Files:**

- Create: `src/gameplay/systems/behaviors/aiEcosystem.ts`
- Modify: `src/gameplay/systems/aiBehaviors.ts`

- [ ] **Step 1: Create aiEcosystem.ts**

Extract: `doHunt` (with all hunt style variants), `doEat`, `doSleep`, `doSymbiosis`

- [ ] **Step 2: Update imports**

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/gameplay/systems/behaviors/aiEcosystem.ts src/gameplay/systems/aiBehaviors.ts
git commit -m "refactor: extract AI ecosystem behaviors"
```

---

### Task 13: Split aiBehaviors.ts — Extract social behaviors

**Files:**

- Create: `src/gameplay/systems/behaviors/aiSocial.ts`
- Modify: `src/gameplay/systems/aiBehaviors.ts`

- [ ] **Step 1: Create aiSocial.ts**

Extract: `doSocialize`, `doReturnHome`, `doGuardTerritory`, `doPerch`, `doCurious`

- [ ] **Step 2: Update imports**

After this step, `aiBehaviors.ts` should contain only: `doIdle`, `doWander` (basic movement), `doHop`, `doTeleport` (mob-specific movement — slime/enderman), and re-exports of all extracted behavior functions. It should be well under 200 lines.

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 4: Verify line count**

Run: `wc -l src/gameplay/systems/aiBehaviors.ts`
Expected: Under 200 lines

- [ ] **Step 5: Commit**

```bash
git add src/gameplay/systems/behaviors/aiSocial.ts src/gameplay/systems/aiBehaviors.ts
git commit -m "refactor: extract AI social behaviors — aiBehaviors.ts now under 200 lines"
```

---

### Task 14: Split passiveMeshes.ts — Extract by mob family

**Files:**

- Create: `src/render/systems/mobMeshBuilders/quadrupedMeshes.ts` (cow, pig, sheep)
- Create: `src/render/systems/mobMeshBuilders/smallMobMeshes.ts` (chicken, rabbit, frog)
- Create: `src/render/systems/mobMeshBuilders/aquaticMeshes.ts` (fish, turtle)
- Create: `src/render/systems/mobMeshBuilders/miscPassiveMeshes.ts` (bat, bird, mushroom, etc.)
- Modify: `src/render/systems/mobMeshBuilders/passiveMeshes.ts` → becomes re-export barrel

- [ ] **Step 1: Read passiveMeshes.ts fully**

Identify exact function boundaries and shared helpers.

- [ ] **Step 2: Create quadrupedMeshes.ts**

Extract `buildCow`, `buildPig`, `buildSheep` and their shared body-building patterns. Import `darken`, `mat`, `geo`, `fin`, `addEyes`, `legs` from `./shared`.

- [ ] **Step 3: Create smallMobMeshes.ts**

Extract `buildChicken`, `buildRabbit`, `buildFrog`.

- [ ] **Step 4: Create aquaticMeshes.ts**

Extract `buildFish`, `buildTurtle`.

- [ ] **Step 5: Create miscPassiveMeshes.ts**

Extract `buildBat`, `buildBird`, `buildMushroom` and any remaining builders.

- [ ] **Step 6: Convert passiveMeshes.ts to barrel**

Replace function bodies with re-exports:

```typescript
export { buildCow, buildPig, buildSheep } from './quadrupedMeshes';
export { buildChicken, buildRabbit, buildFrog } from './smallMobMeshes';
export { buildFish, buildTurtle } from './aquaticMeshes';
export { buildBat, buildBird, buildMushroom } from './miscPassiveMeshes';
```

- [ ] **Step 7: Run lint and build**

Run: `npx eslint src/render/systems/mobMeshBuilders/ && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 8: Commit**

```bash
git add src/render/systems/mobMeshBuilders/
git commit -m "refactor: split passiveMeshes.ts into mob family modules"
```

---

### Task 15: Split accessoryBuilder.ts

**Files:**

- Create: `src/render/systems/hatBuilder.ts`
- Create: `src/render/systems/heldItemBuilder.ts`
- Create: `src/render/systems/accessoryPools.ts`
- Modify: `src/render/systems/accessoryBuilder.ts` → becomes re-export barrel

- [ ] **Step 1: Read accessoryBuilder.ts fully**

Identify the hat switch statement boundaries, held item switch, and probability pools.

- [ ] **Step 2: Create hatBuilder.ts**

Extract `buildHat(hatType)` with the entire 50+ case switch statement. This file will be ~450 lines — that's OK, it's all declarative geometry data.

- [ ] **Step 3: Create heldItemBuilder.ts**

Extract `buildHeldItem(itemType)` with ~15 cases. Should be ~110 lines.

- [ ] **Step 4: Create accessoryPools.ts**

Extract `SPECIES_HAT_POOLS`, `PERSONALITY_HAT_POOLS`, `SPECIES_ITEM_POOLS`, `rollAccessories()`. Should be ~90 lines.

- [ ] **Step 5: Convert accessoryBuilder.ts to barrel**

```typescript
export { buildHat } from './hatBuilder';
export { buildHeldItem } from './heldItemBuilder';
export { rollAccessories } from './accessoryPools';
```

- [ ] **Step 6: Run lint and build**

Run: `npx eslint src/render/systems/ && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 7: Commit**

```bash
git add src/render/systems/hatBuilder.ts src/render/systems/heldItemBuilder.ts src/render/systems/accessoryPools.ts src/render/systems/accessoryBuilder.ts
git commit -m "refactor: split accessoryBuilder.ts into hat, held-item, and pools modules"
```

---

### Task 16: Finalize blockInteraction split

**Files:**

- Modify: `src/gameplay/systems/blockInteraction.ts`
- Modify: `src/gameplay/systems/blockInteractionHandlers.ts`
- Modify: `src/gameplay/systems/blockInteractionHelpers.ts`

- [ ] **Step 1: Review current state of the split**

Read all three files. The split is already in progress (per git status). Identify any remaining functions in `blockInteraction.ts` that should be in handlers or helpers.

- [ ] **Step 2: Move remaining handler logic**

If `handleInteract()` in `blockInteraction.ts` still contains inline handler cases, extract them to `blockInteractionHandlers.ts`.

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 4: Run lint and build**

Run: `npx eslint src/gameplay/systems/blockInteraction*.ts && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add src/gameplay/systems/blockInteraction.ts src/gameplay/systems/blockInteractionHandlers.ts src/gameplay/systems/blockInteractionHelpers.ts
git commit -m "refactor: finalize blockInteraction split into handlers and helpers"
```

---

## Chunk 3: Constants, Block Update Scheduler & Save Versioning

### Task 17: Centralize gameplay constants

**Files:**

- Create: `src/gameplay/data/gameplayConstants.ts`
- Modify: `src/gameplay/systems/combatSystem.ts`
- Modify: `src/gameplay/systems/hungerSystem.ts`
- Modify: `src/gameplay/systems/spawnSystem.ts`
- Modify: `src/gameplay/systems/spawnerSystem.ts`
- Modify: `src/gameplay/systems/cropSystem.ts`
- Modify: `src/gameplay/systems/itemPickupSystem.ts`
- Modify: `src/gameplay/systems/aiBehaviors.ts` (or `behaviors/aiUtils.ts`)

- [ ] **Step 1: Create gameplayConstants.ts**

```typescript
// Combat
export const ATTACK_RANGE = 3.0;
export const KNOCKBACK_STRENGTH = 6.0;
export const PLAYER_ATTACK_DAMAGE = 1;
export const PLAYER_ATTACK_COOLDOWN = 0.4;

// Hunger & exhaustion
export const EXHAUSTION_SPRINT = 0.1;
export const EXHAUSTION_JUMP = 0.05;
export const EXHAUSTION_MINE = 0.005;
export const EXHAUSTION_THRESHOLD = 4;
export const REGEN_FOOD_MIN = 18;
export const REGEN_INTERVAL = 80;

// Spawning
export const MIN_SPAWN_DIST = 16;
export const MAX_SPAWN_DIST = 48;
export const SPAWNER_RANGE = 16;

// AI
export const PACK_ALERT_RANGE = 16;
export const AI_SLEEP_DISTANCE = 48;

// Farming
export const CROP_GROWTH_CHANCE = 0.05;

// Items
export const ITEM_PICKUP_DELAY = 0.5;
export const ITEM_PICKUP_DIST = 0.8;
```

- [ ] **Step 2: Update combatSystem.ts**

Replace local constants `ATTACK_RANGE`, `KNOCKBACK_STRENGTH`, `PLAYER_ATTACK_DAMAGE`, `PLAYER_ATTACK_COOLDOWN` with imports from `../data/gameplayConstants`.

- [ ] **Step 3: Update hungerSystem.ts**

Replace local constants with imports.

- [ ] **Step 4: Update spawnSystem.ts, spawnerSystem.ts, cropSystem.ts, itemPickupSystem.ts**

Replace magic numbers with imports. Read each file first to identify exact constants.

- [ ] **Step 5: Update aiBehaviors (or behaviors/aiUtils.ts)**

Replace `PACK_ALERT_RANGE` with import.

- [ ] **Step 6: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 7: Run lint and build**

Run: `npx eslint src/gameplay/ && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 8: Commit**

```bash
git add src/gameplay/data/gameplayConstants.ts src/gameplay/systems/combatSystem.ts src/gameplay/systems/hungerSystem.ts src/gameplay/systems/spawnSystem.ts src/gameplay/systems/spawnerSystem.ts src/gameplay/systems/cropSystem.ts src/gameplay/systems/itemPickupSystem.ts
git commit -m "refactor: centralize gameplay constants into gameplayConstants.ts"
```

---

### Task 18: Block Update Scheduler — Tests

**Files:**

- Create: `src/tests/world/blockUpdateScheduler.test.ts`
- Create: `src/world/blockUpdateScheduler.ts` (stub)

- [ ] **Step 1: Write failing tests**

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';

describe('BlockUpdateScheduler', () => {
  let scheduler: BlockUpdateScheduler;

  beforeEach(() => {
    scheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 512 });
  });

  it('schedules an update and processes it on flush', () => {
    const processed: Array<{ x: number; y: number; z: number }> = [];
    scheduler.schedule(10, 20, 30, 0);
    scheduler.flush((x, y, z) => {
      processed.push({ x, y, z });
    });
    expect(processed).toEqual([{ x: 10, y: 20, z: 30 }]);
  });

  it('processes higher priority updates first', () => {
    const order: number[] = [];
    scheduler.schedule(0, 0, 0, 10); // low priority (higher number = lower priority)
    scheduler.schedule(1, 1, 1, 1); // high priority
    scheduler.flush((x) => {
      order.push(x);
    });
    expect(order).toEqual([1, 0]);
  });

  it('respects maxUpdatesPerTick budget', () => {
    const smallScheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 2 });
    smallScheduler.schedule(0, 0, 0, 0);
    smallScheduler.schedule(1, 1, 1, 0);
    smallScheduler.schedule(2, 2, 2, 0);

    const processed: number[] = [];
    smallScheduler.flush((x) => {
      processed.push(x);
    });
    expect(processed).toHaveLength(2);

    // Remaining update processed on next flush
    const remaining: number[] = [];
    smallScheduler.flush((x) => {
      remaining.push(x);
    });
    expect(remaining).toHaveLength(1);
  });

  it('deduplicates same-position updates', () => {
    scheduler.schedule(5, 5, 5, 0);
    scheduler.schedule(5, 5, 5, 0);

    const processed: number[] = [];
    scheduler.flush(() => {
      processed.push(1);
    });
    expect(processed).toHaveLength(1);
  });

  it('handles delayed updates', () => {
    scheduler.scheduleDelayed(0, 0, 0, 0, 3); // delay 3 ticks

    const tick1: number[] = [];
    scheduler.flush(() => {
      tick1.push(1);
    });
    expect(tick1).toHaveLength(0);

    scheduler.flush(() => {}); // tick 2
    scheduler.flush(() => {}); // tick 3

    const tick4: number[] = [];
    scheduler.flush(() => {
      tick4.push(1);
    });
    expect(tick4).toHaveLength(1);
  });

  it('clamps y to valid range', () => {
    scheduler.schedule(0, -1, 0, 0); // below world
    scheduler.schedule(0, 64, 0, 0); // above world (CHUNK_HEIGHT = 64)

    const processed: number[] = [];
    scheduler.flush(() => {
      processed.push(1);
    });
    expect(processed).toHaveLength(0);
  });

  it('handles blocks at chunk boundaries correctly', () => {
    // Block at x=15 (CHUNK_WIDTH-1) is at a chunk boundary
    // The scheduler should pass exact world coordinates to the handler
    const coords: Array<{ x: number; y: number; z: number }> = [];
    scheduler.schedule(15, 10, 15, 0); // chunk boundary position
    scheduler.schedule(16, 10, 0, 0); // next chunk
    scheduler.flush((x, y, z) => {
      coords.push({ x, y, z });
    });
    expect(coords).toHaveLength(2);
    expect(coords[0]).toEqual({ x: 15, y: 10, z: 15 });
    expect(coords[1]).toEqual({ x: 16, y: 10, z: 0 });
  });
});
```

- [ ] **Step 2: Run tests — verify they fail**

Run: `npx vitest run src/tests/world/blockUpdateScheduler.test.ts`
Expected: FAIL — `BlockUpdateScheduler` not found

- [ ] **Step 3: Commit failing tests**

```bash
git add src/tests/world/blockUpdateScheduler.test.ts
git commit -m "test: add BlockUpdateScheduler tests (red)"
```

---

### Task 19: Block Update Scheduler — Implementation

**Files:**

- Create: `src/world/blockUpdateScheduler.ts`

- [ ] **Step 1: Implement BlockUpdateScheduler**

```typescript
import { CHUNK_HEIGHT } from '../core/utils/constants';

interface ScheduledUpdate {
  x: number;
  y: number;
  z: number;
  priority: number;
  delay: number;
}

interface SchedulerOptions {
  maxUpdatesPerTick: number;
}

export class BlockUpdateScheduler {
  private queue: ScheduledUpdate[] = [];
  private seen = new Set<string>();
  private maxPerTick: number;

  constructor(options: SchedulerOptions) {
    this.maxPerTick = options.maxUpdatesPerTick;
  }

  private key(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  schedule(x: number, y: number, z: number, priority: number): void {
    if (y < 0 || y >= CHUNK_HEIGHT) return;
    const k = this.key(x, y, z);
    if (this.seen.has(k)) return;
    this.seen.add(k);
    this.queue.push({ x, y, z, priority, delay: 0 });
  }

  scheduleDelayed(x: number, y: number, z: number, priority: number, delay: number): void {
    if (y < 0 || y >= CHUNK_HEIGHT) return;
    const k = this.key(x, y, z);
    if (this.seen.has(k)) return;
    this.seen.add(k);
    this.queue.push({ x, y, z, priority, delay });
  }

  flush(handler: (x: number, y: number, z: number) => void): void {
    // Decrement delays
    for (const update of this.queue) {
      if (update.delay > 0) update.delay--;
    }

    // Separate ready vs delayed
    const ready: ScheduledUpdate[] = [];
    const delayed: ScheduledUpdate[] = [];
    for (const update of this.queue) {
      if (update.delay <= 0) ready.push(update);
      else delayed.push(update);
    }

    // Sort ready by priority (lower number = higher priority)
    ready.sort((a, b) => a.priority - b.priority);

    // Process up to budget
    const toProcess = ready.slice(0, this.maxPerTick);
    const overflow = ready.slice(this.maxPerTick);

    for (const update of toProcess) {
      handler(update.x, update.y, update.z);
    }

    // Keep unprocessed and delayed for next flush
    this.queue = [...overflow, ...delayed];
    this.seen.clear();
    for (const update of this.queue) {
      this.seen.add(this.key(update.x, update.y, update.z));
    }
  }
}
```

- [ ] **Step 2: Run tests — verify they pass**

Run: `npx vitest run src/tests/world/blockUpdateScheduler.test.ts`
Expected: All PASS

- [ ] **Step 3: Commit**

```bash
git add src/world/blockUpdateScheduler.ts
git commit -m "feat: implement BlockUpdateScheduler with priority queue and tick budgeting"
```

---

### Task 20: Integrate BlockUpdateScheduler into blockEvents

**Files:**

- Modify: `src/world/blockEvents.ts`
- Modify: `src/gameplay/registerSystems.ts` (if scheduler needs to be created at init)

- [ ] **Step 1: Read registerSystems.ts**

Understand how systems are initialized and where the scheduler should be created.

- [ ] **Step 2: Create scheduler instance in game init**

The scheduler should be created once and passed to systems that need it. Read `src/game.ts` to find where `registerBlockEvents` is called, and pass the scheduler there.

- [ ] **Step 3: Update blockEvents.ts to use scheduler**

Replace direct calls to `remeshWithNeighbors`, `applyGravityBlocks`, and `onBlockChangedForFluids` with `scheduler.schedule()` calls. The `flush()` call happens once per tick in the game loop.

Important: Keep the existing direct behavior as the default — the scheduler delegates to the same handler functions. This is an incremental change, not a rewrite.

- [ ] **Step 4: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 5: Run the game manually**

Run: `npx vite` and test in browser: place/break blocks, verify remeshing still works, test fluid spread, test gravity blocks (sand/gravel).

- [ ] **Step 6: Commit**

```bash
git add src/world/blockEvents.ts src/game.ts src/gameplay/registerSystems.ts
git commit -m "feat: integrate BlockUpdateScheduler into block event pipeline"
```

Note: Also stage `registerSystems.ts` if modified during integration. Verify with `git status` before committing.

---

### Task 21: Save format versioning

**Files:**

- Modify: `src/world/storage/worldStorage.ts`
- Create: `src/world/storage/migrations.ts`

- [ ] **Step 1: Write migration tests**

```typescript
// src/tests/world/migrations.test.ts
import { describe, it, expect } from 'vitest';
import { migrateWorldMeta } from '../../world/storage/migrations';

describe('Save migrations', () => {
  it('adds version field to v0 (versionless) meta', () => {
    const oldMeta = { id: 'test', name: 'World', seed: 42, createdAt: 0, lastPlayed: 0 };
    const migrated = migrateWorldMeta(oldMeta);
    expect(migrated.version).toBe(1);
  });

  it('preserves existing fields during migration', () => {
    const oldMeta = {
      id: 'test',
      name: 'World',
      seed: 42,
      createdAt: 100,
      lastPlayed: 200,
      gameMode: 'survival' as const,
    };
    const migrated = migrateWorldMeta(oldMeta);
    expect(migrated.id).toBe('test');
    expect(migrated.seed).toBe(42);
    expect(migrated.gameMode).toBe('survival');
  });

  it('does not re-migrate current version', () => {
    const currentMeta = {
      id: 'test',
      name: 'World',
      seed: 42,
      createdAt: 0,
      lastPlayed: 0,
      version: 1,
    };
    const migrated = migrateWorldMeta(currentMeta);
    expect(migrated.version).toBe(1);
  });
});
```

- [ ] **Step 2: Run tests — verify fail**

Run: `npx vitest run src/tests/world/migrations.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement migrations.ts**

```typescript
import type { WorldMeta } from './worldStorage';

export const CURRENT_SAVE_VERSION = 1;

export interface VersionedWorldMeta extends WorldMeta {
  version: number;
}

export function migrateWorldMeta(meta: Record<string, unknown>): VersionedWorldMeta {
  const version = (meta.version as number) ?? 0;

  if (version >= CURRENT_SAVE_VERSION) {
    return meta as VersionedWorldMeta;
  }

  // v0 → v1: add version field
  const migrated = { ...meta, version: CURRENT_SAVE_VERSION } as VersionedWorldMeta;
  return migrated;
}
```

- [ ] **Step 4: Run tests — verify pass**

Run: `npx vitest run src/tests/world/migrations.test.ts`
Expected: All PASS

- [ ] **Step 5: Integrate into worldStorage.ts**

Modify `loadWorldMeta()` to call `migrateWorldMeta()` on loaded data. Modify `saveWorldMeta()` to always include `version: CURRENT_SAVE_VERSION`. Update the `WorldMeta` interface to include `version?: number`.

- [ ] **Step 6: Run all tests**

Run: `npx vitest run`
Expected: All PASS

- [ ] **Step 7: Commit**

```bash
git add src/world/storage/migrations.ts src/world/storage/worldStorage.ts src/tests/world/migrations.test.ts
git commit -m "feat: add save format versioning with migration system"
```

---

### Task 22: Final Phase 1 verification

- [ ] **Step 1: Run full test suite**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 2: Run coverage**

Run: `npx vitest run --coverage`
Expected: ~20-25% coverage

- [ ] **Step 3: Run lint**

Run: `npx eslint src`
Expected: No errors

- [ ] **Step 4: Run build**

Run: `npx tsc --noEmit && npx vite build`
Expected: Successful build

- [ ] **Step 5: Verify line counts on refactored files**

```bash
wc -l src/gameplay/systems/aiBehaviors.ts
wc -l src/render/systems/mobMeshBuilders/passiveMeshes.ts
wc -l src/render/systems/accessoryBuilder.ts
```

Expected: All under 200 lines (barrel re-exports)

- [ ] **Step 6: Manual smoke test**

Run `npx vite`, play the game for 2 minutes: walk, mine, craft, fight a mob, place blocks. Verify nothing is broken.
