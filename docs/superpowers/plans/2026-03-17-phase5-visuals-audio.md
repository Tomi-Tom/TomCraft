# Phase 5: Visual & Audio Improvements — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve water rendering, add BFS block light propagation with smooth lighting, enhance the audio system with ambient music, biome sounds, and surface footsteps.

**Architecture:** Water gets a dedicated shader with ripples and depth tinting. Block lighting transitions from 32 pooled point lights to per-block BFS propagation baked into vertex data at mesh time. Audio adds procedural ambient tracks and biome-aware environment sounds.

**Tech Stack:** TypeScript 5.6, Three.js r170, GLSL, Web Audio API, Vitest 2.0

**Spec:** `docs/superpowers/specs/2026-03-17-grand-improvement-plan-design.md` (Phase 5)

**Note:** Per-vertex AO already exists in the mesher (computed in meshBuffers.ts, used in terrain.frag.glsl). The spec's SSAO alternative is deferred — the existing vertex AO is the classic Minecraft look and performs well.

---

## File Structure

**New files:**

- `src/world/lighting/lightMap.ts` — BFS light propagation per chunk
- `src/world/lighting/lightUtils.ts` — Light source definitions, helpers
- `src/tests/world/lightMap.test.ts` — Light propagation tests
- `src/render/shaders/water.vert.glsl` — Water vertex shader
- `src/render/shaders/water.frag.glsl` — Water fragment shader
- `src/render/shaders/waterMaterial.ts` — Water shader material
- `src/audio/ambientMusic.ts` — Procedural ambient music generator
- `src/audio/biomeAmbience.ts` — Biome-specific environment sounds
- `src/audio/surfaceFootsteps.ts` — Surface-aware footstep sounds
- `src/tests/world/lighting.test.ts` — BFS lighting tests

**Modified files:**

- `src/world/meshing/greedyMesher.ts` — Sample light map for per-vertex light values
- `src/world/meshing/meshBuffers.ts` — Add light attribute to vertex data
- `src/render/chunkMeshManager.ts` — Pass light data to geometry
- `src/render/shaders/terrain.frag.glsl` — Use per-vertex light instead of point lights
- `src/render/shaders/terrainMaterial.ts` — Add water material creation
- `src/render/gameRenderer.ts` — Underwater effect detection
- `src/audio/soundSystem.ts` — Integrate new audio features
- `src/ui/settingsManager.ts` — Add AO/lighting quality toggle

---

## Chunk 1: Water Shader Enhancement

### Task 1: Dedicated water shader

**Files:**

- Create: `src/render/shaders/water.vert.glsl`
- Create: `src/render/shaders/water.frag.glsl`
- Create: `src/render/shaders/waterMaterial.ts`
- Modify: `src/render/chunkMeshManager.ts`

- [ ] **Step 1: Read current water rendering**

Read `src/render/shaders/terrain.frag.glsl` (lines 100-120 for water section), `terrainMaterial.ts` (water material creation), and `chunkMeshManager.ts` (water mesh handling).

Currently water uses the same terrain shader with `depthWrite: false` and UV scrolling.

- [ ] **Step 2: Create water vertex shader**

Similar to terrain vertex shader but adds:

- World position output for depth calculation
- Vertex displacement (gentle wave animation using sin/cos with uTime)

- [ ] **Step 3: Create water fragment shader**

New dedicated water shader with:

- **Animated ripples:** Multi-layer UV distortion using sin waves at different frequencies
- **Depth-based tinting:** Darker blue as water gets deeper (use world Y position)
- **Basic sky reflection:** Use view direction to sample a simple gradient (not environment map — too expensive)
- **Edge foam:** Brighter near solid block boundaries
- **Alpha:** 0.6 base, varies with depth (shallower = more transparent)
- Keep fog, daylight, and AO from terrain shader

- [ ] **Step 4: Create waterMaterial.ts**

Create a separate `THREE.ShaderMaterial` for water with the new shaders. Add uniforms: `uTime`, `uDaylight`, `uFogColor`, `uFogNear`, `uFogFar`, `uAtlas`.

- [ ] **Step 5: Update chunkMeshManager.ts**

Use the new water material instead of the terrain material for water meshes.

