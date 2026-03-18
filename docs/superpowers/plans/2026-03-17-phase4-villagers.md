# Phase 4: Villagers & Commerce — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add villager NPCs with professions, a trading system, living villages with reproduction and iron golems, and A\* pathfinding.

**Architecture:** Villagers are standard ECS entities using the existing mob system. Profession data is stored in a new `VillagerTag` component. Trading uses a new UI similar to ChestUI. Villages detect themselves from bed+villager clusters. A\* pathfinding replaces random wander for villagers.

**Tech Stack:** TypeScript 5.6, Three.js r170, Vitest 2.0

**Spec:** `docs/superpowers/specs/2026-03-17-grand-improvement-plan-design.md` (Phase 4)

---

## File Structure

**New files:**

- `src/gameplay/components/villagerTag.ts` — Villager profession, level, trades component
- `src/gameplay/data/professionData.ts` — Profession definitions and trade offers
- `src/gameplay/data/villagerConstants.ts` — Villager-specific constants
- `src/gameplay/systems/villagerSystem.ts` — Villager scheduling, reproduction, village detection
- `src/gameplay/systems/villagerAI.ts` — Villager-specific AI behaviors (work, trade, go home)
- `src/gameplay/systems/pathfinding.ts` — A\* pathfinding on block grid
- `src/gameplay/systems/ironGolemSystem.ts` — Iron golem spawning logic
- `src/ui/tradeUI.ts` — Trading interface
- `src/render/systems/mobMeshBuilders/villagerMeshes.ts` — Villager mesh with profession variants
- `src/tests/gameplay/villager.test.ts` — Villager system tests
- `src/tests/gameplay/pathfinding.test.ts` — A\* pathfinding tests
- `src/tests/gameplay/trade.test.ts` — Trade logic tests

**Modified files:**

- `src/gameplay/components/mobTag.ts` — Add 'villager' and 'iron_golem' to MobType
- `src/gameplay/systems/spawnSystem.ts` — Add villager presets, village spawning
- `src/gameplay/systems/aiSystem.ts` — Dispatch villager AI states
- `src/gameplay/components/aiState.ts` — Add villager-specific AI states
- `src/world/generation/structureBlueprintsVillage.ts` — Mark bed/workstation positions for villager spawning
- `src/gameplay/systems/blockInteractionHandlers.ts` — Add villager interaction (right-click to trade)
- `src/render/systems/mobMeshBuilders/index.ts` — Register villager mesh builder
- `src/gameplay/registerSystems.ts` — Register villager and pathfinding systems

---

## Chunk 1: Villager Entity & Data

### Task 1: Add villager mob type and component

**Files:**

- Modify: `src/gameplay/components/mobTag.ts` — add `'villager'` and `'iron_golem'` to MobType union
- Create: `src/gameplay/components/villagerTag.ts`
- Create: `src/gameplay/data/villagerConstants.ts`

**VillagerTag component:**

```typescript
export type Profession =
  | 'farmer'
  | 'blacksmith'
  | 'butcher'
  | 'librarian'
  | 'fisherman'
  | 'cleric'
  | 'none';

export interface VillagerTag {
  profession: Profession;
  level: number; // 1-5, more trading unlocks better offers
  tradeXp: number; // XP accumulated from trades
  homeX: number;
  homeZ: number;
  workX: number;
  workY: number;
  workZ: number;
  hasWorkedToday: boolean;
  isChild: boolean;
  growthTimer: number; // ticks until adult (if child)
}
```

**Constants:**

```typescript
export const VILLAGER_DETECTION_RANGE = 48;
export const VILLAGER_TRADE_RANGE = 3;
export const VILLAGER_REPRODUCE_FOOD_MIN = 3;
export const VILLAGER_CHILD_GROWTH_TICKS = 12000; // ~10 minutes
export const VILLAGE_RADIUS = 48;
export const IRON_GOLEM_MIN_VILLAGERS = 10;
export const IRON_GOLEM_MIN_BEDS = 20;
export const VILLAGER_LEVEL_XP = [0, 10, 70, 150, 250]; // XP thresholds per level
```

