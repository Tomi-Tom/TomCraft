# Phase 3 — Performance moteur

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Doubler le FPS dans les zones denses (grottes, foules de mobs, vue lointaine) et diviser par 2 la consommation mémoire heap, sans dégrader le rendu visuel ni la stabilité.

**Architecture:** Trois axes : GPU (post-FX intelligents, occlusion, LOD, mipmap, instancing), CPU (pooling généralisé, dirty flags, BFS ring buffer, spatialHash sphérique), Storage (delta compression, transactions batchées). Tous les changements doivent être **bench-démontrés** avec mesures avant/après commitées dans `bench/results/`.

**Tech Stack:** Three.js 0.170 (instancing, RT), GLSL, IndexedDB, Vitest bench.

**Pré-requis :** Phases 0, 1, 2 mergées. `greedyMesher` vrai-greedy en place (Task 2.6). Render découplé du gameplay (Task 2.8).

---

## File Structure

| Axe             | Fichiers principaux                                                                                                                                                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **3.1 GPU**     | `src/render/postProcessing.ts`, `src/render/shaders/{ssao,bloom}.{vert,frag}.glsl` (new), `src/render/chunkLod.ts`, `src/render/occlusion.ts` (new), `src/render/textureAtlas.ts`, `src/render/systems/{mobRenderSystem,fallingBlockRenderer,itemDropRenderer}.ts` (instancing) |
| **3.2 CPU**     | `src/core/utils/pool.ts` (étendre), `src/render/vec3Pool.ts` (généraliser), `src/world/lighting/lightMap.ts` (ring buffer), `src/core/utils/spatialHash.ts:64`, `src/render/systems/mobRenderSystem.ts` (dirty flag), `src/world/blockUpdateScheduler.ts` (priority)            |
| **3.3 Storage** | `src/world/chunk/chunk.ts:67-89` (RLE), `src/world/storage/worldStorage.ts` (batched tx), `src/world/storage/chunkCodec.ts` (new)                                                                                                                                               |
| **Bench**       | `bench/`, `src/tests/perf/*.bench.ts`                                                                                                                                                                                                                                           |

---

# Axe 3.1 — GPU

## Task 3.1.1 — Bench infrastructure

**Files:**

- Create: `bench/runner.ts` (run all benches, output JSON to `bench/results/<sha>.json`)
- Modify: `package.json` (script `"perf": "tsx bench/runner.ts"`)

- [ ] **Step 1 : Setup `tsx` (devDep) si pas déjà.**
- [ ] **Step 2 : `bench/runner.ts`** : itère `*.bench.ts`, exécute, dump JSON `{name, ops/sec, mean, samples}`.
- [ ] **Step 3 : `pnpm perf` produit `bench/results/baseline.json`.**
- [ ] **Step 4 : Commit `chore(bench): add benchmark runner infrastructure`.**

## Task 3.1.2 — Bloom post-processing

**Files:**

- Create: `src/render/shaders/bloomThreshold.frag.glsl`, `src/render/shaders/bloomBlur.frag.glsl`, `src/render/shaders/bloomComposite.frag.glsl`
- Modify: `src/render/postProcessing.ts`

- [ ] **Step 1 : Pipeline 4 passes**
  1. **Bright pass** : extract `luminance > threshold` → mip0
  2. **Down-sample** ×3 (mip1, mip2, mip3) — half resolution chaque
  3. **Up-sample blur** : Gaussian 9-tap horizontal puis vertical, additif
  4. **Composite** : `final = scene + bloom * intensity`
- [ ] **Step 2 : Setup `WebGLRenderTarget` chain** dans `postProcessing.ts`.
- [ ] **Step 3 : Uniforms** : `uThreshold = 1.0`, `uIntensity = 0.5` (paramétrable via settings).
- [ ] **Step 4 : Settings UI** : ajouter slider Bloom (off/low/medium/high).
- [ ] **Step 5 : Smoke test** : torche dans une grotte → halo visible. Settings off → pas de halo, pas de coût.
- [ ] **Step 6 : Bench FPS avant/après.** Cible : ≤2ms/frame ajout.
- [ ] **Step 7 : Commit `feat(render): add bloom post-FX with intensity setting`.**

