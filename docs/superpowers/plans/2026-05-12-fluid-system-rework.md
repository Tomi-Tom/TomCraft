# Fluid System Rework — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le système de fluides actuel (eau/lave couplés au greedy mesher, mesh cubique, niveaux 0–8) par une architecture générique modulaire avec hauteur partielle (16 niveaux), courants directionnels (8 dirs), mesh fluide dédié, shader paramétré, et migration cassée des saves.

**Architecture:** Trois piliers indépendants sous `src/world/fluid/` : `core/` (FluidDef, registry, encodage state), `sim/` (BFS + courants), `mesh/` (mesher hauteur partielle). Shader fluide unique paramétré sous `src/render/shaders/fluid/`. Le greedy mesher du terrain cesse d'émettre les faces de fluide. Le `ChunkMeshManager` gère N meshes fluides par chunk (un par fluide enregistré).

**Tech Stack:** TypeScript 5.6 strict, Three.js r170, vite-plugin-glsl, Vitest 2 + jsdom, IndexedDB, Web Workers.

**Spec de référence :** `docs/superpowers/specs/2026-05-12-fluid-system-rework-design.md`

---

## Conventions générales

- **TDD strict** : test rouge → code minimal → test vert → commit.
- **Un commit par task** (≈10–30 min de travail).
- **`pnpm test`** doit passer après chaque commit.
- **`pnpm lint`** doit passer (eslint config strict).
- Avant de modifier un fichier, le lire en entier.
- Tous les chemins sont absolus depuis la racine du repo : `src/world/fluid/...`.
- Format de commit : `<type>(<scope>): <subject>` (ex : `feat(fluid): add FluidDef.spread sub-object`).

---

## Phase 0 — Préparation : casser les saves proprement

### Task 0.1 — Bumper `DB_VERSION` et wiper les stores au upgrade

**Files:**

- Modify: `src/world/storage/worldStorage.ts`
- Test: `src/tests/world/worldStorage.test.ts`

- [ ] **Step 1: Lire `src/world/storage/worldStorage.ts` en entier** pour identifier `DB_VERSION`, `onupgradeneeded`, et les noms des object stores.

- [ ] **Step 2: Écrire le test failing**

```typescript
// src/tests/world/worldStorage.test.ts (ajout)
import { describe, it, expect, beforeEach } from 'vitest';
import { openWorldDB, DB_VERSION } from '../../world/storage/worldStorage';

describe('worldStorage v5 migration', () => {
  beforeEach(async () => {
    /* delete existing DB */
  });

  it('exports DB_VERSION = 5', () => {
    expect(DB_VERSION).toBe(5);
  });

  it('wipes chunks/fluids/meta/tiles stores when upgrading from v4', async () => {
    // seed une DB v4 avec un chunk
    // open en v5 → vérifier que le chunk a disparu mais world meta préservée
  });
});
```

- [ ] **Step 3: Run test** : `pnpm test src/tests/world/worldStorage.test.ts -- -t "v5 migration"`. Expected: FAIL.

- [ ] **Step 4: Implementer** :

  ```typescript
  // src/world/storage/worldStorage.ts
  export const DB_VERSION = 5; // était 4

  function onupgradeneeded(db: IDBDatabase, oldVersion: number): void {
    if (oldVersion < 5) {
      for (const name of ['chunks', 'fluids', 'meta', 'tiles']) {
        if (db.objectStoreNames.contains(name)) db.deleteObjectStore(name);
      }
      db.createObjectStore('chunks');
      db.createObjectStore('fluids');
      db.createObjectStore('meta');
      db.createObjectStore('tiles');
    }
    // garder la création initiale pour oldVersion < 1
  }
  ```

- [ ] **Step 5: Run test** : `pnpm test`. Expected: tous verts.

- [ ] **Step 6: Commit**
  ```bash
  git add src/world/storage/worldStorage.ts src/tests/world/worldStorage.test.ts
  git commit -m "feat(fluid): bump DB_VERSION to 5, wipe chunk stores on upgrade"
  ```

### Task 0.2 — Helper `markAllWorldsOutdated`

**Files:**

- Modify: `src/world/storage/migrations.ts` (ou créer si absent)
- Modify: `src/world/storage/worldStorage.ts` (export `outdated` flag dans `WorldMeta`)
- Test: `src/tests/world/migrations.test.ts`

- [ ] **Step 1: Lire `migrations.ts`** pour comprendre la structure.

- [ ] **Step 2: Étendre `WorldMeta`**

  ```typescript
  export interface WorldMeta {
    id: string;
    name: string;
    seed: number;
    createdAt: number;
    lastPlayed: number;
    gameMode?: 'survival' | 'creative';
    version?: number;
    outdated?: boolean; // NEW
  }
  ```

- [ ] **Step 3: Écrire le test failing pour `markAllWorldsOutdated`**

  ```typescript
  it('marks all worlds outdated', async () => {
    // seed 3 mondes
    await markAllWorldsOutdated(db);
    const worlds = await getAllWorlds();
    for (const w of worlds) expect(w.outdated).toBe(true);
  });
  ```

- [ ] **Step 4: Run test** : FAIL.

- [ ] **Step 5: Implementer**

  ```typescript
  // src/world/storage/migrations.ts
  export async function markAllWorldsOutdated(db: IDBDatabase): Promise<void> {
    const tx = db.transaction(['worlds'], 'readwrite');
    const store = tx.objectStore('worlds');
    const all = await getAll(store);
    for (const meta of all) {
      meta.outdated = true;
      store.put(meta);
    }
    await txComplete(tx);
  }
  ```

- [ ] **Step 6: Appeler `markAllWorldsOutdated` depuis `onupgradeneeded`** dans `worldStorage.ts`.

- [ ] **Step 7: Run tests** : tous verts.

- [ ] **Step 8: Commit**
  ```bash
  git commit -am "feat(fluid): mark existing worlds outdated on v5 upgrade"
  ```

### Task 0.3 — Modale "monde outdated" dans le menu

**Files:**

- Modify: `src/ui/worldListUI.ts`
- Modify: `src/ui/menu.ts`

- [ ] **Step 1: Lire `worldListUI.ts`** pour comprendre comment les mondes sont affichés.

- [ ] **Step 2: Ajouter badge "outdated"** sur chaque entrée :

  ```typescript
  if (meta.outdated) {
    const badge = document.createElement('span');
    badge.className = 'sp-badge sp-badge-warn';
    badge.textContent = 'Outdated';
    entry.appendChild(badge);
  }
  ```

- [ ] **Step 3: Désactiver le bouton Play** sur mondes outdated, ajouter handler "Delete" qui :

  ```typescript
  showModal({
    title: 'Mise à jour majeure',
    body: `Le monde "${meta.name}" a été créé avant la refonte du système de fluides et ne peut plus être joué. Vous pouvez le supprimer.`,
    actions: [
      {
        label: 'Supprimer',
        danger: true,
        onClick: async () => {
          await deleteWorld(meta.id);
          refreshList();
        },
      },
      { label: 'Annuler', onClick: closeModal },
    ],
  });
  ```

- [ ] **Step 4: Tester manuellement** : `pnpm dev`, ouvrir le menu, vérifier qu'aucun monde existant n'est joueable (tous outdated). Vérifier la modale au clic Play.

- [ ] **Step 5: Commit**
  ```bash
  git commit -am "feat(ui): show 'outdated' badge and removal modal on v4 worlds"
  ```

### Task 0.4 — Phase 0 cleanup

- [ ] `pnpm test` doit passer (1663+ tests verts).
- [ ] `pnpm lint` doit passer.
- [ ] `pnpm build` doit passer (`tsc + vite build`).

**Critère de fin phase 0** : `DB_VERSION = 5`, anciens mondes affichent un badge "outdated" et ne sont plus jouables, modale de suppression marche.

---

## Phase 1 — Refactor de structure (move pur, no behavior change)

Cette phase ne change **aucun comportement**. C'est uniquement déplacer/diviser des fichiers et mettre à jour les imports. Tests doivent rester verts à chaque commit.

### Task 1.1 — Créer les sous-dossiers et fichiers vides

**Files:**

- Create: `src/world/fluid/core/.gitkeep`
- Create: `src/world/fluid/sim/.gitkeep`
- Create: `src/world/fluid/mesh/.gitkeep`
- Create: `src/render/shaders/fluid/.gitkeep`

- [ ] **Step 1**: Créer les 4 dossiers avec `.gitkeep`.

- [ ] **Step 2**: Commit
  ```bash
  git add src/world/fluid/core/.gitkeep src/world/fluid/sim/.gitkeep src/world/fluid/mesh/.gitkeep src/render/shaders/fluid/.gitkeep
  git commit -m "chore(fluid): scaffold subdirectories for rework"
  ```

### Task 1.2 — Split `fluidType.ts` → `core/fluidDef.ts` + `core/fluidRegistry.ts`

**Files:**

- Create: `src/world/fluid/core/fluidDef.ts` (interface `FluidDef` actuelle, registry stays in fluidRegistry)
- Create: `src/world/fluid/core/fluidRegistry.ts` (registerFluid, getFluidDef, getFluidForBlock, isSourceBlock, isFlowingBlock, allFluids, enregistrements water+lava)
- Delete: `src/world/fluid/fluidType.ts`
- Modify: tous les imports qui pointaient vers `fluidType`

