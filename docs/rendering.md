# Rendering

The rendering pipeline converts voxel data into Three.js geometry. There are four stages: meshing, atlas loading, shader setup, and the per-frame render loop.

---

## Greedy Mesher (`src/engine/mesher.ts`)

The greedy mesher implements the algorithm by Mikola Lysenko, extended with neighbour-chunk boundary lookup.

### Why Greedy Meshing?

A naive approach emits 2 triangles per visible face. For a flat 16×16 chunk surface that is 512 triangles. Greedy meshing merges adjacent coplanar faces of the same type into the largest possible quad, reducing a flat surface to 2 triangles total.

### Algorithm

For each of the 3 world axes (X, Y, Z):

1. Sweep every slice perpendicular to that axis
2. Build a 2D mask of visible face types (+type = front face, -type = back face, 0 = hidden)
3. Scan the mask for rectangles — extend width as far as the face type matches, then extend height
4. Emit a quad for each rectangle and clear the merged area from the mask

```
Axis d=0 (X): slices are YZ planes, u=Y, v=Z
Axis d=1 (Y): slices are XZ planes, u=Z, v=X
Axis d=2 (Z): slices are XY planes, u=X, v=Y
```

### Neighbour Lookup

The mesher receives a `ChunkNeighbors` struct with the four adjacent chunks (`+X`, `-X`, `+Z`, `-Z`). Face visibility at chunk boundaries is computed by querying the neighbour:

```ts
if (x < 0) return neighbors.nx?.getBlock(CHUNK_WIDTH + x, y, z) ?? AIR;
if (x >= CHUNK_WIDTH) return neighbors.px?.getBlock(x - CHUNK_WIDTH, y, z) ?? AIR;
```

When a neighbour is absent (not yet loaded), its blocks are treated as AIR — meaning border faces are shown until the neighbour loads.

### Face Visibility Rules

```ts
function shouldRender(a: number, b: number): boolean {
  if (a === AIR) return false; // nothing to draw
  if (b === AIR) return true; // exposed to air
  if (b === WATER && a !== WATER) return true; // visible through water
  return false; // occluded
}
```

### Output: MeshData

```ts
interface MeshData {
  positions: Float32Array; // 3 floats per vertex (local chunk space)
  normals: Float32Array; // 3 floats per vertex
  colors: Float32Array; // 3 floats per vertex (grayscale light multiplier)
  uvs: Float32Array; // 2 floats per vertex (tile-space, see below)
  tiles: Float32Array; // 1 float per vertex (atlas tile index 0–15)
  indices: Uint32Array;
}
```

### Directional Shading

Lighting is baked into vertex colours as a grayscale multiplier — no scene lights are needed:

| Face direction | Multiplier |
| -------------- | ---------- |
| Top (Y+)       | 1.00       |
| Bottom (Y−)    | 0.55       |
| X sides        | 0.75       |
| Z sides        | 0.85       |

### UV Layout

UVs are in **tile-space**: for a merged quad of width `w` and height `h` blocks, the UVs span `[0..w]` × `[0..h]`. The fragment shader calls `fract()` to tile the texture once per block.

An inset of `E = 0.01` is applied on every edge to prevent `NearestFilter` sampling across atlas-tile boundaries at integer UV coordinates.

The UV winding is axis-dependent to keep the grass cap at the top of every side face:

```
d=0 (X face): u=Z, v=Y (inverted) → cap at top
  v0: (E,     w-E)   → bottom
  v1: (E,     E  )   → top
  v2: (h-E,   E  )   → top
  v3: (h-E,   w-E)   → bottom

d=2 (Z face): u=X, v=Y (inverted) → cap at top
  v0: (E,     h-E)   → bottom
  v1: (w-E,   h-E)   → bottom
  v2: (w-E,   E  )   → top
  v3: (E,     E  )   → top

d=1 (Y face): standard — symmetric top/bottom textures
  v0: (E,     E  )
  v1: (w-E,   E  )
  v2: (w-E,   h-E)
  v3: (E,     h-E)
```

---

## Texture Atlas (`src/render/textureAtlas.ts`)

All block textures are packed into a single 64×64 `CanvasTexture` — a 4×4 grid of 16×16 tiles.

### Tile Index Map

| Index | Name          | Block face                                        |
| ----- | ------------- | ------------------------------------------------- |
| 0     | `grass_top`   | Grass — top                                       |
| 1     | `grass_side`  | Grass — sides                                     |
| 2     | `dirt`        | Dirt (all faces); Grass bottom; Snow Grass bottom |
| 3     | `stone`       | Stone                                             |
| 4     | `sand`        | Sand                                              |
| 5     | `water`       | Water                                             |
| 6     | `wood_top`    | Wood — top/bottom                                 |
| 7     | `wood_side`   | Wood — sides                                      |
| 8     | `leaves`      | Leaves                                            |
| 9     | `bedrock`     | Bedrock                                           |
| 10    | `cobblestone` | Cobblestone                                       |
| 11    | `gravel`      | Gravel                                            |
| 12    | `coal_ore`    | Coal Ore                                          |
| 13    | `iron_ore`    | Iron Ore                                          |
| 14    | `snow_top`    | Snow Grass — top                                  |
| 15    | `snow_side`   | Snow Grass — sides                                |

