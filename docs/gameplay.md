# Gameplay

---

## Player Physics (`src/render/controls.ts`)

The player is represented as an axis-aligned bounding box (AABB):

| Property | Value |
|---|---|
| Half-width | 0.3 m (total width = 0.6 m) |
| Height | 1.8 m |
| Eye height | 1.6 m above feet |
| Walk speed | 5.0 m/s |
| Gravity | 22.0 m/s² |
| Jump velocity | 7.5 m/s |

### Movement

Horizontal movement is computed from the keyboard state (WASD) and the current yaw angle:

```
fwd   = (-sin(yaw), 0, -cos(yaw))
right = ( cos(yaw), 0, -sin(yaw))
wish  = normalise(fwd*W + right*D + ...) * WALK_SPEED
```

Velocity is set directly each frame — there is no air-control friction, but the sweep will stop horizontal movement on collision.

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

## Block Interaction (`src/main.ts`)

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
      saveChunk(db, ...)
      reset
```

Break times per block type:

| Block | Time (seconds) |
|---|---|
| Grass | 0.75 |
| Dirt | 0.75 |
| Sand | 0.75 |
| Leaves | 0.40 |
| Wood | 1.50 |
| Stone | 1.50 |
| Water | 0 (instant) |
| Bedrock | Infinity (indestructible) |
| All others (Cobblestone, Gravel, Ores…) | 1.0 (default) |

The break progress bar in the HUD (`#break-bar-fill`) and the dark overlay on the targeted block both reflect the current progress.

### Block Placement (Right Mouse Button)

Right-clicking fires a single raycast. The face normal of the hit is added to the block position to get the placement position:

```
px = hit.x + hit.nx
py = hit.y + hit.ny
pz = hit.z + hit.nz
```

Placement is cancelled if the resulting position overlaps the player AABB (prevents the player from trapping themselves). The selected block type is read from the hotbar.

---

## Hotbar (`src/ui/hotbar.ts`)

The hotbar has **9 slots** corresponding to keyboard keys `1`–`9` and mouse wheel scroll.

### Slot Definitions

| Slot | Block | French name | Preview colour |
|---|---|---|---|
| 1 | Grass | Herbe | `#5a8a42` |
| 2 | Dirt | Terre | `#7a5c3c` |
| 3 | Stone | Pierre | `#888888` |
| 4 | Cobblestone | Pavés | `#6a6a6a` |
| 5 | Sand | Sable | `#d4c068` |
| 6 | Wood | Bois | `#8b5a2b` |
| 7 | Leaves | Feuilles | `#3d7a1e` |
| 8 | Snow Grass | Herbe enneigée | `#c8cce0` |
| 9 | Gravel | Gravier | `#787060` |

### Input Bindings

```ts
keydown: Digit1–Digit9 → select slot 0–8
wheel:   deltaY > 0 → next slot (wraps), deltaY < 0 → previous
```

Slot selection uses modular arithmetic: `((index % 9) + 9) % 9` correctly wraps both positive and negative values.

### Block Name Tooltip

When a slot is selected, the block name appears in `#block-name` for **2.0 seconds**, then fades out. The timer counts down in `hotbar.tick(dt)`, called once per frame.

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

| State | Screen element | Description |
|---|---|---|
| `main` | `#screen-main` | Title screen with play / settings / quit |
| `create-world` | `#screen-create-world` | Seed, world name, render distance, FOV |
| `settings` | `#screen-settings` | Sensitivity, FOV, UI scale |
| `paused` | `#screen-paused` | Resume, settings, quit to menu |
| `playing` | `#screen-hud` | In-game HUD only |
| `quit` | `#screen-quit` | Quit confirmation |

The panorama background (`#panorama`) is hidden during `playing` and `paused` states and shown on all menu screens.

### Settings

| Setting | Element ID | Default |
|---|---|---|
| World seed | `#setting-seed` | Random (blank = random) |
| World name | `#setting-world-name` | "Mon monde" |
| Render distance | `#setting-dist` | 4 chunks |
| Field of view | `#setting-fov` | 75° |
| Mouse sensitivity | `#setting-sens` | 100% |
| UI scale | `.mc-scale-btn[data-scale]` | 100% |

UI scale sets a `--scale` CSS custom property on `<html>`, allowing all HUD elements to scale uniformly.

### Splash Texts

The main menu shows a random splash text from a pool of 15 messages (mostly in French). A new one is selected each time the main screen is shown.

---

## HUD (`src/main.ts`)

The HUD updates every frame while the game is running:

| Element | Content |
|---|---|
| `#hud-pos` | `pos X.x, Y.y, Z.z` (one decimal place) |
| `#hud-chunk` | `chunk cx, cz` |
| `#hud-chunks` | `loaded N / pending M` |
| `#hud-fps` | `fps N` (averaged over 0.5 s) |
| `#break-bar-fill` | Width `0%`–`100%` matching break progress |

FPS is computed as a rolling average over the last 0.5 seconds to avoid jitter.

The game loop delta time is capped at 50 ms (`dt = min(rawDt, 0.05)`) to prevent physics explosions after tab switches or long frames.
