# Phase 3: Redstone & Mechanics — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a redstone system with signal propagation, core components (wire, torch, repeater, lever, button, piston), rails & minecarts, and redstone-connected doors.

**Architecture:** Graph-based signal propagation using the BlockUpdateScheduler from Phase 1. Each redstone component is a node; connections are computed from block adjacency. Signal strength 0-15 propagates via BFS. Sub-tick ordering for sequential circuits.

**Tech Stack:** TypeScript 5.6, Three.js r170, Vitest 2.0

**Spec:** `docs/superpowers/specs/2026-03-17-grand-improvement-plan-design.md` (Phase 3)

---

## File Structure

**New files:**

- `src/gameplay/systems/redstoneSystem.ts` — Signal propagation engine
- `src/gameplay/systems/redstoneComponents.ts` — Per-component behavior (torch, repeater, comparator)
- `src/gameplay/systems/pistonSystem.ts` — Piston push/pull logic
- `src/gameplay/systems/railSystem.ts` — Rail orientation & minecart physics
- `src/gameplay/data/redstoneConstants.ts` — Redstone-specific constants
- `src/world/meshing/redstoneGeometry.ts` — Custom geometry for redstone blocks
- `src/tests/gameplay/redstone.test.ts` — Redstone propagation tests
- `src/tests/gameplay/piston.test.ts` — Piston tests
- `src/tests/gameplay/rail.test.ts` — Rail tests

**Modified files:**

- `src/world/block/blockType.ts` — Add ~20 new block types
- `src/world/block/blockRegistry.ts` — Register new blocks
- `src/world/block/blockMeta.ts` — Extend metadata bits for redstone state
- `src/world/block/tileEntity.ts` — Add redstone tile entity types
- `src/render/textureAtlas.ts` — Add redstone textures
- `src/world/meshing/customBlockMesher.ts` — Add redstone geometry dispatch
- `src/gameplay/systems/blockInteractionHandlers.ts` — Add redstone click handlers
- `src/world/blockEvents.ts` — Trigger redstone updates on block change
- `src/gameplay/registerSystems.ts` — Register redstone system
- `src/world/storage/migrations.ts` — Bump save version
- `src/ui/blockNames.ts` — Add display names

---

## Chunk 1: Block Types & Infrastructure

### Task 1: Add redstone block types to enum

**Files:**

- Modify: `src/world/block/blockType.ts`

- [ ] **Step 1: Read blockType.ts to find the last enum value**

Currently `BOAT = 144`. Add new block types starting at 145.

- [ ] **Step 2: Add redstone block types**

```typescript
// Redstone
REDSTONE_DUST = 145,
REDSTONE_TORCH = 146,
REDSTONE_TORCH_OFF = 147,
LEVER = 148,
BUTTON_STONE = 149,
BUTTON_WOOD = 150,
PRESSURE_PLATE_STONE = 151,
PRESSURE_PLATE_WOOD = 152,
REPEATER = 153,
REPEATER_ON = 154,
COMPARATOR = 155,
COMPARATOR_ON = 156,
REDSTONE_LAMP = 157,
REDSTONE_LAMP_ON = 158,
PISTON = 159,
STICKY_PISTON = 160,
PISTON_HEAD = 161,
DISPENSER = 162,
DROPPER = 163,
// Rails
RAIL = 164,
POWERED_RAIL = 165,
POWERED_RAIL_ON = 166,
// Doors/gates
IRON_DOOR = 167,
IRON_DOOR_OPEN = 168,
TRAPDOOR_OAK = 169,
TRAPDOOR_OAK_OPEN = 170,
FENCE_GATE_OAK = 171,
FENCE_GATE_OAK_OPEN = 172,
// Minecart is an entity, not a block
```

- [ ] **Step 3: Run `npx tsc --noEmit`**

- [ ] **Step 4: Commit**

```
feat: add redstone, rail, and door block types to enum
```

---