- [ ] **Step 1:** Read mobTag.ts, add 'villager' and 'iron_golem' to MobType
- [ ] **Step 2:** Create villagerTag.ts with component store
- [ ] **Step 3:** Create villagerConstants.ts
- [ ] **Step 4:** Add villager to PRESETS in spawnSystem.ts: `{ hp: 20, width: 0.6, height: 1.9, damage: 0, detection: 8, speed: 1.2 }`
- [ ] **Step 5:** Add iron_golem to PRESETS: `{ hp: 100, width: 1.4, height: 2.7, damage: 7, detection: 16, speed: 1.0 }`
- [ ] **Step 6:** Run tests, commit: `feat: add villager and iron golem mob types with profession component`

---

### Task 2: Profession data and trade offers

**Create:** `src/gameplay/data/professionData.ts`

Define trade offers per profession per level:

```typescript
export interface TradeOffer {
  inputType: BlockType;
  inputCount: number;
  inputType2?: BlockType; // optional second input
  inputCount2?: number;
  outputType: BlockType;
  outputCount: number;
  maxUses: number;
  currentUses: number;
}

export interface ProfessionDef {
  name: Profession;
  workBlock: BlockType; // job site block
  trades: TradeOffer[][]; // trades[level] = offers at that level
}
```

Profession definitions:

- **Farmer:** workBlock=FARMLAND or WHEAT_7. Trades: wheat→bread, carrots→emerald, emerald→golden carrots
- **Blacksmith:** workBlock=FURNACE. Trades: coal→emerald, emerald→iron tools, emerald→diamond tools (high level)
- **Butcher:** workBlock=SMOKER (or FURNACE). Trades: raw meat→emerald, emerald→cooked meat
- **Librarian:** workBlock=BOOKSHELF (or CRAFTING_TABLE). Trades: paper→emerald, emerald→enchanted books
- **Fisherman:** workBlock=BARREL (or CRAFTING_TABLE). Trades: fish→emerald, emerald→fishing rod
- **Cleric:** workBlock=BREWING_STAND (or ENCHANTING_TABLE). Trades: rotten flesh→emerald, emerald→ender pearl

Note: Use existing BlockType values. If a block doesn't exist (e.g., EMERALD), add it to the enum. Check blockType.ts first.

- [ ] **Step 1:** Read blockType.ts for available types. Add EMERALD if missing.
- [ ] **Step 2:** Create professionData.ts with all profession definitions
- [ ] **Step 3:** Run tests, commit: `feat: add villager profession data with trade offers`

---

### Task 3: Villager mesh builder

**Create:** `src/render/systems/mobMeshBuilders/villagerMeshes.ts`
**Modify:** `src/render/systems/mobMeshBuilders/index.ts`

Build a villager mesh (humanoid body, profession-colored robes):

- Body: 0.5×1.0×0.3 brown torso
- Head: 0.5×0.5×0.5 skin-colored, large nose (0.15×0.15×0.2 protruding)
- Arms: 0.25×0.8×0.25 on sides
- Legs: 0.25×0.6×0.25 under torso
- Profession indicator: colored belt/apron (farmer=green, blacksmith=gray, butcher=red, etc.)

Read existing mob mesh builders (passiveMeshes, hostileMeshes) for the pattern using `shared.ts` helpers.

- [ ] **Step 1:** Read shared.ts and an existing builder for the pattern
- [ ] **Step 2:** Create villagerMeshes.ts with `buildVillager(variant)` and `buildIronGolem()`
- [ ] **Step 3:** Register in index.ts
- [ ] **Step 4:** Run tests, commit: `feat: add villager and iron golem mesh builders`

---

## Chunk 2: A\* Pathfinding (TDD)

### Task 4: Pathfinding tests

**Create:** `src/tests/gameplay/pathfinding.test.ts`