- [ ] **Step 1: Identifier les imports actuels**

  ```bash
  grep -r "fluid/fluidType\|fluidType'" src --include="*.ts" -l
  ```

  Garder la liste.

- [ ] **Step 2: Créer `fluidDef.ts`** avec l'interface actuelle (sans modification du contenu, juste déplacé).

- [ ] **Step 3: Créer `fluidRegistry.ts`** avec les fonctions registry + les `registerFluid({...water...})` et `registerFluid({...lava...})`. Importer `FluidDef` depuis `./fluidDef`.

- [ ] **Step 4: Supprimer l'ancien `fluidType.ts`**.

- [ ] **Step 5: Mettre à jour tous les imports** des fichiers identifiés à l'étape 1. L'API exportée doit rester identique pour ne rien casser.

- [ ] **Step 6: Run tests** : `pnpm test`. Expected: tous verts (1663+).

- [ ] **Step 7: Commit**
  ```bash
  git commit -am "refactor(fluid): split fluidType into core/fluidDef + core/fluidRegistry"
  ```

### Task 1.3 — Split `fluidSimulation.ts` → `sim/simulation.ts` + `sim/flowRules.ts`

**Files:**

- Create: `src/world/fluid/sim/simulation.ts` (orchestrateur `tickFluidSimulation`, re-export `scheduleFluidUpdate`)
- Create: `src/world/fluid/sim/flowRules.ts` (sous-fonctions : tryFlowDown, spreadHorizontally, computeExpectedLevel, scheduleRetractionNeighbors, retractIfNeeded, spreadOntoWaterSurface, updateFluidBlock)
- Delete: `src/world/fluid/fluidSimulation.ts`

- [ ] **Step 1: Lire `fluidSimulation.ts`** entièrement.

- [ ] **Step 2: Créer `flowRules.ts`** en exportant toutes les sous-fonctions et `updateFluidBlock`. Renommer si besoin pour cohérence (mais pas dans cette phase, garder les noms actuels).

- [ ] **Step 3: Créer `simulation.ts`** :

  ```typescript
  import type { ChunkManager } from '../../chunk/chunkManager';
  import type { EventBus } from '../../../core/events/eventBus';
  import { tickFluidQueue } from './tickQueue';
  import { updateFluidBlock } from './flowRules';
  import { flushFluidRemesh } from '../../fluid/fluidUtils'; // sera bougé en task 1.6

  export { scheduleFluidUpdate, onBlockChangedForFluids } from './tickQueue';

  export function tickFluidSimulation(cm: ChunkManager, bus: EventBus): void {
    tickFluidQueue(cm, bus, updateFluidBlock);
    flushFluidRemesh(cm, bus);
  }
  ```

- [ ] **Step 4: Supprimer `fluidSimulation.ts`**.

- [ ] **Step 5: Mettre à jour imports** (callers pointent vers `sim/simulation` maintenant).

  ```bash
  grep -r "fluid/fluidSimulation\|fluidSimulation'" src --include="*.ts" -l
  ```

- [ ] **Step 6: Run tests** : tous verts.

- [ ] **Step 7: Commit**
  ```bash
  git commit -am "refactor(fluid): split fluidSimulation into sim/simulation + sim/flowRules"
  ```

### Task 1.4 — Move `fluidTickQueue.ts` → `sim/tickQueue.ts`

**Files:**

- Create: `src/world/fluid/sim/tickQueue.ts` (copie de fluidTickQueue.ts)
- Delete: `src/world/fluid/fluidTickQueue.ts`

- [ ] **Step 1: Move file** (renommer chemin uniquement).

- [ ] **Step 2: Update imports**

  ```bash
  grep -rn "fluid/fluidTickQueue\|fluidTickQueue'" src --include="*.ts"
  ```

- [ ] **Step 3: Run tests** : tous verts.

- [ ] **Step 4: Commit**
  ```bash
  git commit -am "refactor(fluid): move fluidTickQueue to sim/tickQueue"
  ```

### Task 1.5 — Move `fluidInteractions.ts` → `sim/interactions.ts`

**Files:**

- Create: `src/world/fluid/sim/interactions.ts`
- Delete: `src/world/fluid/fluidInteractions.ts`

Suivre le même pattern que 1.4.

- [ ] Commit : `refactor(fluid): move fluidInteractions to sim/interactions`

### Task 1.6 — Split `fluidUtils.ts` → `core/fluidState.ts` + `mesh/remeshQueue.ts`

**Files:**

- Create: `src/world/fluid/core/fluidState.ts` (helpers de state : getWorldBlock, setWorldBlock, getFluidLevel, setFluidLevel, FLUID_LEVEL_MAX, REPLACEABLE, canFluidReplace, effectiveLevel, placeFlowing, removeFluid)
- Create: `src/world/fluid/mesh/remeshQueue.ts` (markChunkForRemesh, flushFluidRemesh, remeshWithNeighbors)
- Delete: `src/world/fluid/fluidUtils.ts`

- [ ] **Step 1: Lire `fluidUtils.ts`** pour identifier ce qui va où.

- [ ] **Step 2: Créer `fluidState.ts`** avec les helpers state (lignes 1–51 et 106–158).

- [ ] **Step 3: Créer `remeshQueue.ts`** avec les helpers remesh (lignes 53–104).

- [ ] **Step 4: Supprimer `fluidUtils.ts`**.

- [ ] **Step 5: Update imports** : la plupart pointaient vers `fluidUtils`, splitter selon ce qu'ils consomment.

- [ ] **Step 6: Run tests** : tous verts.

- [ ] **Step 7: Commit**
  ```bash
  git commit -am "refactor(fluid): split fluidUtils into core/fluidState + mesh/remeshQueue"
  ```

### Task 1.7 — Phase 1 cleanup

- [ ] `pnpm test` doit passer.
- [ ] `pnpm lint` doit passer.
- [ ] `pnpm build` doit passer.
- [ ] **Vérifier** : `ls src/world/fluid/` doit montrer uniquement les sous-dossiers `core/`, `sim/`, `mesh/` (plus de fichiers à la racine).

**Critère de fin phase 1** : structure de dossiers en place, aucun changement de comportement (jeu identique à avant en `pnpm dev`).

---

## Phase 2 — `FluidDef` étendu

### Task 2.1 — Étendre l'interface `FluidDef` avec sous-objets imbriqués

**Files:**

- Modify: `src/world/fluid/core/fluidDef.ts`
- Test: `src/tests/world/fluidType.test.ts` (existant, peut être renommé `fluidDef.test.ts` plus tard)

- [ ] **Step 1: Lire `fluidDef.ts`** actuelle.

- [ ] **Step 2: Écrire le test failing** :

  ```typescript
  it('FluidDef has spread/effects/flow/visual sub-objects', () => {
    const w = getFluidDef('water')!;
    expect(w.spread.maxDistance).toBeGreaterThan(0);
    expect(w.effects.movementModifier).toBeGreaterThan(0);
    expect(w.flow).toBeDefined();
    expect(w.flow.enabled).toBe(true);
    expect(w.visual.shallowColor).toHaveLength(3);
  });
  ```

- [ ] **Step 3: Run test** : FAIL.

- [ ] **Step 4: Mettre à jour `fluidDef.ts`** avec l'interface complète (voir spec §4.1) :

  ```typescript
  export interface FluidDef {
    id: string;
    sourceBlock: BlockType;
    flowingBlock: BlockType;
    spread: {
      maxDistance: number;
      delay: number;
      flowsDownFirst: boolean;
      canReplace: ReadonlySet<BlockType>;
    };
    effects: {
      damagePerSecond: number;
      movementModifier: number;
      lightEmission: number;
    };
    flow: {
      enabled: boolean;
      pushStrength: number;
      visualSpeed: number;
    };
    visual: {
      shallowColor: readonly [number, number, number];
      deepColor: readonly [number, number, number];
      foamColor: readonly [number, number, number];
      waveAmplitude: number;
      waveFrequency: number;
      waveSpeed: number;
      opacityShallow: number;
      opacityDeep: number;
      fresnelStrength: number;
      emission: number;
      foamThreshold: number;
      refractionStrength: number;
      tileIndex: number;
    };
  }
  ```

- [ ] **Step 5: Mettre à jour les enregistrements** dans `fluidRegistry.ts` avec les valeurs de la spec §4.2 (water + lava).

- [ ] **Step 6: Adapter les callers qui consomment les anciens champs plats** : `spreadDelay → spread.delay`, `maxDistance → spread.maxDistance`, `damagePerSecond → effects.damagePerSecond`, `movementModifier → effects.movementModifier`, `lightEmission → effects.lightEmission`, `flowsDownFirst → spread.flowsDownFirst`.

  ```bash
  grep -rn "\.spreadDelay\|\.maxDistance\|\.damagePerSecond\|\.movementModifier\|\.lightEmission\|\.flowsDownFirst" src --include="*.ts"
  ```

  Pour chaque match, modifier l'accès au nouveau chemin.