### Task 2: Register redstone blocks in registry

**Files:**

- Modify: `src/world/block/blockRegistry.ts`
- Modify: `src/render/textureAtlas.ts`
- Modify: `src/ui/blockNames.ts`

- [ ] **Step 1: Read blockRegistry.ts for the register() pattern**

- [ ] **Step 2: Register all new blocks**

Properties for each:

- `REDSTONE_DUST`: not solid, transparent, crossSprite, hardness 0, lightLevel 0
- `REDSTONE_TORCH`: not solid, transparent, not crossSprite, hardness 0, lightLevel 7
- `REDSTONE_TORCH_OFF`: same but lightLevel 0
- `LEVER`: not solid, transparent, hardness 0.5
- `BUTTON_*`: not solid, transparent, hardness 0.5
- `PRESSURE_PLATE_*`: not solid, transparent, hardness 0.5
- `REPEATER/COMPARATOR`: not solid, transparent, hardness 0
- `REDSTONE_LAMP`: solid, not transparent, hardness 0.3, lightLevel 0
- `REDSTONE_LAMP_ON`: solid, not transparent, hardness 0.3, lightLevel 15
- `PISTON/STICKY_PISTON`: solid, not transparent, hardness 0.5
- `PISTON_HEAD`: solid, transparent (so adjacent faces render), hardness 0.5
- `DISPENSER/DROPPER`: solid, not transparent, hardness 3.5
- `RAIL`: not solid, transparent, crossSprite-like, hardness 0.7
- `POWERED_RAIL*`: same as rail
- `IRON_DOOR*`: not solid, transparent, hardness 5
- `TRAPDOOR*`: not solid, transparent, hardness 3
- `FENCE_GATE*`: not solid, transparent, hardness 2

- [ ] **Step 3: Add textures to atlas**

Add blocks to `BLOCK_ORDER` in textureAtlas.ts. For now, use placeholder colors (solid color fills) — textures can be refined later.

- [ ] **Step 4: Add display names**

Add all new blocks to `src/ui/blockNames.ts`.

- [ ] **Step 5: Run tests**

Run: `npx vitest run`

- [ ] **Step 6: Commit**

```
feat: register redstone blocks with properties and textures
```

---

### Task 3: Extend block metadata for redstone state

**Files:**

- Modify: `src/world/block/blockMeta.ts`

- [ ] **Step 1: Read blockMeta.ts**

Currently uses bits 0-1 for rotation (0-3). Bits 2-7 are reserved.

- [ ] **Step 2: Add redstone power level storage**

Use bits 2-5 for signal strength (0-15):

```typescript
export function getRedstoneSignal(chunk: Chunk, x: number, y: number, z: number): number {
  const meta = chunk.getMeta(x, y, z);
  return (meta >> 2) & 0xf;
}

export function setRedstoneSignal(
  chunk: Chunk,
  x: number,
  y: number,
  z: number,
  signal: number,
): void {
  const meta = chunk.getMeta(x, y, z);
  const newMeta = (meta & 0b11) | ((signal & 0xf) << 2); // preserve rotation, set signal
  chunk.setMeta(x, y, z, newMeta);
}
```

- [ ] **Step 3: Run tests**

- [ ] **Step 4: Commit**

```
feat: extend block metadata with redstone signal strength storage
```

---

### Task 4: Add redstone tile entity types

**Files:**

- Modify: `src/world/block/tileEntity.ts`

- [ ] **Step 1: Read tileEntity.ts**

- [ ] **Step 2: Add redstone tile data types**

```typescript
export interface RepeaterData {
  kind: 'repeater';
  delay: 1 | 2 | 3 | 4;
  locked: boolean;
}

export interface ComparatorData {
  kind: 'comparator';
  mode: 'compare' | 'subtract';
}

export interface DispenserData {
  kind: 'dispenser';
  items: Array<InventorySlot | null>;
}

// Add factory functions:
export function createRepeater(): RepeaterData {
  return { kind: 'repeater', delay: 1, locked: false };
}
export function createComparator(): ComparatorData {
  return { kind: 'comparator', mode: 'compare' };
}
export function createDispenser(): DispenserData {
  return { kind: 'dispenser', items: new Array(9).fill(null) };
}
```