```typescript
describe('A* Pathfinding', () => {
  it('finds direct path on flat ground');
  it('navigates around a wall');
  it('handles one-block step up');
  it('returns null when no path exists');
  it('respects max path length');
  it('handles path to adjacent block');
  it('avoids lava/water blocks');
});
```

### Task 5: A\* pathfinding implementation

**Create:** `src/gameplay/systems/pathfinding.ts`

3D-aware A\* on the block grid:

```typescript
export interface PathNode {
  x: number;
  y: number;
  z: number;
}

export function findPath(
  startX: number,
  startY: number,
  startZ: number,
  goalX: number,
  goalY: number,
  goalZ: number,
  chunks: ChunkManager,
  maxLength?: number,
): PathNode[] | null;
```

Rules:

- Can walk on solid blocks
- Can step up 1 block (stairs, single-block ledges)
- Cannot walk through solid blocks
- Cannot walk on lava
- Can walk through water (but prefer not to — higher cost)
- Max path length default: 64 nodes
- Heuristic: Manhattan distance in 3D
- Neighbors: 4 cardinal directions (N, S, E, W) at same Y, Y+1 (step up), Y-1 (step down)

- [ ] **Step 1:** Write tests
- [ ] **Step 2:** Implement A\* with open/closed sets, priority queue (sorted array is fine for <64 nodes)
- [ ] **Step 3:** Run tests, verify pass
- [ ] **Step 4:** Commit: `test: add A* pathfinding tests` then `feat: implement A* pathfinding on block grid`

---

## Chunk 3: Villager AI & Scheduling

### Task 6: Villager AI states and behaviors

**Modify:** `src/gameplay/components/aiState.ts` — add states: `'work'`, `'go_home'`, `'trade'`, `'breed'`
**Create:** `src/gameplay/systems/villagerAI.ts`

Villager daily schedule (uses `getGameTime()`):

- **Morning (0.0-0.1):** Wake up, leave home → go to work station
- **Work (0.1-0.5):** Stand at work block, refresh trade stocks
- **Afternoon (0.5-0.6):** Wander, socialize with other villagers
- **Evening (0.6-0.7):** Return home
- **Night (0.7-1.0):** Sleep (stop movement, stay at bed)

AI behaviors:

- `doWork(entity, dt)` — stand at work position, face work block, refresh trades periodically
- `doGoHome(entity, dt)` — use A\* pathfinding to navigate home. Fallback to wander if no path.
- `doTrade(entity, dt)` — face player, stay still while trade UI is open
- `doBreed(entity, dt)` — approach another villager, spawn child after timer

- [ ] **Step 1:** Add AI states to aiState.ts
- [ ] **Step 2:** Create villagerAI.ts with schedule logic and behaviors
- [ ] **Step 3:** Wire into aiSystem.ts — dispatch villager states
- [ ] **Step 4:** Run tests, commit: `feat: implement villager AI with daily scheduling`

---

### Task 7: Villager system (village detection, reproduction, spawning)

**Create:** `src/gameplay/systems/villagerSystem.ts`

**Village detection:**

- Every 200 ticks, scan for clusters of beds within VILLAGE_RADIUS (48 blocks)
- A village = 3+ beds + 1+ villager within radius
- Track village centers (average bed position)

**Reproduction:**

- If beds > villagers AND villagers have food (check inventory) → start breed timer
- After timer: spawn child villager at parent position
- Child grows to adult after VILLAGER_CHILD_GROWTH_TICKS

**Villager spawning in generated villages:**

- Modify `structureBlueprintsVillage.ts` to mark bed positions
- When a village structure generates, queue villager spawns at bed positions
- Each villager gets profession based on nearest workstation block

- [ ] **Step 1:** Create villagerSystem.ts
- [ ] **Step 2:** Modify structureBlueprintsVillage.ts to export bed/workstation positions
- [ ] **Step 3:** Wire spawning into world generation
- [ ] **Step 4:** Register system in registerSystems.ts
- [ ] **Step 5:** Write tests in villager.test.ts
- [ ] **Step 6:** Commit: `feat: implement village detection, reproduction, and initial spawning`