- [ ] **Step 6: Run tests and manual check**

Run: `npx vitest run`
Manual: verify water looks better — ripples, depth tint, transparency.

- [ ] **Step 7: Commit**

```
feat: add dedicated water shader with ripples, depth tint, and reflection
```

---

### Task 2: Underwater effect

**Files:**

- Modify: `src/render/gameRenderer.ts`
- Modify: `src/render/shaders/terrain.frag.glsl` (or create overlay)

- [ ] **Step 1: Detect underwater camera**

In `gameRenderer.ts`, check if the camera Y position is below a water block:

```typescript
const camBlock = getWorldBlock(cm, Math.floor(camX), Math.floor(camY), Math.floor(camZ));
const isUnderwater = isWater(camBlock);
```

- [ ] **Step 2: Apply underwater effects when submerged**

When underwater:

- Set fog near/far to very close values (e.g., near=0, far=16) for dense blue fog
- Tint fog color to deep blue `(0.05, 0.1, 0.3)`
- Optionally add a blue overlay div (simpler than shader modification)

When surfacing, restore normal fog values.

- [ ] **Step 3: Run tests and manual check**

- [ ] **Step 4: Commit**

```
feat: add underwater fog and tint effect
```

---

## Chunk 2: BFS Block Light Propagation (TDD)

This is the most complex task — it replaces the 32 point-light pool with per-block light levels baked into vertices.

### Task 3: Light propagation tests

**Create:** `src/tests/world/lighting.test.ts`

```typescript
describe('BFS Light Propagation', () => {
  it('torch emits light level 14 at placement');
  it('light decrements by 1 per block');
  it('light does not pass through solid blocks');
  it('light passes through transparent blocks');
  it('removing torch clears light in affected area');
  it('multiple light sources combine (max wins)');
  it('sunlight fills from top of chunk down');
  it('light map is deterministic');
});
```

### Task 4: Light propagation engine

**Create:** `src/world/lighting/lightMap.ts`
**Create:** `src/world/lighting/lightUtils.ts`

**lightUtils.ts:**

```typescript
export function getLightEmission(block: BlockType): number;
// Returns light level: torch=14, lantern=15, lava=15, redstone_lamp_on=15, furnace_lit=13, etc.
// 0 for non-emitting blocks

export function isLightBlocker(block: BlockType): boolean;
// Returns true for solid, non-transparent blocks
```

**lightMap.ts — BFS propagation:**

Each chunk stores a `lightLevel: Uint8Array` (CHUNK_VOLUME entries, 0-15 per block).

```typescript
export function propagateLight(chunk: Chunk, neighbors: NeighborChunks): void;
```

Algorithm:

1. Initialize all light levels to 0
2. **Sunlight pass:** From top of chunk downward, set light=15 for air blocks with sky access. Decrement by 1 when passing through transparent blocks.
3. **Block light pass:** Find all light-emitting blocks in chunk. BFS from each source, decrementing by 1 per step. `max(existing, new)` at each position.
4. **Neighbor bleed:** Check neighbor chunk edge light values, propagate into this chunk if brighter.
5. Store result in `chunk.lightLevel` array.

When a block changes (placed/broken), re-propagate affected chunks.

- [ ] **Step 1:** Write tests
- [ ] **Step 2:** Implement lightUtils.ts
- [ ] **Step 3:** Implement lightMap.ts with BFS
- [ ] **Step 4:** Run tests, verify pass
- [ ] **Step 5:** Commit: `test: add BFS light propagation tests` then `feat: implement BFS block light propagation`

---

### Task 5: Integrate light map into mesher

**Files:**

- Modify: `src/world/meshing/meshBuffers.ts` — sample light map per vertex
- Modify: `src/world/meshing/greedyMesher.ts` — pass light data through
- Modify: `src/render/chunkMeshManager.ts` — add light attribute to geometry

- [ ] **Step 1: Read meshBuffers.ts**

Understand how vertices are emitted and how AO is currently computed. The light value needs to be added as a new vertex attribute similar to AO.

- [ ] **Step 2: Add light sampling to vertex emission**

For each vertex, sample the light level from the chunk's lightLevel array. Average the 4 corners of each face for smooth lighting (similar to how AO works):