- [ ] **Step 3: Update TileData union type**

- [ ] **Step 4: Run tests**

- [ ] **Step 5: Commit**

```
feat: add redstone tile entity types (repeater, comparator, dispenser)
```

---

### Task 5: Bump save version

**Files:**

- Modify: `src/world/storage/migrations.ts`

- [ ] **Step 1: Increment CURRENT_SAVE_VERSION to 2**

- [ ] **Step 2: Add v1→v2 migration (no-op since new blocks are just appended to enum)**

- [ ] **Step 3: Run tests**

- [ ] **Step 4: Commit**

```
feat: bump save version to 2 for redstone block types
```

---

## Chunk 2: Redstone Signal Propagation (TDD)

### Task 6: Redstone propagation tests

**Files:**

- Create: `src/tests/gameplay/redstone.test.ts`

- [ ] **Step 1: Write redstone signal propagation tests**

Test the core propagation logic in isolation (no meshing, no rendering):

```typescript
describe('RedstoneSystem', () => {
  // Test signal propagation through wire
  it('lever powers adjacent redstone dust with signal 15');
  it('signal decrements by 1 per wire block');
  it('signal stops at 0');
  it('removing lever de-powers the chain');

  // Test redstone torch
  it('redstone torch emits signal 15');
  it('redstone torch turns off when powered');
  it('redstone torch acts as inverter');

  // Test repeater
  it('repeater refreshes signal to 15');
  it('repeater only passes signal in one direction');
  it('repeater delay works (configurable ticks)');

  // Test multiple sources
  it('strongest signal wins at junction');

  // Test budget
  it('respects max updates per tick budget');

  // Test no infinite loops
  it('does not loop infinitely on circular wire');
});
```

Create mock helpers for chunk/block access to test propagation logic without a full world.

- [ ] **Step 2: Run tests — verify fail**

- [ ] **Step 3: Commit failing tests**

```
test: add redstone signal propagation tests (red)
```

---

### Task 7: Redstone constants

**Files:**

- Create: `src/gameplay/data/redstoneConstants.ts`

- [ ] **Step 1: Create constants file**

```typescript
export const REDSTONE_MAX_SIGNAL = 15;
export const REDSTONE_BUDGET_PER_TICK = 256;
export const REDSTONE_TORCH_SIGNAL = 15;
export const REPEATER_MIN_DELAY = 1;
export const REPEATER_MAX_DELAY = 4;
export const PISTON_MAX_PUSH = 12;
export const BUTTON_PULSE_TICKS = 20; // 1 second at 20 ticks/s
export const PRESSURE_PLATE_CHECK_INTERVAL = 4; // check every 4 ticks
```

- [ ] **Step 2: Commit**

```
feat: add redstone gameplay constants
```

---

### Task 8: Redstone propagation engine

**Files:**

- Create: `src/gameplay/systems/redstoneSystem.ts`

- [ ] **Step 1: Implement the core redstone system**

The system should:

1. **Track powered blocks** — A map of `{x,y,z} → signalStrength` for all powered blocks
2. **On block change** — When a redstone component is placed/broken/updated, schedule a propagation update
3. **Propagation (two-pass BFS):**
   - **Pass 1 — Clear:** Zero all signal values in the affected region. Walk outward from the changed block, clearing signals until reaching blocks that are still powered by other sources.
   - **Pass 2 — Propagate:** BFS from all active signal sources (levers ON, torches, repeater outputs). Signal decrements by 1 per wire block. Strongest signal wins at each position.
   - This two-pass approach prevents "ghost signals" — stale power that remains after a source is removed.
   - Repeaters refresh signal to 15 and add directional delay.