## Task 3.1.3 — SSAO (Screen-Space Ambient Occlusion)

**Files:**

- Create: `src/render/shaders/ssao.frag.glsl`, `src/render/shaders/ssaoBlur.frag.glsl`
- Modify: `src/render/postProcessing.ts`

- [ ] **Step 1 : Need depth+normal RT** : ajouter `MRT` (multi render target) au pass principal, output `gNormal` + `gDepth`.
- [ ] **Step 2 : SSAO shader** : Crytek SSAO 16-sample hemisphere kernel, attenuation par distance.
- [ ] **Step 3 : Bilateral blur 3x3** pour réduire bruit.
- [ ] **Step 4 : Composite multiplicatif** `colorOut = colorIn * (1 - ssaoFactor * intensity)`.
- [ ] **Step 5 : Settings : Off / Low (8 samples) / High (16).**
- [ ] **Step 6 : Bench coût ≤4ms/frame.**
- [ ] **Step 7 : Commit `feat(render): SSAO post-FX with quality setting`.**

## Task 3.1.4 — Occlusion culling chunks

**Files:**

- Create: `src/render/occlusion.ts`
- Modify: `src/render/chunkMeshManager.ts`

- [ ] **Step 1 : Stratégie : Hi-Z occlusion (simple)**
  - Render scene → mip-chain depth buffer (4 mips suffisent).
  - Pour chaque chunk visible (frustum), tester si bbox AABB est plus loin que la profondeur Hi-Z correspondante au niveau de mip qui couvre la bbox.
- [ ] **Step 2 : Implémentation simplifiée** : utiliser `THREE.Box3` reprojeté en NDC, sample mip approprié, skip render si occluded.
- [ ] **Step 3 : Limite : 1 frame de latence** (utiliser depth buffer N-1). Acceptable Minecraft-like.
- [ ] **Step 4 : Bench cave dense** : 64 chunks chargés, ~50% occluded → -30% draw calls.
- [ ] **Step 5 : Toggle setting `occlusionCulling: boolean`.**
- [ ] **Step 6 : Commit `perf(render): Hi-Z occlusion culling for chunks`.**

## Task 3.1.5 — LOD chunks scalable

**Files:** `src/render/chunkLod.ts`

- [ ] **Step 1 : Actuel** : binaire (LOD0 / LOD1 à 4 chunks).
- [ ] **Step 2 : Étendre 4 niveaux** : `[0..2] LOD0`, `[3..6] LOD1`, `[7..12] LOD2`, `[13+] LOD3` (en distance chunks).
- [ ] **Step 3 : `lodMesher.ts`** déjà existe pour LOD1, étendre `factor: 2 | 4 | 8` (subsample blocks).
- [ ] **Step 4 : Smooth transition** : crossfade alpha sur 1 chunk de marge.
- [ ] **Step 5 : Bench vue lointaine 32 chunks render distance.**
- [ ] **Step 6 : Commit `perf(render): 4-level chunk LOD scaling`.**

## Task 3.1.6 — Texture mipmap

**Files:** `src/render/textureAtlas.ts:238`

- [ ] **Step 1 : `generateMipmaps = true`, `minFilter = NearestMipmapLinearFilter`** (préserve pixel-art tout en réduisant aliasing distance).
- [ ] **Step 2 : Padding atlas** : ajouter 2px de padding par tuile pour éviter bleeding entre mips. Adapter `getFaceTextureIndex` UV ranges.
- [ ] **Step 3 : Smoke test : pas de bleeding visible aux frontières de tuile.**
- [ ] **Step 4 : Commit `perf(render): mipmap atlas with padding`.**

## Task 3.1.7 — Instancing mobs / item drops / falling blocks

**Files:** `src/render/systems/mobRenderSystem.ts`, `fallingBlockRenderer.ts`, `itemDropRenderer.ts`