### Atlas Layout

```
col:  0           1           2           3
row 0: grass_top  | grass_side | dirt       | stone
row 1: sand       | water      | wood_top   | wood_side
row 2: leaves     | bedrock    | cobblestone| gravel
row 3: coal_ore   | iron_ore   | snow_top   | snow_side
```

### Loading

Each tile is loaded as an `<img>` element pointing to `${PACK_ROOT}/${path}`, where `PACK_ROOT` is `/assets/textures/pixel-perfection` (`src/render/textureSources.ts`) and each source is an individual 16×16 PNG. Tiles are drawn onto a 2D canvas at `(col * 16, row * 16)`. The atlas is built once at startup via `Promise.all`:

```ts
export async function buildTextureAtlas(): Promise<THREE.CanvasTexture>;
```

Key texture settings:

- `magFilter = NearestFilter` — pixel-art sharpness, no blurring
- `minFilter = NearestFilter`
- `generateMipmaps = false`
- `flipY = false` — canvas Y=0 → UV v=0 (top of atlas)

---

## Renderer (`src/render/renderer.ts`)

### Scene Setup

- Background / clear colour: `0x87ceeb` (sky blue)
- Fog: `THREE.Fog(0x87ceeb, 60, 130)` — linear from 60 to 130 world units

### Shared ShaderMaterial

All chunk meshes share one `THREE.ShaderMaterial` instance. This minimises GPU state changes — the shader and atlas texture are bound once per frame regardless of chunk count.

Uniforms:

```ts
{
  uAtlas: {
    value: atlas;
  }
}
```

Flags: `fog: true` (injects Three.js fog uniforms), `side: THREE.FrontSide`.

### Vertex Shader

```glsl
attribute vec3 position;
attribute vec3 color;    // grayscale light multiplier from mesher
attribute vec2 uv;       // tile-space UV
attribute float tile;    // atlas tile index 0–15

varying vec2  vUv;
varying float vTile;
varying vec3  vColor;

#include <fog_pars_vertex>

void main() {
  vUv    = uv;
  vTile  = tile;
  vColor = color;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  #include <fog_vertex>
  gl_Position = projectionMatrix * mvPosition;
}
```

### Fragment Shader

```glsl
uniform sampler2D uAtlas;
varying vec2  vUv;
varying float vTile;
varying vec3  vColor;

#include <fog_pars_fragment>

void main() {
  float t     = floor(vTile + 0.5);
  float col   = mod(t, 4.0);
  float row   = floor(t / 4.0);
  vec2 offset = vec2(col, row) / 4.0;

  vec2 atlasUv  = fract(vUv) / 4.0 + offset;
  vec4 texColor = texture2D(uAtlas, atlasUv);
  gl_FragColor  = vec4(texColor.rgb * vColor, texColor.a);

  #include <fog_fragment>
}
```

`fract(vUv)` tiles the texture once per block unit. Dividing by 4 maps to atlas-tile space. Adding `offset` selects the correct tile column/row.

### Per-Frame Render Loop

```
renderer.render(camera)
  ├── update frustum from camera matrices
  ├── rebuild up to 4 dirty chunks visible in frustum (priority 1)
  ├── rebuild up to 2 dirty chunks outside frustum   (priority 2)
  └── gl.render(scene, camera)
```

Rebuilding is capped per frame to avoid stalls. Frustum-visible chunks are prioritised so the player always sees their immediate surroundings first.

### DDA Raycaster

Block targeting uses a DDA (Digital Differential Analyzer) traversal:

```ts
raycast(origin, dir, maxDist = 6): RaycastHit | null
```

Each step advances to the nearest voxel boundary along the ray. The first non-AIR block encountered is returned with its integer position and face normal. The face normal is used by block placement to determine which adjacent block to fill.

### Block Highlight

Two overlapping `BoxGeometry` objects track the targeted block:

- **Wireframe** (`highlight`) — colour interpolates white → orange → red as break progresses
- **Dark overlay** (`breakOverlay`) — transparent black mesh, opacity = `breakProgress * 0.5`

Both are set via `renderer.setHighlight(hit, progress)`.

---

## Block Face → Tile Mapping (`getTile`)

```ts
function getTile(type: BlockType, d: number, backFace: boolean): number;
```

| Block       | Top (d=1, front) | Bottom (d=1, back) | Sides          |
| ----------- | ---------------- | ------------------ | -------------- |
| Grass       | 0 (grass_top)    | 2 (dirt)           | 1 (grass_side) |
| Dirt        | 2                | 2                  | 2              |
| Stone       | 3                | 3                  | 3              |
| Sand        | 4                | 4                  | 4              |
| Water       | 5                | 5                  | 5              |
| Wood        | 6 (wood_top)     | 6                  | 7 (wood_side)  |
| Leaves      | 8                | 8                  | 8              |
| Bedrock     | 9                | 9                  | 9              |
| Cobblestone | 10               | 10                 | 10             |
| Gravel      | 11               | 11                 | 11             |
| Coal Ore    | 12               | 12                 | 12             |
| Iron Ore    | 13               | 13                 | 13             |
| Snow Grass  | 14 (snow_top)    | 2 (dirt)           | 15 (snow_side) |