4. **Use BlockUpdateScheduler** for propagation updates
5. **Export:** `createRedstoneSystem(chunks, scheduler, bus)` → System

Key functions:

- `getSignalAt(x, y, z): number` — current signal strength
- `updateRedstone(x, y, z)` — recalculate signal at position and propagate
- `isRedstoneComponent(block): boolean` — check if block participates in redstone
- `getRedstoneNeighbors(x, y, z): Array<{x,y,z}>` — adjacent redstone connections

- [ ] **Step 2: Run tests — verify pass**

- [ ] **Step 3: Commit**

```
feat: implement redstone signal propagation engine
```

---

### Task 9: Redstone component behaviors

**Files:**

- Create: `src/gameplay/systems/redstoneComponents.ts`

- [ ] **Step 1: Implement component-specific behavior**

Each component type has unique behavior:

**Lever:** Toggle on/off. When ON, emits signal 15 to adjacent blocks. Stores state via block type swap or metadata bit.

**Button:** When clicked, emits signal 15 for `BUTTON_PULSE_TICKS` ticks. Uses a scheduled delayed update to turn off.

**Pressure Plate:** Checks for entities standing on it every `PRESSURE_PLATE_CHECK_INTERVAL` ticks. Emits signal based on entity presence.

**Redstone Torch:** Emits signal 15 upward and to sides. Turns OFF when the block it's attached to is powered (inverter behavior). Uses REDSTONE_TORCH/REDSTONE_TORCH_OFF block swap.

**Repeater:**

- Only transmits signal in the direction it faces (uses rotation metadata)
- Refreshes signal to 15 regardless of input strength
- Configurable delay (1-4 ticks, stored in tile entity)
- Right-click cycles delay
- Does not pass signal backward

**Comparator:**

- Compare mode: outputs signal only if side input ≤ rear input
- Subtract mode: outputs rear - max(side inputs), min 0
- Right-click toggles mode (stored in tile entity)
- **Container reading:** When the block behind the comparator is a container (chest, furnace, dispenser, dropper), output signal strength = `floor(fillRatio * 14) + 1` if non-empty, 0 if empty. `fillRatio = filledSlots / totalSlots`.

**Redstone Lamp:** When signal > 0, swaps to REDSTONE_LAMP_ON (emits light 15). When signal = 0, swaps back.

- [ ] **Step 2: Run tests**

- [ ] **Step 3: Commit**

```
feat: implement redstone component behaviors (torch, repeater, comparator, lever, button, plates)
```

---

### Task 10: Wire redstone into block events

**Files:**

- Modify: `src/world/blockEvents.ts`
- Modify: `src/gameplay/systems/blockInteractionHandlers.ts`
- Modify: `src/gameplay/registerSystems.ts`

- [ ] **Step 1: Trigger redstone updates on block change**

In `blockEvents.ts`, when a block is placed or broken, check if it's a redstone component or adjacent to one. If so, schedule a redstone update.

- [ ] **Step 2: Add click handlers**

In `blockInteractionHandlers.ts`:

- Lever: toggle state
- Button: activate (schedule deactivation)
- Repeater: cycle delay (1→2→3→4→1)
- Comparator: toggle mode (compare↔subtract)

- [ ] **Step 3: Register redstone system**

In `registerSystems.ts`, create and register the redstone system.

- [ ] **Step 4: Run tests**

- [ ] **Step 5: Commit**

```
feat: integrate redstone system with block events and interaction handlers
```

---

## Chunk 3: Custom Geometry & Visuals

### Task 11: Redstone block geometry

**Files:**

- Create: `src/world/meshing/redstoneGeometry.ts`
- Modify: `src/world/meshing/customBlockMesher.ts`

- [ ] **Step 1: Define custom geometry for redstone blocks**

