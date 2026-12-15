# Gameplay

---

## Player Physics (`src/render/controls.ts`)

The player is represented as an axis-aligned bounding box (AABB):

| Property      | Standing              | Crouching |
| ------------- | --------------------- | --------- |
| Half-width    | 0.3 m (total = 0.6 m) | 0.3 m     |
| Height        | 1.8 m                 | 1.5 m     |
| Eye height    | 1.6 m                 | 1.27 m    |
| Walk speed    | 5.0 m/s               | —         |
| Sprint speed  | 8.0 m/s               | —         |
| Crouch speed  | —                     | 2.2 m/s   |
| Gravity       | 22.0 m/s²             | 22.0 m/s² |
| Jump velocity | 7.5 m/s               | —         |

### Movement

Horizontal movement is computed from the keyboard state (WASD) and the current yaw angle:

```
fwd   = (-sin(yaw), 0, -cos(yaw))
right = ( cos(yaw), 0, -sin(yaw))
wish  = normalise(fwd*W + right*D + ...) * speed
```

Velocity is set directly each frame — there is no air-control friction, but the sweep will stop horizontal movement on collision.

### Sprint

Sprint is triggered by **double-tapping W** within 300 ms. It activates only while `KeyW` is held and the player is not crouching. Releasing W, pressing crouch, or stopping forward movement all cancel sprint.

While sprinting the FOV increases by 12° (smoothly interpolated). The transition back to base FOV is also smoothed.

### Crouch

Holding **Left Shift** (`ShiftLeft` or `ShiftRight`) activates crouch. The player AABB shrinks to 1.5 m, the camera drops to 1.27 m, and FOV decreases by 4°. Eye height and FOV are interpolated with a fast lerp (`dt * 14` and `dt * 8` respectively) for a snappy feel.

Crouching automatically cancels sprint.

### Collision (Axis Sweep)

Each frame, motion is resolved one axis at a time:

```
sweepAxis(0, vel.x * dt)   // X
sweepAxis(1, vel.y * dt)   // Y — detects grounded on downward collision
sweepAxis(2, vel.z * dt)   // Z
```

For each axis, the new position is tested against all solid blocks overlapping the player AABB. If no collision is found, the position is accepted. If a collision is found, velocity on that axis is zeroed and the position is unchanged. Detecting a downward Y collision sets `grounded = true`, allowing the next jump.

Water is **not solid** — the player falls through it with gravity still applied.

### Camera

The `Camera` class wraps a `THREE.PerspectiveCamera` using `YXZ` Euler order:

- `rotation.y` = yaw (applied first — turns the whole view)
- `rotation.x` = pitch (applied second — looks up/down)

This is the standard FPS convention that avoids gimbal lock for typical head angles (pitch clamped to ±89°).

Mouse sensitivity is adjustable from the settings menu. The default is 0.002 rad/pixel (100%).

---

## Block Interaction (`src/engine/blockInteraction.ts`, `src/main.ts`)

### Raycasting

Every frame while the pointer is locked, the renderer performs a DDA raycast from the camera position along the look direction. The ray steps through voxels up to a maximum of 6 blocks. The first non-AIR block is the `hit`.

### Hold-to-Break (Left Mouse Button)

```
mousedown (LMB) → lmbHeld = true
mouseup   (LMB) → lmbHeld = false, reset break progress

per frame:
  if lmbHeld && hit:
    if hit target changed → reset progress
    breakProgress += dt / BREAK_TIMES[blockType]
    if breakProgress >= 1:
      world.setBlock(hit, AIR)
      itemEntityManager.spawn(hit position, blockType)
      saveChunk(db, ...)
      reset
```

Break times per block type (no tool):

| Block                                                                         | Time (s)                  |
| ----------------------------------------------------------------------------- | ------------------------- |
| Grass / Dirt / Sand / Red Sand / Gravel / Snow Grass / Podzol                 | 0.75                      |
| Leaves (all) / Birch / Spruce                                                 | 0.40                      |
| Cactus                                                                        | 0.50                      |
| Glass                                                                         | 0.45                      |
| Sandstone                                                                     | 1.25                      |
| Wood (all) / Stone / Cobblestone / Oak Planks / Stone Bricks / Crafting Table | 1.50                      |
| Coal Ore                                                                      | 2.25                      |
| Iron Ore                                                                      | 3.00                      |
| Water                                                                         | 0 (instant)               |
| Bedrock                                                                       | Infinity (indestructible) |

### Tool Efficiency

Holding the right tool divides the break time by a multiplier:

| Tool           | Effective on                                                            | Multiplier |
| -------------- | ----------------------------------------------------------------------- | ---------- |
| Wooden Pickaxe | Stone, Cobblestone, Gravel, Coal Ore, Iron Ore, Sandstone, Stone Bricks | ÷ 2        |
| Stone Pickaxe  | (same)                                                                  | ÷ 4        |
| Wooden Axe     | Oak Wood, Birch Wood, Spruce Wood, Oak Planks, Crafting Table           | ÷ 2        |
| Stone Axe      | (same)                                                                  | ÷ 4        |
| Wooden Sword   | Leaves (all), Tall Grass, Rose, Dandelion, Fern, Poppy, Cactus          | ÷ 1.5      |
| Stone Sword    | (same)                                                                  | ÷ 2        |

Using an incorrect tool (e.g. pickaxe on wood) gives no bonus — the base break time applies.
Instant-break and indestructible blocks ignore tool bonuses entirely.

The break progress bar in the HUD (`#break-bar-fill`) and the dark overlay on the targeted block both reflect the current progress.

### Block Placement (Right Mouse Button)

Right-clicking fires a single raycast. The face normal of the hit is added to the block position to get the placement position:

```
px = hit.x + hit.nx
py = hit.y + hit.ny
pz = hit.z + hit.nz
```

Placement is cancelled if the resulting position overlaps the player AABB (prevents the player from trapping themselves). The selected block type is read from the hotbar.

If the targeted block is a **Crafting Table**, right-click opens the 3×3 crafting UI instead of placing a block.

Tool items (Stick, Pickaxe, Axe, Sword) cannot be placed in the world — right-clicking while holding one has no effect.

---

## Item Entities (`src/engine/itemEntity.ts`)

When a block is broken, `ItemEntityManager.spawn()` creates a small item entity at the block's position.

### Physics

Each item is given a random horizontal kick and an upward velocity on spawn:

```
angle = random() * 2π
speed = 2.0 + random() * 2.0
vel   = (cos(angle)*speed, 4.0 + random()*2.0, sin(angle)*speed)
```

Gravity (18 m/s²) is applied each frame. A simple ground check stops the item when `vel.y < 0` and the block directly below is solid — the item then bobs in place.

### Bobbing & Rotation

Once landed, the item oscillates vertically:

```
y = landY + sin(bobPhase) * 0.08
bobPhase += π * dt
```

All items rotate continuously on the Y axis at 1.8 rad/s.

### Pickup