- [ ] **Step 1 : Audit** : combien d'instances par type ? Si <8 inutile.
- [ ] **Step 2 : `THREE.InstancedMesh`** par mob type (1 mesh × N instance matrix).
- [ ] **Step 3 : Update `setMatrixAt` + `instanceMatrix.needsUpdate`** dans render loop.
- [ ] **Step 4 : Fallback non-instancié pour mobs avec animation perso (ex: snake segments).**
- [ ] **Step 5 : Bench scene avec 100 cows : DrawCalls 100 → 1.**
- [ ] **Step 6 : Commit `perf(render): InstancedMesh for mobs/items/falling blocks`.**

---

# Axe 3.2 — CPU

## Task 3.2.1 — Pool générique

**Files:**

- Modify: `src/core/utils/pool.ts`
- Test: `src/tests/core/pool.test.ts` (déjà créé en Phase 0/1)

- [ ] **Step 1 : Pool générique avec `acquire()`, `release(obj)`, `clear()`, `inflight()` métrique.**
- [ ] **Step 2 : Sub-classes** : `Vec3Pool`, `Matrix4Pool`, `QuaternionPool`, `EulerPool` (Three.js).
- [ ] **Step 3 : Auto-shrink** si `inflight()/poolSize < 0.1` pendant N frames.
- [ ] **Step 4 : Tests : acquire×100 → release×100 → poolSize stable.**
- [ ] **Step 5 : Commit.**

## Task 3.2.2 — Substituer allocations chaudes

**Files:** audit complet `grep -rn "new THREE.Vector3\|new THREE.Matrix4\|new THREE.Quaternion" src/render src/gameplay`

- [ ] **Step 1 : Lister les hotpaths** (render loop, physics, AI doWander, mob anim).
- [ ] **Step 2 : Remplacer par `vec3Pool.acquire(); ... ; vec3Pool.release(v)` dans `try/finally`.**
- [ ] **Step 3 : `resetPools()` appelé en début de chaque frame** dans `GameLoopController`.
- [ ] **Step 4 : Bench heap snapshots** : 30s gameplay → comparer GC pauses.
- [ ] **Step 5 : Commit `perf: pool Three.js math objects in hotpaths`.**

## Task 3.2.3 — BFS lighting ring buffer

**Files:** `src/world/lighting/lightMap.ts:80`

- [ ] **Step 1 : Remplacer `queue.push() / queue.shift()`** (O(N) shift) par ring buffer `Uint32Array(8192)` + `head`/`tail` indices.
- [ ] **Step 2 : Bench lighting big chunk avec source unique.**
- [ ] **Step 3 : Commit `perf(lighting): ring buffer BFS queue`.**

## Task 3.2.4 — `spatialHash.query()` sphère vs carré

**Files:** `src/core/utils/spatialHash.ts:64`

- [ ] **Step 1 : Test failing : `query(0,0, radius=5)` ne doit pas retourner entité à `(8,0)`.**
- [ ] **Step 2 : Dans `query`, après collect candidates rectangulaire, filtrer par `dx² + dz² <= r²`.**
- [ ] **Step 3 : Tests + commit.**

## Task 3.2.5 — Dirty flag `mobRenderSystem`

**Files:** `src/render/systems/mobRenderSystem.ts`

- [ ] **Step 1 : Ajouter `dirty: boolean` sur cache mesh entry**.
- [ ] **Step 2 : Mettre dirty quand `transform/aiState` change**, sinon skip animation update.
- [ ] **Step 3 : Frustum culling : skip update entirement si offscreen.**
- [ ] **Step 4 : Bench scene 200 mobs.**
- [ ] **Step 5 : Commit `perf(render): dirty-flag mob rendering, skip offscreen`.**

## Task 3.2.6 — `BlockUpdateScheduler` priority/famine

**Files:** `src/world/blockUpdateScheduler.ts`