- **Redstone dust:** Flat cross on top of block below (Y=0.01, very thin). 2 quads forming an X pattern.
- **Redstone torch:** Small vertical post (0.4×0.6×0.4 centered). Similar to existing torch geometry.
- **Lever:** Small post with base (0.3×0.5×0.3 centered, rotation-aware).
- **Button:** Small protruding box on face (0.25×0.15×0.35, attached to block face based on rotation).
- **Pressure plate:** Flat slab (1.0×0.06×1.0, on ground).
- **Repeater/Comparator:** Flat slab with protrusions (1.0×0.125×1.0 base).
- **Redstone lamp:** Full cube (use standard meshing, no custom geometry needed).
- **Rail:** Flat quad on ground (1.0×0.01×1.0), rotation-aware for curves.

- [ ] **Step 2: Register in customBlockMesher.ts**

Add all new block types to `hasCustomGeometry()` and the face lookup function.

- [ ] **Step 3: Run lint and type check**

- [ ] **Step 4: Commit**

```
feat: add custom geometry for redstone blocks
```

---

## Chunk 4: Pistons

### Task 12: Piston system (TDD)

**Files:**

- Create: `src/gameplay/systems/pistonSystem.ts`
- Create: `src/tests/gameplay/piston.test.ts`

- [ ] **Step 1: Write piston tests**

```typescript
describe('PistonSystem', () => {
  it('piston extends when powered');
  it('piston retracts when unpowered');
  it('piston pushes up to 12 blocks');
  it('piston fails to push more than 12 blocks');
  it('piston does not push bedrock');
  it('piston does not push beyond CHUNK_HEIGHT');
  it('sticky piston pulls block on retract');
  it('piston head is placed at extension point');
});
```

- [ ] **Step 2: Implement piston system**

When a piston receives redstone signal:

1. Determine push direction from rotation metadata
2. Scan up to 12 blocks in push direction
3. If all blocks are movable (not bedrock, not out of bounds): push chain
4. Place PISTON_HEAD at extension point
5. On un-power: retract (remove head, pull block for sticky)
6. Must clamp to CHUNK_HEIGHT (64) — push chain that would exceed world bounds fails

- [ ] **Step 3: Run tests — verify pass**

- [ ] **Step 4: Commit**

```
feat: implement piston system with push/pull mechanics
```

---

## Chunk 5: Rails & Minecarts

### Task 13: Rail system

**Files:**

- Create: `src/gameplay/systems/railSystem.ts`
- Create: `src/tests/gameplay/rail.test.ts`

- [ ] **Step 1: Write rail tests**

```typescript
describe('RailSystem', () => {
  it('rail auto-orients based on neighbors');
  it('rail creates curves at corners');
  it('rail handles slopes');
  it('powered rail accelerates minecart when powered');
  it('powered rail brakes minecart when unpowered');
  it('rail handles chunk boundary neighbors');
});
```

- [ ] **Step 2: Implement rail orientation**

Rail has 10 possible states (NS, EW, curve-NE, curve-NW, curve-SE, curve-SW, slope-N, slope-S, slope-E, slope-W). Use bits 2-5 of block metadata for rail orientation (0-9), since bits 0-1 (rotation) are insufficient (only 4 values). This is safe because rails don't need facing rotation.

When a rail is placed:

1. Check 4 cardinal neighbors for other rails (handle chunk boundaries via BlockUpdateScheduler cross-chunk mechanism)
2. If 2 neighbors on same axis: straight rail (NS=0 or EW=1)
3. If 2 neighbors on perpendicular axes: curve (NE=2, NW=3, SE=4, SW=5)
4. If 1 neighbor + block below in opposite direction: slope (N=6, S=7, E=8, W=9)
5. Store orientation in bits 2-5 of block metadata

- [ ] **Step 3: Implement minecart entity**

New ECS components:

- `MinecartTag { onRail: boolean, speed: number, direction: number }`
- Uses existing `transforms` and `velocities` components
- Physics: follow rail path, friction deceleration, slope gravity
- Powered rail interaction: accelerate/brake based on redstone signal