---

### Task 8: Iron golem spawning

**Create:** `src/gameplay/systems/ironGolemSystem.ts`

- Every 300 ticks, check each detected village
- If village has 10+ villagers AND 20+ beds → spawn iron golem at village center
- Max 1 golem per village
- Iron golem is neutral mob — attacks hostile mobs, doesn't attack player unless provoked

- [ ] **Step 1:** Create ironGolemSystem.ts
- [ ] **Step 2:** Add iron golem AI (patrol village, attack hostiles in range)
- [ ] **Step 3:** Register system
- [ ] **Step 4:** Commit: `feat: implement iron golem spawning for large villages`

---

## Chunk 4: Trade UI

### Task 9: Trade UI implementation

**Create:** `src/ui/tradeUI.ts`

Follow the ChestUI pattern:

- HTML overlay with trade offer list on left
- Input slot(s) in center
- Output slot on right
- Level indicator (1-5 stars)

**Layout:**

```
┌─────────────────────────────────────┐
│  Villager Name (Farmer Lv.3)        │
├──────────┬──────────┬───────────────┤
│ Offer 1  │ [input]  │   [output]    │
│ Offer 2  │ [input2] │              │
│ Offer 3  │          │              │
│ ...      │          │              │
├──────────┴──────────┴───────────────┤
│  [Player Inventory Slots]           │
└─────────────────────────────────────┘
```

**Trade flow:**

1. Player right-clicks villager → opens trade UI
2. Left panel shows available trades (based on profession + level)
3. Click an offer to select it
4. Place input items in input slot(s)
5. If input matches offer → output slot fills
6. Take output → trade completes, deduct input, increment villager XP
7. Trades have limited stock (maxUses), refresh when villager works

- [ ] **Step 1:** Read chestUI.ts fully for the DOM/event pattern
- [ ] **Step 2:** Create tradeUI.ts with offer list, input/output slots
- [ ] **Step 3:** Add `OpenVillagerTrade` event handling
- [ ] **Step 4:** Wire villager right-click in blockInteractionHandlers.ts (or entity interaction)
- [ ] **Step 5:** Write trade logic tests
- [ ] **Step 6:** Commit: `feat: implement villager trade UI`

---

### Task 10: Villager interaction (right-click to trade)

**Modify:** `src/gameplay/systems/blockInteraction.ts` or create entity interaction

Currently the game only handles block interactions (right-click on blocks). For villager trading, we need entity interaction:

- In the block interaction system, after the block raycast, also check if the ray hits a villager entity within VILLAGER_TRADE_RANGE
- If so, emit `OpenVillagerTrade` with the villager entity ID
- The trade UI opens with that villager's profession and offers

- [ ] **Step 1:** Read blockInteraction.ts to understand the raycast flow
- [ ] **Step 2:** Add entity raycast check (simple distance + angle check against all nearby villagers)
- [ ] **Step 3:** Emit OpenVillagerTrade event
- [ ] **Step 4:** Commit: `feat: add villager entity interaction for trading`

---

## Chunk 5: Final Verification

### Task 11: Emerald block type (if not already added)

Check if EMERALD was added in Task 2. If not, add it now as a new BlockType for currency.

- [ ] **Step 1:** Check blockType.ts for EMERALD
- [ ] **Step 2:** Add if missing, register in blockRegistry
- [ ] **Step 3:** Commit if needed: `feat: add emerald item for villager trading currency`

---

### Task 12: Final Phase 4 verification

- [ ] **Step 1:** Run `npx vitest run` — all tests pass
- [ ] **Step 2:** Run `npx eslint src` — no errors
- [ ] **Step 3:** Run `npx tsc --noEmit` — clean
- [ ] **Step 4:** Manual test:
  - Find a generated village
  - Verify villagers are present
  - Right-click a villager to open trade UI
  - Complete a trade
  - Observe villager daily schedule (work → wander → sleep)
  - Wait for reproduction if enough beds
  - Verify iron golem spawns in large village