- [ ] **Step 7: Run tests** : tous verts (s'il en manque, fixer les callers).

- [ ] **Step 8: Commit**
  ```bash
  git commit -am "feat(fluid): nest FluidDef into spread/effects/flow/visual sub-objects"
  ```

### Task 2.2 — Préciser `canReplace` comme `ReadonlySet` data-driven

**Files:**

- Modify: `src/world/fluid/core/fluidState.ts` (export `REPLACEABLE_AIR_PLANTS`)
- Modify: `src/world/fluid/core/fluidRegistry.ts` (water et lava utilisent `REPLACEABLE_AIR_PLANTS`)

- [ ] **Step 1: Exporter `REPLACEABLE_AIR_PLANTS`** depuis `fluidState.ts` (l'actuelle constante `REPLACEABLE` renommée). Garder `canFluidReplace(b)` qui consulte le set du fluide concerné.

- [ ] **Step 2: Mettre à jour `canFluidReplace`** pour prendre un `FluidDef` optionnel :

  ```typescript
  export function canFluidReplace(b: BlockType, fluid?: FluidDef): boolean {
    if (fluid) return fluid.spread.canReplace.has(b);
    return REPLACEABLE_AIR_PLANTS.has(b); // backwards-compat
  }
  ```

- [ ] **Step 3: Mettre à jour les callers** pour passer le fluid quand ils l'ont.

- [ ] **Step 4: Run tests** : tous verts.

- [ ] **Step 5: Commit**
  ```bash
  git commit -am "feat(fluid): make canReplace data-driven via FluidDef.spread.canReplace"
  ```

### Task 2.3 — Phase 2 cleanup

- [ ] `pnpm test` doit passer.
- [ ] `pnpm lint` doit passer.

**Critère de fin phase 2** : `FluidDef` étendu en place avec eau et lave configurées, sim et entités fonctionnent à l'identique.

---

## Phase 3 — State encoding (16 niveaux + flowDir)

### Task 3.1 — Constantes et helpers `fluidState.ts`

**Files:**

- Modify: `src/world/fluid/core/fluidState.ts`
- Create: `src/tests/fluid/core/fluidState.test.ts` (nouveau dossier de tests)

- [ ] **Step 1: Créer le dossier de tests** : `mkdir -p src/tests/fluid/core src/tests/fluid/sim src/tests/fluid/mesh`.

- [ ] **Step 2: Écrire les tests failing**

  ```typescript
  // src/tests/fluid/core/fluidState.test.ts
  import { describe, it, expect } from 'vitest';
  import {
    LEVEL_MASK,
    FLOW_MASK,
    FLOW_SHIFT,
    FLUID_LEVEL_MAX,
    FLOW_STILL,
    FLOW_N,
    FLOW_NE,
    FLOW_E,
    FLOW_SE,
    FLOW_S,
    FLOW_SW,
    FLOW_W,
    FLOW_NW,
    getLevel,
    getFlow,
    makeState,
    FLOW_VECTORS,
  } from '../../../world/fluid/core/fluidState';

  describe('fluidState encoding', () => {
    it('LEVEL_MASK is 0x0f, FLOW_MASK is 0xf0, FLOW_SHIFT is 4', () => {
      expect(LEVEL_MASK).toBe(0x0f);
      expect(FLOW_MASK).toBe(0xf0);
      expect(FLOW_SHIFT).toBe(4);
    });
    it('FLUID_LEVEL_MAX is 15', () => expect(FLUID_LEVEL_MAX).toBe(15));
    it('getLevel and getFlow are inverse of makeState', () => {
      for (let lvl = 0; lvl < 16; lvl++)
        for (let flow = 0; flow < 9; flow++) {
          const s = makeState(lvl, flow);
          expect(getLevel(s)).toBe(lvl);
          expect(getFlow(s)).toBe(flow);
        }
    });
    it('makeState clamps level and flow into nibbles', () => {
      expect(getLevel(makeState(99, 0))).toBe(15); // clamped via mask
      expect(getFlow(makeState(0, 99))).toBe(15); // clamped via mask
    });
    it('FLOW_VECTORS[FLOW_STILL] is (0, 0)', () => {
      expect(FLOW_VECTORS[FLOW_STILL]).toEqual([0, 0]);
    });
    it('FLOW_VECTORS for cardinals are unit length', () => {
      for (const flow of [FLOW_N, FLOW_E, FLOW_S, FLOW_W]) {
        const [dx, dz] = FLOW_VECTORS[flow];
        expect(Math.hypot(dx, dz)).toBeCloseTo(1, 5);
      }
    });
    it('FLOW_VECTORS for diagonals are unit length (±0.707)', () => {
      for (const flow of [FLOW_NE, FLOW_SE, FLOW_SW, FLOW_NW]) {
        const [dx, dz] = FLOW_VECTORS[flow];
        expect(Math.hypot(dx, dz)).toBeCloseTo(1, 2);
      }
    });
    it('FLOW_N points -Z, FLOW_E points +X, FLOW_S points +Z, FLOW_W points -X', () => {
      expect(FLOW_VECTORS[FLOW_N]).toEqual([0, -1]);
      expect(FLOW_VECTORS[FLOW_E]).toEqual([1, 0]);
      expect(FLOW_VECTORS[FLOW_S]).toEqual([0, 1]);
      expect(FLOW_VECTORS[FLOW_W]).toEqual([-1, 0]);
    });
  });
  ```

- [ ] **Step 3: Run tests** : FAIL (constantes pas encore exportées).

- [ ] **Step 4: Implémenter dans `fluidState.ts`**

  ```typescript
  export const LEVEL_MASK = 0x0f;
  export const FLOW_MASK = 0xf0;
  export const FLOW_SHIFT = 4;
  export const FLUID_LEVEL_MAX = 15; // était 8

  export const FLOW_STILL = 0;
  export const FLOW_N = 1,
    FLOW_NE = 2,
    FLOW_E = 3,
    FLOW_SE = 4;
  export const FLOW_S = 5,
    FLOW_SW = 6,
    FLOW_W = 7,
    FLOW_NW = 8;

  export function getLevel(state: number): number {
    return state & LEVEL_MASK;
  }
  export function getFlow(state: number): number {
    return (state & FLOW_MASK) >> FLOW_SHIFT;
  }
  export function makeState(level: number, flow: number): number {
    return (level & LEVEL_MASK) | ((flow & 0x0f) << FLOW_SHIFT);
  }

  export const FLOW_VECTORS: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [0, -1],
    [0.707, -0.707],
    [1, 0],
    [0.707, 0.707],
    [0, 1],
    [-0.707, 0.707],
    [-1, 0],
    [-0.707, -0.707],
  ];
  ```

- [ ] **Step 5: Run tests** : passent.

- [ ] **Step 6: Commit**
  ```bash
  git commit -am "feat(fluid): add fluidState constants and encoding helpers"
  ```

### Task 3.2 — Renommer `chunk.light` → `chunk.fluidState` (interface)

**Files:**

- Modify: `src/world/chunk/chunk.ts`
- Test: `src/tests/world/chunk.test.ts`

- [ ] **Step 1: Lire `chunk.ts`** en entier.

- [ ] **Step 2: Renommer** :
  - field `light` → `fluidState`
  - `serializeLight` → `serializeFluidState`
  - dans `ChunkCorruptedError`, le tag `'light'` → `'fluidState'`
  - paramètre `lightBuf` de `deserialize` → `fluidStateBuf`
  - `FLUID_LEVEL_MAX = 8` → `FLUID_LEVEL_MAX = 15`

- [ ] **Step 3: Mettre à jour TOUS les callers** :

  ```bash
  grep -rn "\.light\b\|serializeLight\|lightBuf" src --include="*.ts"
  ```

- [ ] **Step 4: Étendre `getFluidLevel/setFluidLevel`** pour préserver les bits flow :

  ```typescript
  getFluidLevel(x: number, y: number, z: number): number {
    if (!isInBounds(x, y, z)) return 0;
    return this.fluidState[localToIndex(x, y, z)] & LEVEL_MASK;
  }
  setFluidLevel(x: number, y: number, z: number, level: number): void {
    if (!isInBounds(x, y, z)) return;
    const idx = localToIndex(x, y, z);
    const flow = this.fluidState[idx] & FLOW_MASK;
    this.fluidState[idx] = (level & LEVEL_MASK) | flow;
    this.dirty = true;
  }
  ```

- [ ] **Step 5: Run tests** : tous verts.

- [ ] **Step 6: Commit**
  ```bash
  git commit -am "feat(chunk): rename light to fluidState, bump FLUID_LEVEL_MAX to 15"
  ```

### Task 3.3 — Ajouter `getFluidFlow / setFluidFlow` sur `Chunk`

**Files:**

- Modify: `src/world/chunk/chunk.ts`
- Test: `src/tests/world/chunk.test.ts`

- [ ] **Step 1: Écrire les tests failing**

  ```typescript
  it('getFluidFlow returns 0 on a fresh chunk', () => {
    const c = new Chunk(0, 0);
    expect(c.getFluidFlow(0, 0, 0)).toBe(0);
  });
  it('setFluidFlow preserves the level bits', () => {
    const c = new Chunk(0, 0);
    c.setFluidLevel(1, 2, 3, 10);
    c.setFluidFlow(1, 2, 3, 5);
    expect(c.getFluidLevel(1, 2, 3)).toBe(10);
    expect(c.getFluidFlow(1, 2, 3)).toBe(5);
  });
  ```

- [ ] **Step 2: Implémenter**

  ```typescript
  import { LEVEL_MASK, FLOW_MASK, FLOW_SHIFT } from '../fluid/core/fluidState';

  getFluidFlow(x: number, y: number, z: number): number {
    if (!isInBounds(x, y, z)) return 0;
    return (this.fluidState[localToIndex(x, y, z)] & FLOW_MASK) >> FLOW_SHIFT;
  }
  setFluidFlow(x: number, y: number, z: number, flow: number): void {
    if (!isInBounds(x, y, z)) return;
    const idx = localToIndex(x, y, z);
    const level = this.fluidState[idx] & LEVEL_MASK;
    this.fluidState[idx] = level | ((flow & 0x0f) << FLOW_SHIFT);
    this.dirty = true;
  }
  ```

- [ ] **Step 3: Run tests** : passent.

- [ ] **Step 4: Commit**
  ```bash
  git commit -am "feat(chunk): add getFluidFlow/setFluidFlow accessors"
  ```

### Task 3.4 — Adapter le worker et le chunk loader

**Files:**

- Modify: `src/world/workers/chunkWorker.ts`
- Modify: `src/world/chunkLoader.ts` (ou équivalent)

- [ ] **Step 1: Lire les deux fichiers** pour identifier où sont nommés `light`/`lightBuf`.

- [ ] **Step 2: Renommer cohéremment** : `light` → `fluidState` dans les types `ChunkWorkerResponse`, dans `Chunk.deserialize(...)`, et dans `saveChunk(...)`.

- [ ] **Step 3: Run tests** + `pnpm dev` (test smoke : `pnpm dev`, créer un nouveau monde, vérifier qu'aucun warning ne sort en console).

- [ ] **Step 4: Commit**
  ```bash
  git commit -am "feat(fluid): rename worker/loader fluidState plumbing"
  ```

### Task 3.5 — Adapter `FLUID_LEVEL_MAX` dans le terrain generator

**Files:**

- Modify: `src/world/generation/*` (recherche)
- Modify: tout `sim/` qui consomme `FLUID_LEVEL_MAX`

- [ ] **Step 1: Trouver les usages**

  ```bash
  grep -rn "FLUID_LEVEL_MAX\|level.*=.*8\b" src/world/ --include="*.ts"
  ```

- [ ] **Step 2: Ajuster les valeurs durcies** : les niveaux 7–8 dans `columnFiller.ts` (rivières) doivent être recalculés au prorata (7→13, 6→11, 5→9, etc.).

- [ ] **Step 3: Vérifier `sourceLevel(f)`** dans `flowRules.ts` : retourne `Math.min(FLUID_LEVEL_MAX, f.spread.maxDistance + 1)` — devient `Math.min(15, 13) = 13` pour water (maxDistance=12), ok.

- [ ] **Step 4: Run tests** : tous verts.

- [ ] **Step 5: Smoke test `pnpm dev`** : créer un monde, vérifier que rivières et lacs sont visuellement OK (taille raisonnable, pas de zones manquantes).

- [ ] **Step 6: Commit**
  ```bash
  git commit -am "feat(fluid): adjust generation fluid levels for 16-step scale"
  ```

### Task 3.6 — Phase 3 cleanup

- [ ] `pnpm test` doit passer (1663+ tests).
- [ ] `pnpm lint` doit passer.
- [ ] `pnpm dev` doit afficher un monde fonctionnel avec eau cubique (pas encore hauteur partielle).

**Critère de fin phase 3** : encodage 16 niveaux + 4 bits flow opérationnel, helpers en place, chunk renommé et plomberie cohérente.

---

## Phase 4 — `flowDirection` compute

### Task 4.1 — `SECTOR_TO_FLOW` table et `quantize8`

**Files:**

- Create: `src/world/fluid/sim/flowDirection.ts`
- Create: `src/tests/fluid/sim/flowDirection.test.ts`

- [ ] **Step 1: Écrire les tests failing**

  ```typescript
  // src/tests/fluid/sim/flowDirection.test.ts
  import { describe, it, expect } from 'vitest';
  import { quantize8 } from '../../../world/fluid/sim/flowDirection';
  import {
    FLOW_E,
    FLOW_SE,
    FLOW_S,
    FLOW_SW,
    FLOW_W,
    FLOW_NW,
    FLOW_N,
    FLOW_NE,
  } from '../../../world/fluid/core/fluidState';

  describe('quantize8', () => {
    it('maps pure east (dx>0, dz=0) to FLOW_E', () => expect(quantize8(1, 0)).toBe(FLOW_E));
    it('maps pure south (dx=0, dz>0) to FLOW_S', () => expect(quantize8(0, 1)).toBe(FLOW_S));
    it('maps pure west (dx<0, dz=0) to FLOW_W', () => expect(quantize8(-1, 0)).toBe(FLOW_W));
    it('maps pure north (dx=0, dz<0) to FLOW_N', () => expect(quantize8(0, -1)).toBe(FLOW_N));
    it('maps SE to FLOW_SE', () => expect(quantize8(1, 1)).toBe(FLOW_SE));
    it('maps SW to FLOW_SW', () => expect(quantize8(-1, 1)).toBe(FLOW_SW));
    it('maps NE to FLOW_NE', () => expect(quantize8(1, -1)).toBe(FLOW_NE));
    it('maps NW to FLOW_NW', () => expect(quantize8(-1, -1)).toBe(FLOW_NW));
    it('non-unit magnitudes still map correctly', () => {
      expect(quantize8(2, 0)).toBe(FLOW_E);
      expect(quantize8(0.001, 0.001)).toBe(FLOW_SE);
    });
  });
  ```

- [ ] **Step 2: Run tests** : FAIL.

- [ ] **Step 3: Implémenter dans `flowDirection.ts`**

  ```typescript
  import {
    FLOW_STILL,
    FLOW_N,
    FLOW_NE,
    FLOW_E,
    FLOW_SE,
    FLOW_S,
    FLOW_SW,
    FLOW_W,
    FLOW_NW,
  } from '../core/fluidState';

  const SECTOR_TO_FLOW: ReadonlyArray<number> = [
    FLOW_E, // sector 0
    FLOW_SE, // 1
    FLOW_S, // 2
    FLOW_SW, // 3
    FLOW_W, // 4
    FLOW_NW, // 5
    FLOW_N, // 6
    FLOW_NE, // 7
  ];

  export function quantize8(dx: number, dz: number): number {
    if (dx === 0 && dz === 0) return FLOW_STILL;
    const TWO_PI = Math.PI * 2;
    const angle = Math.atan2(dz, dx);
    const normalized = (angle + TWO_PI) % TWO_PI;
    const sector = Math.round(normalized / (Math.PI / 4)) % 8;
    return SECTOR_TO_FLOW[sector];
  }
  ```

- [ ] **Step 4: Run tests** : passent.

- [ ] **Step 5: Commit**
  ```bash
  git commit -am "feat(fluid): add quantize8 and SECTOR_TO_FLOW table"
  ```

### Task 4.2 — `computeFlowDir`

**Files:**

- Modify: `src/world/fluid/sim/flowDirection.ts`
- Modify: `src/tests/fluid/sim/flowDirection.test.ts`

- [ ] **Step 1: Écrire les tests failing** (fixtures basées sur un mock `ChunkManager` minimal)

  ```typescript
  it('returns FLOW_STILL when flow disabled (lava)', () => {
    const cm = mockCmWithLava();
    expect(computeFlowDir(cm, 0, 0, 0, LAVA)).toBe(FLOW_STILL);
  });
  it('returns FLOW_E when only the east neighbor has a lower level', () => {
    const cm = mockCmWithWater({ here: 10, east: 5 });
    expect(computeFlowDir(cm, 0, 0, 0, WATER)).toBe(FLOW_E);
  });
  it('returns FLOW_STILL when all neighbors have equal or higher level', () => {
    const cm = mockCmWithWater({ here: 5, east: 5, west: 8, north: 5, south: 5 });
    expect(computeFlowDir(cm, 0, 0, 0, WATER)).toBe(FLOW_STILL);
  });
  ```

- [ ] **Step 2: Run tests** : FAIL.

- [ ] **Step 3: Implémenter**

  ```typescript
  import type { ChunkManager } from '../../chunk/chunkManager';
  import type { FluidDef } from '../core/fluidDef';
  import { effectiveLevel } from '../core/fluidState';

  const NEIGHBORS_4: ReadonlyArray<readonly [number, number]> = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  export function computeFlowDir(
    cm: ChunkManager,
    x: number,
    y: number,
    z: number,
    fluid: FluidDef,
  ): number {
    if (!fluid.flow.enabled) return FLOW_STILL;
    const myLevel = effectiveLevel(cm, x, y, z, fluid);
    if (myLevel <= 0) return FLOW_STILL;
    let dx = 0,
      dz = 0;
    for (const [nx, nz] of NEIGHBORS_4) {
      const nl = effectiveLevel(cm, x + nx, y, z + nz, fluid);
      const delta = myLevel - nl;
      if (delta > 0) {
        dx += nx * delta;
        dz += nz * delta;
      }
    }
    return quantize8(dx, dz);
  }
  ```

- [ ] **Step 4: Run tests** : passent.

- [ ] **Step 5: Commit**
  ```bash
  git commit -am "feat(fluid): implement computeFlowDir for fluids with flow enabled"
  ```

### Task 4.3 — `recomputeFlowAround` + hook dans `flowRules`

**Files:**

- Modify: `src/world/fluid/sim/flowDirection.ts` (ajout `recomputeFlowAround`)
- Modify: `src/world/fluid/sim/flowRules.ts` (appel après chaque modification)

- [ ] **Step 1: Implémenter `recomputeFlowAround`**

  ```typescript
  import { worldToChunk, worldToLocal } from '../../chunk/chunkCoord';
  import { getFluidForBlock } from '../core/fluidRegistry';
  import { getWorldBlock } from '../core/fluidState';
  import { markChunkForRemesh } from '../mesh/remeshQueue';

  export function recomputeFlowAround(cm, x, y, z, fluid): void {
    recomputeFlow(cm, x, y, z, fluid);
    for (const [nx, nz] of NEIGHBORS_4) recomputeFlow(cm, x + nx, y, z + nz, fluid);
  }

  function recomputeFlow(cm, x, y, z, fluid): void {
    const block = getWorldBlock(cm, x, y, z);
    if (getFluidForBlock(block) !== fluid) return;
    const chunk = cm.get(worldToChunk(x), worldToChunk(z));
    if (!chunk) return;
    const newFlow = computeFlowDir(cm, x, y, z, fluid);
    const lx = worldToLocal(x),
      lz = worldToLocal(z);
    const oldFlow = chunk.getFluidFlow(lx, y, lz);
    if (oldFlow !== newFlow) {
      chunk.setFluidFlow(lx, y, lz, newFlow);
      markChunkForRemesh(cm, x, z);
    }
  }
  ```

- [ ] **Step 2: Hooker dans `flowRules.applyFlowRules`** : après chaque modification de niveau (tryFlowDown, spread, retract), appeler `recomputeFlowAround(cm, x, y, z, fluid)`.

- [ ] **Step 3: Test d'intégration**

  ```typescript
  // src/tests/fluid/sim/flowRules.test.ts
  it('sets flow direction after spreading horizontally', () => {
    const cm = mockCm();
    setSourceWater(cm, 0, 5, 0);
    runSimSteps(cm, 10);
    // L'eau s'est propagée vers l'est, vérifier que flow pointe vers l'est
    expect(cm.get(0, 0)!.getFluidFlow(1, 5, 0)).toBe(FLOW_E);
  });
  ```

- [ ] **Step 4: Run tests** : passent.

- [ ] **Step 5: Commit**
  ```bash
  git commit -am "feat(fluid): recompute flow direction after each sim update"
  ```

### Task 4.4 — Scan initial post-load (main thread)

**Files:**

- Modify: `src/world/chunkLoader.ts` (ou le fichier qui appelle `scheduleChunkFluidUpdates`)
- Modify: `src/world/fluid/sim/tickQueue.ts` (`scheduleChunkFluidUpdates`)

- [ ] **Step 1: Vérifier que `scheduleChunkFluidUpdates(chunk)` est bien appelé après que le worker renvoie le chunk** (cf. spec §3.3 — main thread uniquement).

- [ ] **Step 2: Le scan ajoute des updates pour chaque cellule de fluide adjacente à de l'air ou à un bord de chunk** (déjà en place dans la version actuelle).

- [ ] **Step 3: Test smoke** : `pnpm dev`, ouvrir le debug screen (F3), confirmer qu'on peut afficher la flowDir d'une cellule d'eau (utiliser un hook debug si besoin, mais ne pas committer le hook).

- [ ] **Step 4: Commit** (s'il y a eu des changements)
  ```bash
  git commit -am "feat(fluid): ensure flow direction scan happens post-load on main thread"
  ```

### Task 4.5 — Phase 4 cleanup

- [ ] `pnpm test` doit passer.
- [ ] `pnpm lint` doit passer.

**Critère de fin phase 4** : flowDir calculé correctement à chaque update, visible via debug screen, eau toujours cubique mais avec direction de courant stockée.

---

## Phase 5 — Mesh fluide

C'est la phase **la plus risquée**. Faire un commit fréquemment et tester visuellement à chaque sous-task.

### Task 5.1 — `cornerHeight.ts`

**Files:**

- Create: `src/world/fluid/mesh/cornerHeight.ts`
- Create: `src/tests/fluid/mesh/cornerHeight.test.ts`

- [ ] **Step 1: Écrire les tests failing**

  ```typescript
  // src/tests/fluid/mesh/cornerHeight.test.ts
  import { describe, it, expect } from 'vitest';
  import { cornerHeight } from '../../../world/fluid/mesh/cornerHeight';
  import { getFluidDef } from '../../../world/fluid/core/fluidRegistry';

  const WATER = getFluidDef('water')!;

  describe('cornerHeight', () => {
    it('returns 1.0 if any of the 4 cells has same fluid above (submerged)', () => {
      const cm = mockCmWithWaterAt([
        [0, 5, 0],
        [0, 6, 0],
      ]); // cell + above
      expect(cornerHeight(cm, 0, 5, 0, WATER)).toBe(1.0);
    });
    it('returns 0 if none of the 4 cells has the fluid', () => {
      const cm = mockCmEmpty();
      expect(cornerHeight(cm, 0, 5, 0, WATER)).toBe(0);
    });
    it('returns averaged height for partial neighborhood (level 15 → 1.0)', () => {
      const cm = mockCmWithWaterLevel(0, 5, 0, 15); // niveau 15 dans une seule cell
      // 1 cell sur 4 contribue, level=15 → (15/1 + 1)/16 = 1.0
      expect(cornerHeight(cm, 0, 5, 0, WATER)).toBeCloseTo(1.0, 5);
    });
    it('returns averaged height for partial neighborhood (level 7 → 0.5)', () => {
      const cm = mockCmWithWaterLevel(0, 5, 0, 7);
      // (7 + 1)/16 = 0.5
      expect(cornerHeight(cm, 0, 5, 0, WATER)).toBeCloseTo(0.5, 5);
    });
  });
  ```

- [ ] **Step 2: Run tests** : FAIL.

- [ ] **Step 3: Implémenter `cornerHeight`**

  ```typescript
  // src/world/fluid/mesh/cornerHeight.ts
  import type { ChunkManager } from '../../chunk/chunkManager';
  import type { FluidDef } from '../core/fluidDef';
  import { getFluidForBlock } from '../core/fluidRegistry';
  import { effectiveLevel, getWorldBlock } from '../core/fluidState';

  export function cornerHeight(
    cm: ChunkManager,
    x: number,
    y: number,
    z: number,
    fluid: FluidDef,
  ): number {
    const cells: ReadonlyArray<readonly [number, number]> = [
      [x - 1, z - 1],
      [x, z - 1],
      [x - 1, z],
      [x, z],
    ];
    let sumLevel = 0,
      count = 0,
      hasSubmerged = false;
    for (const [cx, cz] of cells) {
      if (getFluidForBlock(getWorldBlock(cm, cx, y + 1, cz)) === fluid) {
        hasSubmerged = true;
        break;
      }
      const lvl = effectiveLevel(cm, cx, y, cz, fluid);
      if (lvl > 0) {
        sumLevel += lvl;
        count++;
      }
    }
    if (hasSubmerged) return 1.0;
    if (count === 0) return 0;
    return Math.min(1.0, (sumLevel / count + 1) / 16);
  }
  ```

- [ ] **Step 4: Run tests** : passent.

- [ ] **Step 5: Commit**
  ```bash
  git commit -am "feat(fluid): implement cornerHeight with smoothed 4-cell averaging"
  ```

### Task 5.2 — `flowEncoding.ts` (helper de conversion flow → radians)

**Files:**

- Create: `src/world/fluid/mesh/flowEncoding.ts`

- [ ] **Step 1: Implémenter**

  ```typescript
  // src/world/fluid/mesh/flowEncoding.ts
  import { FLOW_STILL, FLOW_VECTORS } from '../core/fluidState';

  /** Retourne l'angle (radians) correspondant à une valeur FLOW_*,
   *  ou -1 si FLOW_STILL (encodage utilisé dans le vertex attribute). */
  export function flowToRadians(flow: number): number {
    if (flow === FLOW_STILL || flow >= FLOW_VECTORS.length) return -1;
    const [dx, dz] = FLOW_VECTORS[flow];
    return Math.atan2(dz, dx);
  }
  ```

- [ ] **Step 2: Commit**
  ```bash
  git commit -am "feat(fluid): add flowToRadians helper for vertex attribute encoding"
  ```

### Task 5.3 — `faceEmitter.ts` — top quad

**Files:**

- Create: `src/world/fluid/mesh/faceEmitter.ts`
- Test: pas de test isolé (le mesh complet est testé dans `fluidMesher.test.ts`)

- [ ] **Step 1: Définir le buffer**

  ```typescript
  export interface FluidMeshBuffers {
    positions: number[]; // 3 par vertex
    normals: number[];
    uvs: number[];
    levels: number[]; // 0..1
    flowAngles: number[]; // radians ou -1
    foam: number[]; // 0..1
    indices: number[];
  }

  export function makeBuffers(): FluidMeshBuffers {
    return {
      positions: [],
      normals: [],
      uvs: [],
      levels: [],
      flowAngles: [],
      foam: [],
      indices: [],
    };
  }
  ```

- [ ] **Step 2: Implémenter `emitTopQuad`**

  ```typescript
  export function emitTopQuad(
    buf: FluidMeshBuffers,
    x: number,
    y: number,
    z: number,
    h00: number,
    h10: number,
    h01: number,
    h11: number,
    level: number,
    flowAngle: number,
    foam: number,
  ): void {
    // 4 vertices : coins (x,z), (x+1,z), (x+1,z+1), (x,z+1)
    // Hauteur Y = y + cornerHeight
    const v0 = buf.positions.length / 3;
    buf.positions.push(x, y + h00, z, x + 1, y + h10, z, x + 1, y + h11, z + 1, x, y + h01, z + 1);
    for (let i = 0; i < 4; i++) buf.normals.push(0, 1, 0);
    buf.uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let i = 0; i < 4; i++) {
      buf.levels.push(level);
      buf.flowAngles.push(flowAngle);
      buf.foam.push(foam);
    }
    // 2 triangles : (0,1,2), (0,2,3)
    buf.indices.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
  }
  ```

- [ ] **Step 3: Commit**
  ```bash
  git commit -am "feat(fluid): implement emitTopQuad with corner heights"
  ```

### Task 5.4 — `faceEmitter.ts` — bottom et lateral quads

**Files:**

- Modify: `src/world/fluid/mesh/faceEmitter.ts`

- [ ] **Step 1: Implémenter `emitBottomQuad`** (face plate à y, normale -Y).

- [ ] **Step 2: Implémenter `emitLateralQuad`**

  ```typescript
  // dir = { dx, dz, normalIdx } indique quelle face latérale on émet
  // localHeights = [h00, h10, h01, h11] coins top de la cellule actuelle
  // neighborHeights = [hLeft, hRight] coins top de la cellule voisine (ou [0, 0] si vide)
  export function emitLateralQuad(
    buf: FluidMeshBuffers,
    x: number,
    y: number,
    z: number,
    dir: LateralDir,
    localHeights: readonly [number, number, number, number],
    neighborHeights: readonly [number, number],
    level: number,
    flowAngle: number,
    foam: number,
  ): void {
    // 4 vertices selon la direction
    // 2 vertices haut à la hauteur de localHeights pour les coins de l'arête
    // 2 vertices bas à y + neighborHeights (ou y si voisin vide)
    // Normale = (dir.dx, 0, dir.dz)
    // ... voir conventions de FACES_4_HORIZONTAL ci-dessous
  }

  export const FACES_4_HORIZONTAL = [
    { dx: 1, dz: 0, normalIdx: 0 }, // +X (east)
    { dx: -1, dz: 0, normalIdx: 1 }, // -X (west)
    { dx: 0, dz: 1, normalIdx: 2 }, // +Z (south)
    { dx: 0, dz: -1, normalIdx: 3 }, // -Z (north)
  ] as const;
  ```

  Détail des vertices pour la face `+X` (east) :
  - bottom-left : `(x+1, y, z)` à hauteur `neighborHeights[0]`
  - bottom-right : `(x+1, y, z+1)` à hauteur `neighborHeights[1]`
  - top-right : `(x+1, y + h11, z+1)`
  - top-left : `(x+1, y + h10, z)`

  Faire le même travail pour les 3 autres directions.

- [ ] **Step 3: Implémenter `needsLateralFace`**

  ```typescript
  /** Émettre la face si au moins un coin local est plus haut que le coin voisin correspondant. */
  export function needsLateralFace(
    local: readonly [number, number, number, number],
    nbHeights: readonly [number, number],
    dir: LateralDir,
  ): boolean {
    // sélectionner les 2 coins concernés selon dir
    // comparer chacun avec nbHeights[i]
    // si au moins un > → émettre
  }
  ```

- [ ] **Step 4: Commit**
  ```bash
  git commit -am "feat(fluid): implement bottom and lateral quad emitters"
  ```

### Task 5.5 — `fluidMesher.ts` orchestrateur

**Files:**

- Create: `src/world/fluid/mesh/fluidMesher.ts`
- Create: `src/tests/fluid/mesh/fluidMesher.test.ts`

- [ ] **Step 1: Écrire les tests failing**

  ```typescript
  // src/tests/fluid/mesh/fluidMesher.test.ts
  describe('buildFluidMesh', () => {
    it('returns empty mesh for a chunk with no fluid', () => {
      const chunk = new Chunk(0, 0);
      const mesh = buildFluidMesh(chunk, {}, WATER);
      expect(mesh.indices.length).toBe(0);
    });
    it('emits one top quad for a single saturated water cell with air above', () => {
      const chunk = new Chunk(0, 0);
      chunk.setBlock(0, 5, 0, BlockType.WATER);
      chunk.setFluidLevel(0, 5, 0, FLUID_LEVEL_MAX);
      const mesh = buildFluidMesh(chunk, {}, WATER);
      // 1 top + 4 lateral + 1 bottom = 6 quads = 24 vertices, 36 indices
      expect(mesh.indices.length).toBeGreaterThan(0);
    });
    it('does not emit top quad when same fluid above (fully submerged)', () => {
      const chunk = new Chunk(0, 0);
      chunk.setBlock(0, 5, 0, BlockType.WATER);
      chunk.setFluidLevel(0, 5, 0, 15);
      chunk.setBlock(0, 6, 0, BlockType.WATER);
      chunk.setFluidLevel(0, 6, 0, 15);
      const mesh = buildFluidMesh(chunk, {}, WATER);
      // Cellule du bas : pas de top (above is fluid), pas de bottom (below ?)
      // Compte attendu : 4 lateral + 1 bottom = 5 quads
      expect(countTopQuads(mesh)).toBe(0); // helper
    });
  });
  ```

- [ ] **Step 2: Run tests** : FAIL.

- [ ] **Step 3: Implémenter `buildFluidMesh`**

  ```typescript
  // src/world/fluid/mesh/fluidMesher.ts
  import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../../core/utils/constants';
  import type { Chunk } from '../../chunk/chunk';
  import type { FluidDef } from '../core/fluidDef';
  import { getFluidForBlock } from '../core/fluidRegistry';
  import type { NeighborChunks } from '../../meshing/greedyMesher';
  import { emitFluidCell } from './faceEmitter';
  import { makeBuffers, type FluidMeshBuffers } from './faceEmitter';

  export interface FluidMeshData {
    positions: Float32Array;
    normals: Float32Array;
    uvs: Float32Array;
    levels: Float32Array;
    flowAngles: Float32Array;
    foam: Float32Array;
    indices: Uint32Array;
  }

  export function buildFluidMesh(
    chunk: Chunk,
    neighbors: NeighborChunks,
    fluid: FluidDef,
  ): FluidMeshData {
    const buf = makeBuffers();
    const cm = chunkLikeAdapter(chunk, neighbors);
    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      for (let z = 0; z < CHUNK_DEPTH; z++) {
        for (let x = 0; x < CHUNK_WIDTH; x++) {
          const block = chunk.getBlock(x, y, z);
          if (getFluidForBlock(block) !== fluid) continue;
          emitFluidCell(buf, cm, chunk.cx, chunk.cz, x, y, z, fluid);
        }
      }
    }
    return finalize(buf);
  }
  ```

- [ ] **Step 4: Implémenter `chunkLikeAdapter`** (mock minimal de `ChunkManager` qui renvoie `chunk` ou les voisins).

- [ ] **Step 5: Implémenter `emitFluidCell`** dans `faceEmitter.ts` (cf. spec §7.3, intégrant les calls aux 3 emit\*Quad).

- [ ] **Step 6: Run tests** : passent.

- [ ] **Step 7: Commit**
  ```bash
  git commit -am "feat(fluid): implement buildFluidMesh orchestrator"
  ```

### Task 5.6 — Foam mask helper

**Files:**

- Modify: `src/world/fluid/mesh/faceEmitter.ts`

- [ ] **Step 1: Implémenter `foamMaskAt`**

  ```typescript
  const NEIGHBORS_8 = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];

  export function foamMaskAt(cm, wx: number, y: number, wz: number): number {
    for (const [dx, dz] of NEIGHBORS_8) {
      const b = getWorldBlock(cm, wx + dx, y, wz + dz);
      if (isSolid(b) && getFluidForBlock(b) === undefined) return 1.0;
    }
    return 0.0;
  }
  ```

  Utiliser `isSolid` depuis `blockRegistry.ts`.

- [ ] **Step 2: Brancher dans `emitFluidCell`** : `const foamMask = foamMaskAt(cm, wx, y, wz);`, passer aux 3 emit\*Quad.

- [ ] **Step 3: Commit**
  ```bash
  git commit -am "feat(fluid): add foam mask based on 8-neighbor solid presence"
  ```

### Task 5.7 — Retirer les faces d'eau du greedy mesher terrain

**Files:**

- Modify: `src/world/meshing/greedyMesher.ts`
- Modify: `src/world/meshing/meshBuilder.ts`
- Test: `src/tests/world/mesher.test.ts` (peut nécessiter update)

- [ ] **Step 1: Lire `greedyMesher.ts`** et identifier la branche qui émet des faces d'eau / fluides.

- [ ] **Step 2: Modifier la branche** : si `isFluid(block)`, **skip** entièrement (ne plus émettre rien dans le mesh terrain).

- [ ] **Step 3: Mettre à jour `meshBuilder.ts`** : `buildChunkMesh` doit retourner uniquement `MeshData` opaque (plus de split `{opaque, water}`).

- [ ] **Step 4: Mettre à jour les tests existants** qui s'attendaient à des faces d'eau dans le greedy mesher.

- [ ] **Step 5: Run tests** : passent.

- [ ] **Step 6: Commit**
  ```bash
  git commit -am "refactor(meshing): remove fluid faces from greedy mesher"
  ```

### Task 5.8 — `ChunkMeshManager` : gérer N meshes fluides par chunk

**Files:**

- Modify: `src/render/chunkMeshManager.ts`

- [ ] **Step 1: Lire `chunkMeshManager.ts`** pour comprendre la structure actuelle.

- [ ] **Step 2: Étendre la structure**

  ```typescript
  interface ChunkMeshSet {
    opaque: Mesh | null;
    fluids: Map<string, Mesh>; // fluidId → Mesh
  }
  ```

- [ ] **Step 3: Ajouter le listener `'FluidMeshed'`** :

  ```typescript
  bus.on('FluidMeshed', ({ cx, cz, fluidId, data }) => {
    uploadFluidMesh(`${cx},${cz}`, fluidId, data);
  });

  function uploadFluidMesh(key: string, fluidId: string, data: FluidMeshData): void {
    const set = ensureMeshSet(key);
    const existing = set.fluids.get(fluidId);
    if (data.indices.length === 0) {
      if (existing) {
        scene.remove(existing);
        disposeMesh(existing);
      }
      set.fluids.delete(fluidId);
      return;
    }
    const geometry = buildFluidBufferGeometry(data);
    const material = fluidMaterials.get(fluidId)!;
    const mesh = new Mesh(geometry, material);
    mesh.name = `fluid_${fluidId}_${key}`;
    if (existing) {
      scene.remove(existing);
      disposeMesh(existing);
    }
    scene.add(mesh);
    set.fluids.set(fluidId, mesh);
  }
  ```

- [ ] **Step 4: Adapter `disposeChunk`** pour disposer tous les meshes fluides.

- [ ] **Step 5: Au chunk load (handler `'ChunkLoaded'`)**, émettre `'FluidMeshed'` pour chaque fluide enregistré :

  ```typescript
  for (const fluid of allFluids()) {
    const data = buildFluidMesh(chunk, neighbors, fluid);
    bus.emit('FluidMeshed', { cx, cz, fluidId: fluid.id, data });
  }
  ```

- [ ] **Step 6: Run `pnpm dev`** : utiliser un placeholder material (cube blanc transparent) si phase 6 pas encore faite. L'eau doit être visible mais sans le bon shader.

- [ ] **Step 7: Commit**
  ```bash
  git commit -am "feat(render): chunkMeshManager handles N fluid meshes per chunk"
  ```

### Task 5.9 — Update `remeshQueue.ts` pour émettre `FluidMeshed` par fluide

**Files:**

- Modify: `src/world/fluid/mesh/remeshQueue.ts`

- [ ] **Step 1: Modifier `flushFluidRemesh`** pour qu'au lieu d'émettre `'ChunkMeshed'` (qui re-build le terrain inutilement), il émette `'FluidMeshed'` pour chaque fluide :

  ```typescript
  export function flushFluidRemesh(cm: ChunkManager, bus: EventBus): void {
    for (const key of pendingRemesh) {
      const [cx, cz] = key.split(',').map(Number);
      const chunk = cm.get(cx, cz);
      if (!chunk) continue;
      const neighbors = getNeighbors(cm, cx, cz);
      for (const fluid of allFluids()) {
        const data = buildFluidMesh(chunk, neighbors, fluid);
        bus.emit('FluidMeshed', { cx, cz, fluidId: fluid.id, data });
      }
    }
    pendingRemesh.clear();
  }
  ```

- [ ] **Step 2: Run tests** + smoke `pnpm dev`.

- [ ] **Step 3: Commit**
  ```bash
  git commit -am "feat(fluid): emit FluidMeshed per fluid on remesh flush"
  ```

### Task 5.10 — Phase 5 cleanup

- [ ] `pnpm test` doit passer.
- [ ] `pnpm lint` doit passer.
- [ ] **Smoke** : eau visible avec hauteur partielle (rivière en pente, surface à blocs visibles), placeholder shader.

**Critère de fin phase 5** : mesh fluide fonctionnel et déconnecté du greedy mesher terrain.

---

## Phase 6 — Shader fluide générique

### Task 6.1 — `fluid.vert.glsl`

**Files:**

- Create: `src/render/shaders/fluid/fluid.vert.glsl`

- [ ] **Step 1: Écrire le shader** (cf. spec §8.2 — copier intégralement).

- [ ] **Step 2: Vérifier que `vite-plugin-glsl` le détecte** (test : `pnpm build`, pas d'erreur).

- [ ] **Step 3: Commit**
  ```bash
  git commit -am "feat(render): add fluid.vert.glsl with parameterized waves"
  ```

### Task 6.2 — `fluid.frag.glsl`

**Files:**

- Create: `src/render/shaders/fluid/fluid.frag.glsl`

- [ ] **Step 1: Écrire le shader** (cf. spec §8.3 — copier intégralement).

- [ ] **Step 2: `pnpm build`** doit passer.

- [ ] **Step 3: Commit**
  ```bash
  git commit -am "feat(render): add fluid.frag.glsl with depth tint, foam, fresnel, emission"
  ```

### Task 6.3 — `fluidMaterial.ts` factory

**Files:**

- Create: `src/render/shaders/fluid/fluidMaterial.ts`
- Create: `src/tests/render/fluidMaterial.test.ts`

- [ ] **Step 1: Écrire les tests failing**

  ```typescript
  it('createFluidMaterial sets shallow/deep colors from FluidDef.visual', () => {
    const fluid = getFluidDef('water')!;
    const atlas = new THREE.Texture();
    const mat = createFluidMaterial(fluid, atlas);
    expect(mat.uniforms.uShallowColor.value.r).toBeCloseTo(0.3);
    expect(mat.uniforms.uDeepColor.value.r).toBeCloseTo(0.05);
    expect(mat.uniforms.uEmission.value).toBe(0);
    expect(mat.transparent).toBe(true);
  });
  it('lava material is opaque and emissive', () => {
    const lava = getFluidDef('lava')!;
    const mat = createFluidMaterial(lava, new THREE.Texture());
    expect(mat.uniforms.uEmission.value).toBe(1.0);
    expect(mat.transparent).toBe(false);
    expect(mat.depthWrite).toBe(true);
  });
  ```

- [ ] **Step 2: Implémenter `createFluidMaterial`** (cf. spec §8.1).

- [ ] **Step 3: Run tests** : passent.

- [ ] **Step 4: Commit**
  ```bash
  git commit -am "feat(render): add createFluidMaterial factory parameterized by FluidDef"
  ```

### Task 6.4 — Brancher les matériaux dans `chunkMeshManager`

**Files:**

- Modify: `src/render/chunkMeshManager.ts`
- Modify: `src/render/renderInit.ts`

- [ ] **Step 1: Dans `renderInit.ts`** : créer un matériau par fluide après le build de l'atlas :

  ```typescript
  const fluidMaterials = new Map<string, ShaderMaterial>();
  for (const fluid of allFluids()) {
    fluidMaterials.set(fluid.id, createFluidMaterial(fluid, atlas));
  }
  // Passer fluidMaterials à initChunkMeshManager(...)
  ```

- [ ] **Step 2: Dans `chunkMeshManager`** : utiliser ces matériaux dans `uploadFluidMesh` au lieu du placeholder.

- [ ] **Step 3: Brancher les uniforms partagés** : `uTime`, `uDaylight`, `uFog*` doivent être mis à jour chaque frame (dans `shaderUniforms.ts`). Itérer sur les matériaux fluides comme on le fait pour le terrain.

- [ ] **Step 4: `pnpm dev`** : l'eau doit apparaître bleue avec vagues et fresnel. La lave avec sa palette orange + glow.

- [ ] **Step 5: Commit**
  ```bash
  git commit -am "feat(render): wire fluid materials into chunkMeshManager and uniforms"
  ```

### Task 6.5 — Supprimer `water.{vert,frag}.glsl` et `terrainMaterial` water material

**Files:**

- Delete: `src/render/shaders/water.vert.glsl`
- Delete: `src/render/shaders/water.frag.glsl`
- Modify: `src/render/shaders/terrainMaterial.ts` (retirer `createWaterMaterial` et les références)
- Modify: tous les imports qui pointaient vers `water.{vert,frag}.glsl` ou `waterMaterial`

- [ ] **Step 1: Grep**

  ```bash
  grep -rn "water\.vert\|water\.frag\|waterMaterial\|createWaterMaterial" src --include="*.ts" --include="*.glsl"
  ```

- [ ] **Step 2: Supprimer les fichiers + références**.

- [ ] **Step 3: `pnpm build` + `pnpm test`** doivent passer.

- [ ] **Step 4: `pnpm dev`** : visuel doit rester correct.

- [ ] **Step 5: Commit**
  ```bash
  git commit -am "refactor(render): remove water.glsl and waterMaterial (replaced by fluid)"
  ```

### Task 6.6 — Phase 6 cleanup

- [ ] `pnpm test` doit passer.
- [ ] `pnpm lint` doit passer.
- [ ] **Smoke visuel** : eau bleue avec vagues et reflets, lave orange émissive avec vagues lentes.

**Critère de fin phase 6** : eau et lave rendues avec leur shader paramétré et leur palette respective.

---

## Phase 7 — Courants : pousser les entités

### Task 7.1 — `applyFlowPush` dans `fluidSystem`

**Files:**

- Modify: `src/gameplay/systems/fluidSystem.ts`
- Modify: `src/tests/gameplay/fluidSystem.test.ts`

- [ ] **Step 1: Écrire le test failing**

  ```typescript
  it('pushes entity in flow direction when in flowing water with current', () => {
    const cm = mockCmWithFlowingWater(0, 5, 0, FLOW_E, 15);
    const ecs = setupEcsWithEntity({ x: 0.5, y: 5.0, z: 0.5 });
    const sys = new FluidSystem(cm, ecs.bus);
    sys.update(1.0); // dt = 1s
    const v = velocities.get(ecs.player)!;
    expect(v.dx).toBeGreaterThan(0); // pushed east
    expect(v.dz).toBe(0);
  });
  it('does not push for lava (flow.enabled=false)', () => {
    const cm = mockCmWithLava(0, 5, 0);
    const ecs = setupEcsWithEntity({ x: 0.5, y: 5.0, z: 0.5 });
    new FluidSystem(cm, ecs.bus).update(1.0);
    expect(velocities.get(ecs.player)!.dx).toBe(0);
  });
  it('push strength scales with level (level 7 ≈ half level 15)', () => {
    const cm1 = mockCmWithFlowingWater(0, 5, 0, FLOW_E, 15);
    const cm2 = mockCmWithFlowingWater(0, 5, 0, FLOW_E, 7);
    // ... mesurer v.dx dans les deux cas, ratio ≈ 7/15
  });
  ```

- [ ] **Step 2: Run tests** : FAIL.

- [ ] **Step 3: Implémenter `applyFlowPush`**

  ```typescript
  import { FLOW_VECTORS, FLOW_STILL, FLUID_LEVEL_MAX } from '../../world/fluid/core/fluidState';
  import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';

  private applyFlowPush(
    v: Velocity, wx: number, wy: number, wz: number,
    fluid: FluidDef, dt: number,
  ): void {
    const chunk = this.cm.get(worldToChunk(wx), worldToChunk(wz));
    if (!chunk) return;
    const lx = worldToLocal(wx), lz = worldToLocal(wz);
    const flow = chunk.getFluidFlow(lx, wy, lz);
    if (flow === FLOW_STILL) return;
    const [dx, dz] = FLOW_VECTORS[flow];
    const levelNorm = chunk.getFluidLevel(lx, wy, lz) / FLUID_LEVEL_MAX;
    const strength = fluid.flow.pushStrength * levelNorm;
    v.dx += dx * strength * dt;
    v.dz += dz * strength * dt;
  }
  ```

- [ ] **Step 4: Appeler `applyFlowPush` dans `update()`**, après `applyDrag/Buoyancy/Damage`, conditionnellement à `fluid.flow.enabled`.

- [ ] **Step 5: Run tests** : passent.

- [ ] **Step 6: Smoke `pnpm dev`** : trouver une rivière, vérifier que le joueur dérive doucement quand il ne bouge pas.

- [ ] **Step 7: Commit**
  ```bash
  git commit -am "feat(gameplay): fluidSystem pushes entities along flow direction"
  ```

### Task 7.2 — Phase 7 cleanup

- [ ] `pnpm test` : tous verts.
- [ ] `pnpm lint` : pas d'erreur.

**Critère de fin phase 7** : joueur poussé par les courants dans les rivières.

---

## Phase 8 — Cleanup et docs

### Task 8.1 — Vérifier qu'aucun import ne pointe vers les anciens chemins

**Files:**

- Recherche globale

- [ ] **Step 1: Greps de vérification**

  ```bash
  grep -rn "fluid/fluidType\|fluid/fluidSimulation\|fluid/fluidTickQueue\|fluid/fluidInteractions\|fluid/fluidUtils\|water\.vert\|water\.frag\|waterMaterial" src --include="*.ts" --include="*.glsl"
  ```

  Expected: aucun match.

- [ ] **Step 2: Si match** : corriger.

- [ ] **Step 3: Commit (si changements)**
  ```bash
  git commit -am "chore(fluid): remove residual references to old fluid paths"
  ```

### Task 8.2 — Mettre à jour `docs/world.md`

**Files:**

- Modify: `docs/world.md`

- [ ] **Step 1: Section "5. Simulation de fluides"** : remplacer par la nouvelle architecture (`sim/simulation.ts`, `flowRules.ts`, `flowDirection.ts`, `tickQueue.ts`, `interactions.ts`) avec mention de la queue par budget temporel.

- [ ] **Step 2: Section "4. Meshing"** : retirer la mention "fluide" du greedy mesher. Ajouter une mention "le mesh fluide est traité séparément, voir `docs/fluid.md`".

- [ ] **Step 3: Section "1. Block system" / 5.1 Format** : changer le commentaire "0–8" en "0–15", mentionner les 4 bits flow.

- [ ] **Step 4: Commit**
  ```bash
  git commit -am "docs(world): update for fluid system rework"
  ```

### Task 8.3 — Mettre à jour `docs/render.md`

**Files:**

- Modify: `docs/render.md`

- [ ] **Step 1: Section "3. Shaders GLSL"** : remplacer "Shader eau" par "Shader fluide générique paramétré". Mentionner les uniforms paramétrés.

- [ ] **Step 2: Section "7. ChunkMeshManager"** : préciser que la structure gère N meshes fluides par chunk.

- [ ] **Step 3: Commit**
  ```bash
  git commit -am "docs(render): update for fluid shader and per-fluid mesh"
  ```

### Task 8.4 — Créer `docs/fluid.md`

**Files:**

- Create: `docs/fluid.md`

- [ ] **Step 1: Rédiger une doc dédiée au système de fluides** qui couvre :
  - vue d'ensemble (générique modulaire)
  - structure (core/sim/mesh + render/shaders/fluid)
  - `FluidDef` détaillé avec exemples water/lava
  - encodage state (4 bits level + 4 bits flow)
  - algorithme `computeFlowDir`
  - algorithme mesh hauteur partielle + cornerHeight
  - uniforms shader
  - extensibilité (ajouter un fluide en 5 lignes)
  - tests

- [ ] **Step 2: Ajouter `docs/fluid.md` au `docs/README.md`** dans la table des matières.

- [ ] **Step 3: Commit**
  ```bash
  git commit -am "docs: add fluid.md describing the new fluid system"
  ```

### Task 8.5 — Validation finale

- [ ] `pnpm test` : tous verts (compte de tests ≥ 1700 attendu avec les ajouts).
- [ ] `pnpm lint` : pas d'erreur.
- [ ] `pnpm build` : pas d'erreur, taille des chunks raisonnable.
- [ ] **Smoke** : `pnpm dev` ; créer un monde ; vérifier les checkpoints :
  - [ ] Eau visible avec hauteur partielle (rive en pente)
  - [ ] Lave visible avec palette orange et vagues lentes
  - [ ] Joueur dérive dans une rivière
  - [ ] Ajout d'un 3e fluide test (`registerFluid({...})`) le fait apparaître (test manuel rapide)
  - [ ] Anciens mondes affichent un badge "outdated"

**Critère de fin phase 8** : rework livré et documenté.

---

## Stratégie de rollback

Chaque phase est un merge d'une branche dédiée (`feat/fluid-phase-0`, `feat/fluid-phase-1`, ...). En cas de régression à la phase N+M, `git revert <merge-N>` annule proprement sans toucher aux autres phases.

## Tests : compte cible final

| Catégorie                                            | Tests ajoutés  |
| ---------------------------------------------------- | -------------- |
| `src/tests/fluid/core/fluidState.test.ts`            | ~8             |
| `src/tests/fluid/sim/flowDirection.test.ts`          | ~10            |
| `src/tests/fluid/sim/flowRules.test.ts`              | ~6 (extension) |
| `src/tests/fluid/mesh/cornerHeight.test.ts`          | ~5             |
| `src/tests/fluid/mesh/fluidMesher.test.ts`           | ~5             |
| `src/tests/render/fluidMaterial.test.ts`             | ~4             |
| `src/tests/gameplay/fluidSystem.test.ts` (extension) | ~3             |
| `src/tests/world/worldStorage.test.ts` (extension)   | ~2             |
| **Total ajouts**                                     | **~43 tests**  |

Cible : `pnpm test` passe avec **1706+ tests**.

## Phases — récap

| Phase                 | Tasks  | Risque | Temps estimé |
| --------------------- | ------ | ------ | ------------ |
| 0. Prep               | 4      | bas    | 1–2 h        |
| 1. Refactor structure | 7      | bas    | 2–3 h        |
| 2. FluidDef étendu    | 3      | bas    | 1–2 h        |
| 3. State encoding     | 6      | moyen  | 3–4 h        |
| 4. flowDirection      | 5      | moyen  | 2–3 h        |
| 5. Mesh fluide        | 10     | élevé  | 6–8 h        |
| 6. Shader             | 6      | moyen  | 3–4 h        |
| 7. Courants           | 2      | bas    | 1 h          |
| 8. Cleanup            | 5      | bas    | 1–2 h        |
| **Total**             | **48** | —      | **~20–30 h** |