- [ ] **Step 4: Implement minecart with chest**

Add a `MinecartChestTag` component with a 27-slot inventory (same as chest). When a comparator reads the rail block under a stopped chest minecart, it reads the minecart's fill ratio. Add crafting recipe: minecart + chest → chest minecart.

- [ ] **Step 5: Run tests**

- [ ] **Step 6: Commit**

```
feat: implement rail system with minecart, chest minecart, and auto-orientation
```

---

## Chunk 6: Redstone Doors & Trapdoors

### Task 14: Connect doors and trapdoors to redstone

**Files:**

- Modify: `src/gameplay/systems/redstoneSystem.ts`
- Modify: `src/gameplay/systems/blockInteractionHandlers.ts`

- [ ] **Step 1: Add door/trapdoor/fence gate redstone response**

When these blocks receive a redstone signal > 0:

- Doors: swap to OPEN variant (or IRON_DOOR → IRON_DOOR_OPEN)
- Trapdoors: swap to OPEN variant
- Fence gates: swap to OPEN variant

When signal drops to 0: swap back to closed.

Iron doors should ONLY respond to redstone (not right-click). Regular doors respond to both.

- [ ] **Step 2: Update blockInteractionHandlers.ts**

Make iron door ignore right-click interactions (don't toggle on click).

- [ ] **Step 3: Run tests**

- [ ] **Step 4: Commit**

```
feat: connect doors, trapdoors, and fence gates to redstone signal
```

---

## Chunk 7: TNT Redstone & Final Integration

### Task 15: TNT redstone activation

**Files:**

- Modify: `src/gameplay/systems/redstoneSystem.ts`

- [ ] **Step 1: When TNT receives redstone signal > 0, activate it**

Connect to the existing `tntSystem.ts` — call the TNT activation function when a TNT block is powered.

- [ ] **Step 2: Run tests**

- [ ] **Step 3: Commit**

```
feat: activate TNT via redstone signal
```

---

### Task 16: Add redstone items to crafting recipes

**Files:**

- Modify: `src/gameplay/crafting/recipeRegistry.ts` or create `src/gameplay/crafting/redstoneRecipes.ts`

- [ ] **Step 1: Add crafting recipes**

Key recipes:

- Redstone dust: mined from redstone ore (drop, not crafted)
- Redstone torch: 1 redstone dust + 1 stick (vertical)
- Repeater: 3 stone + 2 redstone torches + 1 redstone dust
- Lever: 1 stick + 1 cobblestone
- Button: 1 stone (stone button) or 1 plank (wood button)
- Pressure plate: 2 stone or 2 planks
- Piston: 3 planks + 4 cobblestone + 1 iron ingot + 1 redstone dust
- Sticky piston: 1 piston + 1 slimeball (if available, else skip)
- Rail: 6 iron ingots + 1 stick → 16 rails
- Powered rail: 6 gold ingots + 1 stick + 1 redstone dust → 6 rails
- Redstone lamp: 4 redstone dust + 1 glowstone (if available)

- [ ] **Step 2: Run tests**

- [ ] **Step 3: Commit**

```
feat: add crafting recipes for redstone components and rails
```

---

### Task 17: Final Phase 3 verification

- [ ] **Step 1: Run full test suite**

Run: `npx vitest run`

- [ ] **Step 2: Run lint**

Run: `npx eslint src`

- [ ] **Step 3: Run build**

Run: `npx tsc --noEmit && npx vite build`

- [ ] **Step 4: Manual test**

1. Craft a lever and redstone dust
2. Place lever → redstone dust line → redstone lamp
3. Toggle lever → lamp should turn on/off
4. Test repeater delay cycling
5. Test piston pushing blocks
6. Place rails, ride a minecart
7. Test iron door only opens with redstone
8. Test TNT activation via redstone

- [ ] **Step 5: Verify save/load works with new blocks**

Save world with redstone circuits, reload, verify circuits still function.