- [ ] **Step 1 : Actuel** : `seen` Set clear chaque flush, pas de prio robuste.
- [ ] **Step 2 : Min-heap par `(scheduledTickAbs, priority)` + `tickCounter` monotone.**
- [ ] **Step 3 : `flushUpToTick(currentTick, maxOps)`** : pop heap, traiter, garder en heap les non-traitées (pas de famine).
- [ ] **Step 4 : Tests avec 10000 updates planifiés à priorities différentes.**
- [ ] **Step 5 : Commit `perf(world): heap-based block update scheduler with priority`.**

---

# Axe 3.3 — Storage

## Task 3.3.1 — Delta/RLE compression chunks

**Files:**

- Create: `src/world/storage/chunkCodec.ts`
- Modify: `src/world/chunk/chunk.ts:67-89`

- [ ] **Step 1 : Spec** : varint header `{format: 0=raw|1=rle|2=palette, length}`, payload variable.
- [ ] **Step 2 : RLE simple** : `[count: u16][value: u8]` répété. Cas chunk 95% AIR → 49KB → quelques KB.
- [ ] **Step 3 : Optionnel : palette compression** (24 blocs uniques → 5 bits/block). Skip si LOC budget insuffisant.
- [ ] **Step 4 : `Chunk.serialize()` choisit format**, `deserialize()` détecte.
- [ ] **Step 5 : Tests : round-trip 100 chunks aléatoires + chunk vide + chunk plein.**
- [ ] **Step 6 : Bench taille IndexedDB sur monde 100×100 : avant/après.**
- [ ] **Step 7 : Commit `perf(storage): RLE chunk compression`.**

## Task 3.3.2 — Transactions batchées + write-throttle

**Files:** `src/world/storage/worldStorage.ts`

- [ ] **Step 1 : `pendingChunkWrites: Map<key, ChunkSnapshot>`** accumulé pendant 200ms ou 32 chunks.
- [ ] **Step 2 : Flush en une seule transaction IndexedDB.**
- [ ] **Step 3 : `flushPendingWrites(): Promise<void>`** appelable depuis `Game.stop()` pour drainer avant fermeture.
- [ ] **Step 4 : Tests : write 100 chunks → ≤4 transactions effectives.**
- [ ] **Step 5 : Commit `perf(storage): batched chunk writes`.**

---

## Verification finale Phase 3

```bash
pnpm install --frozen-lockfile
pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build
pnpm perf > bench/results/post-phase3.json
```

Cibles mesurables :
| Métrique | Avant | Cible |
|---|---|---|
| FPS scene 200 mobs | 30 | 60 |
| FPS cave (64 chunks chargés, 50% occlused) | 45 | 60 |
| GC pauses median (s/30s) | 4 × 80ms | 1 × 30ms |
| IndexedDB taille monde 100×100 | ~500MB | ~80MB |
| Render distance 32 chunks usable | 25fps | 50fps |

Smoke checklist :

- [ ] Bloom visible sur torches/lave/stars, settings high → low → off baisse coût visible.
- [ ] SSAO actif : ombres dans recoins de pierre. Off : recoins plats.
- [ ] Mob factory 200 cows → DrawCalls inspecté ≤ 5 (instances).
- [ ] Cave profonde : DevTools renderer.info `frame.calls` divisé par 2.
- [ ] Save world : taille fichier IndexedDB visible -80%.

## Estimation effort

| Axe                                                              | Effort         |
| ---------------------------------------------------------------- | -------------- |
| 3.1 GPU (bench, bloom, SSAO, occlusion, LOD, mipmap, instancing) | 5 j            |
| 3.2 CPU (pool, BFS, spatialHash, dirty flag, scheduler)          | 3 j            |
| 3.3 Storage (RLE, batched)                                       | 1.5 j          |
| **Total Phase 3**                                                | **~9.5 jours** |

---

## Next phase

→ `2026-05-02-phase4-polish-visuel-ux.md` — Skybox HDR, fog volumétrique, contact shadows, particules, animations bloc, UX UI (animations modales, drag preview, tooltip debounce, navigation clavier, sons UI, mobile touch).