```typescript
// For each face vertex, sample light at adjacent blocks and average
const light = averageLightAt(chunk, x, y, z, face);
// Normalize to 0-1: light / 15
lightBuf[vertIdx] = light / 15;
```

- [ ] **Step 3: Add light buffer to RawGeometry**

Add `light: Float32Array` to the `RawGeometry` interface. Pass through greedy mesher.

- [ ] **Step 4: Add light attribute to geometry in chunkMeshManager**

```typescript
geo.setAttribute('light', new THREE.BufferAttribute(data.light, 1));
```

- [ ] **Step 5: Run tests**

- [ ] **Step 6: Commit**

```
feat: integrate light map into mesh vertex data
```

---

### Task 6: Update terrain shader to use per-vertex light

**Files:**

- Modify: `src/render/shaders/terrain.vert.glsl` — pass light varying
- Modify: `src/render/shaders/terrain.frag.glsl` — use per-vertex light instead of point lights

- [ ] **Step 1: Add light attribute to vertex shader**

```glsl
attribute float light;
varying float vLight;
// In main():
vLight = light;
```

- [ ] **Step 2: Replace point light loop with per-vertex light**

In the fragment shader, replace the `NUM_POINT_LIGHTS` loop (lines 64-80) with:

```glsl
float blockLight = vLight;
// Combine with daylight
float totalLight = max(dayNight, blockLight);
```

Keep the old point light code commented out for now (easy rollback). The per-vertex light is smoother and more performant.

- [ ] **Step 3: Keep old system as fallback**

Don't remove `blockLights.ts` yet — keep it disabled. If the new system works, remove in a follow-up.

- [ ] **Step 4: Run tests and manual check**

Manual: place torches in dark area, verify smooth light gradient around them.

- [ ] **Step 5: Commit**

```
feat: use per-vertex block light in terrain shader (replaces point light pool)
```

---

### Task 7: Trigger light recalculation on block change

**Files:**

- Modify: `src/world/blockEvents.ts`

- [ ] **Step 1: When a block is placed/broken, re-propagate light**

In the block event handlers, after the block change:

- If the block was a light source OR the change affects light propagation → recalculate light for affected chunk + neighbors
- Then trigger remesh (which will pick up the new light values)

- [ ] **Step 2: Run tests**

- [ ] **Step 3: Commit**

```
feat: trigger light recalculation on block changes
```

---

## Chunk 3: Audio Enrichment

### Task 8: Surface-aware footstep sounds

**Files:**

- Create: `src/audio/surfaceFootsteps.ts`
- Modify: `src/audio/soundSystem.ts`

- [ ] **Step 1: Read soundSystem.ts footstep handling**

Currently uses generic footstep sounds. Need to detect block under player feet and play matching material sound.

- [ ] **Step 2: Implement surface detection**

```typescript
export function getSurfaceMaterial(chunks: ChunkManager, x: number, y: number, z: number): string {
  const block = getWorldBlock(chunks, Math.floor(x), Math.floor(y) - 1, Math.floor(z));
  // Map block type to material: grass, stone, wood, sand, snow, gravel
  if (block === BlockType.GRASS || block === BlockType.DIRT) return 'grass';
  if (block === BlockType.STONE || block === BlockType.COBBLESTONE) return 'stone';
  if (block === BlockType.PLANKS_OAK || ...) return 'wood';
  if (block === BlockType.SAND) return 'sand';
  if (block === BlockType.SNOW_GRASS) return 'snow';
  if (block === BlockType.GRAVEL) return 'gravel';
  return 'stone'; // default
}
```

- [ ] **Step 3: Update footstep playback to use detected material**

In soundSystem.ts, replace the current generic footstep with surface-specific sounds using `stepPaths(material)` from soundMappings.ts (already has per-material step sounds).

- [ ] **Step 4: Run tests**

- [ ] **Step 5: Commit**

```
feat: add surface-aware footstep sounds
```

---

### Task 9: Biome ambient sounds

**Create:** `src/audio/biomeAmbience.ts`
**Modify:** `src/audio/soundSystem.ts`

- [ ] **Step 1: Create biome sound definitions**

Map biomes to ambient sound profiles:

- Forest/Birch: bird chirps every 8-15s
- Mountain: wind gusts every 10-20s
- Desert: sand whispers every 15-25s
- Snow: howling wind every 12-20s
- Plains: crickets at night, birds at day
- Swamp: frogs every 5-10s

Use procedural sound generation for these:

- Bird chirp: high-frequency tone (2000-4000 Hz), short (0.1-0.3s), pitch variation
- Wind: filtered noise (200-800 Hz), longer (1-3s)
- Cricket: rapid high-frequency pulses (4000-6000 Hz)

- [ ] **Step 2: Implement biome ambience system**

```typescript
export function updateBiomeAmbience(dt: number, biome: string, isNight: boolean): void;
```

Check timer, play ambient sound when timer expires, reset with random interval.

- [ ] **Step 3: Wire into soundSystem update loop**

- [ ] **Step 4: Commit**

```
feat: add biome-specific ambient sounds
```

---

### Task 10: Ambient music system

**Create:** `src/audio/ambientMusic.ts`
**Modify:** `src/audio/soundSystem.ts`

- [ ] **Step 1: Create procedural ambient music**

Use Web Audio oscillators to generate calm background music:

- Low drone (60-120 Hz sine wave, very low volume)
- Slow melody (pentatonic scale notes, random selection, 2-4s per note)
- Triggered randomly with 3-8 minute pauses
- Each track lasts 30-90 seconds
- Fade in/out over 3 seconds

```typescript
export function startAmbientMusic(): void;
export function stopAmbientMusic(): void;
export function updateAmbientMusic(dt: number): void;
```

- [ ] **Step 2: Respect musicVolume setting**

Read `settings.musicVolume` and apply to music gain node.

- [ ] **Step 3: Wire into soundSystem**

- [ ] **Step 4: Commit**

```
feat: add procedural ambient music system
```

---

### Task 11: Mob ambient sounds

**Modify:** `src/audio/soundMappings.ts`
**Modify:** `src/audio/soundSystem.ts`

- [ ] **Step 1: Check existing mob sounds**

Read soundMappings.ts — it already has idle/hurt sounds for several mobs. Verify coverage.

- [ ] **Step 2: Add missing mob sound definitions**

Ensure all mob families have idle, hurt, and death sounds. For missing mobs, add procedural sound definitions:

- Zombie: low groan (100-200 Hz noise, 0.5s)
- Skeleton: bone rattle (high clicks, 3000-5000 Hz)
- Spider: hiss (filtered noise, 1000-3000 Hz)
- Villager: "hmm" (200-400 Hz tone with vibrato)

- [ ] **Step 3: Verify distance attenuation works**

Mob sounds should be quieter at distance. The existing system uses distance-based volume — verify it works.

- [ ] **Step 4: Commit**

```
feat: add missing mob ambient sounds
```

---

## Chunk 4: Settings & Final Verification

### Task 12: Add AO/lighting settings toggle

**Modify:** `src/ui/settingsManager.ts`
**Modify:** `src/ui/settingsUI.ts`

- [ ] **Step 1: Add settings**

Add to settings:

- `smoothLighting: boolean` (default true) — enables per-vertex light interpolation
- `ambientOcclusion: boolean` (default true) — enables vertex AO

- [ ] **Step 2: Wire settings to shader**

Pass settings as uniforms to the terrain shader. When disabled, use flat shading.

- [ ] **Step 3: Commit**

```
feat: add AO and smooth lighting toggles to graphics settings
```

---

### Task 13: Final Phase 5 verification

- [ ] **Step 1:** Run `npx vitest run` — all tests pass
- [ ] **Step 2:** Run `npx eslint src` — no errors
- [ ] **Step 3:** Run `npx tsc --noEmit && npx vite build` — clean build
- [ ] **Step 4:** Manual test:
  1. Water: check ripples, depth tint, transparency
  2. Dive underwater: verify blue fog and tint
  3. Place torches in cave: verify smooth light gradient
  4. Break torch: light should disappear smoothly
  5. Walk on different surfaces: listen for correct footstep sounds
  6. Stand in forest biome: hear bird sounds
  7. Wait for ambient music to play
  8. Toggle AO/smooth lighting in settings