| Constant         | Value                                         |
| ---------------- | --------------------------------------------- |
| Pickup delay     | 0.5 s (can't pick up immediately after spawn) |
| Attract distance | 2.5 blocks                                    |
| Pickup distance  | 0.7 blocks                                    |
| Attract speed    | 8.0 m/s (scales with proximity)               |
| Despawn time     | 300 s (5 minutes)                             |

When the player is within the attract distance, the item flies toward the player's torso. On reaching the pickup distance, `onPickup(type)` is called — if the inventory accepts it (not full), the item entity is removed.

### Rendering

Items use a `THREE.BoxGeometry` (solid blocks) or `THREE.PlaneGeometry` (cross-sprite plants). The material is a `MeshBasicMaterial` with the block's PNG texture, `alphaTest: 0.1`, and `DoubleSide` for sprites. Textures are cached per `BlockType`.

---

## Inventory (`src/ui/inventory.ts`)

Press **`E`** to open the inventory. The pointer lock is released.

### Layout

- **27-slot storage grid** — drag items with left-click (pick up / put down / swap)
- **9-slot hotbar** — mirrors the in-game hotbar; changes here reflect immediately
- **2×2 crafting grid** with output slot — personal crafting, no Crafting Table required
- **3D player preview** — animated Steve model rendered with a dedicated `WebGLRenderer` on a `<canvas>`; slow Y rotation + idle arm swing

Items are represented as isometric cube icons (rendered to a 32×32 canvas) for solid blocks, or as flat PNG sprites for plants and tools.

### Item Cursor

Clicking a non-empty slot picks up its item onto the cursor. The cursor icon follows the mouse. Clicking another slot puts the item down (or swaps). Clicking the backdrop returns the cursor item to storage.

### Closing

Pressing `E` or `Esc` closes the inventory. Any items left in the crafting grid are returned to storage automatically. The pointer is re-locked (unless `Esc` was used, which goes to the pause menu instead).

---

## Crafting (`src/engine/craftingRecipes.ts`)

Two recipe grids are supported:

| Grid | Size    | Where                                      |
| ---- | ------- | ------------------------------------------ |
| 2×2  | 4 slots | Inventory crafting section                 |
| 3×3  | 9 slots | Crafting Table block (right-click to open) |

### Recipe Types

**Shaped** — inputs must match a specific pattern in the grid (position matters).

**Shapeless** — only the set of ingredients matters, not their positions.

### 2×2 Recipes

| Output         | Inputs                 | Type         |
| -------------- | ---------------------- | ------------ |
| Oak Planks     | Any wood log           | Shapeless    |
| Stick          | 2× Oak Planks (column) | Shaped       |
| Glass          | Sand                   | Shapeless    |
| Sandstone      | 4× Sand                | Shaped (2×2) |
| Stone Bricks   | 4× Stone               | Shaped (2×2) |
| Stone          | 4× Cobblestone         | Shaped (2×2) |
| Crafting Table | 4× Oak Planks          | Shaped (2×2) |

### 3×3 Recipes (Crafting Table only)

| Output         | Pattern                         |
| -------------- | ------------------------------- |
| Wooden Pickaxe | `PPP / _S_ / _S_`               |
| Wooden Axe     | `PP_ / PS_ / _S_` (or mirrored) |
| Wooden Sword   | `_P_ / _P_ / _S_`               |
| Stone Pickaxe  | `WWW / _S_ / _S_`               |
| Stone Axe      | `WW_ / WS_ / _S_` (or mirrored) |
| Stone Sword    | `_W_ / _W_ / _S_`               |
| Stick          | 2× Oak Planks (shapeless)       |

`P` = Oak Planks, `S` = Stick, `W` = Stone, `_` = empty.

### Crafting Table UI (`src/ui/craftingTable.ts`)

Right-clicking a placed Crafting Table block opens the 3×3 crafting screen. The grid works the same as the inventory crafting grid: click to pick up / put down items, click the output slot to take the result (consuming all grid inputs). Closing the screen (Esc or E) returns any grid items to the inventory.

---

## Hotbar (`src/ui/hotbar.ts`)

The hotbar has **9 slots** backed by the `Inventory` class. Slots can hold any block or tool item.

### Input Bindings

```ts
keydown: Digit1–Digit9 → select slot 0–8
wheel:   deltaY > 0 → next slot (wraps), deltaY < 0 → previous
```

Slot selection uses modular arithmetic: `((index % 9) + 9) % 9` correctly wraps both positive and negative values.

### Block Name Tooltip

When a slot is selected, the block/item name appears in `#block-name` for **2.0 seconds**, then fades out. The timer counts down in `hotbar.tick(dt)`, called once per frame.

---

## Menu (`src/ui/menu.ts`)

The menu is a simple state machine over HTML screen elements:

```
main → create-world → playing
     ↘ settings ↙
             playing → (ESC) → paused → main
                                      ↘ settings
```

### States

| State          | Screen element         | Description                              |
| -------------- | ---------------------- | ---------------------------------------- |
| `main`         | `#screen-main`         | Title screen with play / settings / quit |
| `create-world` | `#screen-create-world` | Seed, world name, render distance, FOV   |
| `settings`     | `#screen-settings`     | Sensitivity, FOV, UI scale               |
| `paused`       | `#screen-paused`       | Resume, settings, quit to menu           |
| `playing`      | `#screen-hud`          | In-game HUD only                         |
| `quit`         | `#screen-quit`         | Quit confirmation                        |

The panorama background (`#panorama`) is hidden during `playing` and `paused` states and shown on all menu screens.

### Settings

| Setting           | Element ID                  | Default                 |
| ----------------- | --------------------------- | ----------------------- |
| World seed        | `#setting-seed`             | Random (blank = random) |
| World name        | `#setting-world-name`       | "Mon monde"             |
| Render distance   | `#setting-dist`             | 4 chunks                |
| Field of view     | `#setting-fov`              | 75°                     |
| Mouse sensitivity | `#setting-sens`             | 100%                    |
| UI scale          | `.mc-scale-btn[data-scale]` | 100%                    |

UI scale sets a `--scale` CSS custom property on `<html>`, allowing all HUD elements to scale uniformly.

### Splash Texts

The main menu shows a random splash text from a pool of 15 messages (mostly in French). A new one is selected each time the main screen is shown.

---

## HUD (`src/main.ts`)

The HUD updates every frame while the game is running:

| Element           | Content                                   |
| ----------------- | ----------------------------------------- |
| `#hud-pos`        | `pos X.x, Y.y, Z.z` (one decimal place)   |
| `#hud-chunk`      | `chunk cx, cz`                            |
| `#hud-chunks`     | `loaded N / pending M`                    |
| `#hud-fps`        | `fps N` (averaged over 0.5 s)             |
| `#break-bar-fill` | Width `0%`–`100%` matching break progress |

FPS is computed as a rolling average over the last 0.5 seconds to avoid jitter.

The game loop delta time is capped at 50 ms (`dt = min(rawDt, 0.05)`) to prevent physics explosions after tab switches or long frames.
