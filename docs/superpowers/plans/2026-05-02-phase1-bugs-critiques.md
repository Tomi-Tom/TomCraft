# Phase 1 — Bugs critiques & stabilité

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Éliminer les bugs bloquants et les fuites mémoire qui rendent le jeu instable, exploitable ou cassent des mécaniques entières (piston retract, redstone decay, light cross-chunk, exploits multijoueur).

**Architecture:** Quatre familles indépendantes (memory leaks, gameplay, world/storage, network/sécurité). Chaque famille TDD. Branche `phase1-bugs` après merge de Phase 0. Aucun refactor architectural ici — uniquement fixes ciblés. Phase 2 traitera les refactors structurants.

**Tech Stack:** TypeScript 5.6, Vitest 2.0, Three.js 0.170, IndexedDB, WebRTC.

**Pré-requis :** Phase 0 mergée. CI verte sur `main`.

---

## File Structure

### Famille 1.1 — Memory leaks

| Fichier                                 | Action                                                      |
| --------------------------------------- | ----------------------------------------------------------- |
| `src/core/ecs/system.ts`                | Modify (ajouter `init?` + `cleanup?` au type `System`)      |
| `src/core/ecs/world.ts`                 | Modify (call `init`/`cleanup` dans `add`/`clear`)           |
| `src/ui/utils/disposable.ts`            | Create (pattern Disposable)                                 |
| `src/ui/gameListeners.ts`               | Modify (utiliser Disposable)                                |
| `src/ui/pauseMenu.ts`                   | Modify (Disposable)                                         |
| `src/ui/settingsUI.ts`                  | Modify (Disposable)                                         |
| `src/ui/itemTooltip.ts`                 | Modify (Disposable + debounce)                              |
| `src/ui/hotbar.ts`                      | Modify (Disposable)                                         |
| `src/ui/inventoryUI.ts:81`              | Modify (cancel `previewRaf` dans close)                     |
| `src/render/postProcessing.ts`          | Modify (`disposePostProcessing`)                            |
| `src/audio/audioEngine.ts`              | Modify (pause/resume/source pool/dispose)                   |
| `src/game.ts`                           | Modify (call `audio.pause/resume`, `disposePostProcessing`) |
| `src/gameplay/systems/aiSystem.ts:69`   | Modify (`creeperHissed` cleanup on death)                   |
| `src/gameplay/systems/physicsSystem.ts` | Modify (`onLadderMap` cleanup)                              |

### Famille 1.2 — Bugs gameplay

| Fichier                                              | Action                                                 |
| ---------------------------------------------------- | ------------------------------------------------------ |
| `src/gameplay/systems/pistonSystem.ts`               | Modify (implémenter `retractPiston` + sticky)          |
| `src/gameplay/systems/redstoneSystem.ts`             | Modify (signal decay + reschedule on source removal)   |
| `src/gameplay/systems/blockInteraction.ts:36`        | Modify (`breakProgress` Map\<entity, …\>)              |
| `src/gameplay/systems/pathfinding.ts`                | Modify (`DEFAULT_MAX_LENGTH` 64→256, vertical hop > 1) |
| `src/gameplay/systems/combatSystem.ts`               | Modify (knockback clamp)                               |
| `src/gameplay/systems/behaviors/aiPathfinding.ts:68` | Modify (NaN guard `steerToward`)                       |
| `src/gameplay/systems/behaviors/aiEcosystem.ts:152`  | Modify (null-check post-lookup symbiosis)              |
| `src/tests/gameplay/piston.test.ts`                  | Extend (retract, sticky)                               |
| `src/tests/gameplay/redstone.test.ts`                | Extend (decay)                                         |
| `src/tests/gameplay/pathfinding.test.ts`             | Extend (long path, hop)                                |
| `src/tests/gameplay/combat.test.ts`                  | Extend (knockback clamp)                               |

### Famille 1.3 — Bugs world/storage

| Fichier                                  | Action                                                 |
| ---------------------------------------- | ------------------------------------------------------ |
| `src/world/lighting/lightMap.ts:78`      | Modify (forcer `neighbors` requis, BFS bidirectionnel) |
| `src/world/workers/chunkWorker.ts`       | Modify (passer neighbors)                              |
| `src/world/fluid/fluidSimulation.ts:130` | Modify (Y diagonale)                                   |
| `src/world/chunkLoader.ts:82`            | Modify (try/catch + chunk resident check)              |
| `src/world/storage/worldStorage.ts:6`    | Modify (`DB_VERSION` ↔ `CURRENT_SAVE_VERSION`)         |
| `src/world/storage/migrations.ts`        | Modify (real v1→v2 redstone migration)                 |
| `src/world/chunk/chunk.ts:77`            | Modify (`deserialize` valide taille buffer)            |
| `src/game.ts:178`                        | Modify (`await` auto-save + cancel on stop)            |
| `src/world/storage/worldStorage.ts`      | Modify (lock multi-tab via BroadcastChannel)           |

### Famille 1.4 — Network sécurité

| Fichier                                | Action                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `src/network/protocol.ts`              | Modify (validators `validatePlayerInput`, `validateBlockChange`, etc.) |
| `src/network/hostSystem.ts:81`         | Modify (validate avant store, rate-limit jump)                         |
| `src/network/hostSystem.ts:69`         | Modify (validate `BlockChange` coords/type)                            |
| `src/network/peerConnection.ts`        | Modify (rate-limit incoming)                                           |
| `src/tests/network/protocol.test.ts`   | Extend (validators)                                                    |
| `src/tests/network/hostSystem.test.ts` | Create (exploit suite)                                                 |

---

# Famille 1.1 — Memory leaks

## Task 1.1.1 — System lifecycle hooks (`init` / `cleanup`)

**API actuelle vérifiée :**

- `src/core/ecs/system.ts:1-4` : `interface System { readonly name: string; update(dt: number): void; }` — **`name` est requis**.
- `src/core/ecs/world.ts:29` : la méthode s'appelle `registerSystem(system)` (PAS `addSystem`). Pas de `clear()`.
- `src/core/ecs/system.ts:6-22` : `SystemScheduler.register(system)` push dans un array privé. Pas de cleanup.

**Files:**

- Modify: `src/core/ecs/system.ts`
- Modify: `src/core/ecs/world.ts`
- Test: `src/tests/core/ecs.test.ts`

- [ ] **Step 1 : Test failing**

Ajouter dans `src/tests/core/ecs.test.ts` :

```typescript
import { describe, it, expect, vi } from 'vitest';
import { EcsWorld } from '../../core/ecs/world';

it('calls system.init() at register and cleanup() on world.clear()', () => {
  const w = new EcsWorld();
  const initSpy = vi.fn();
  const cleanupSpy = vi.fn();
  w.registerSystem({
    name: 'test-sys',
    update: () => {},
    init: initSpy,
    cleanup: cleanupSpy,
  });
  expect(initSpy).toHaveBeenCalledTimes(1);
  w.clear();
  expect(cleanupSpy).toHaveBeenCalledTimes(1);
});

it('clear() empties the system list (next update is no-op)', () => {
  const w = new EcsWorld();
  const updateSpy = vi.fn();
  w.registerSystem({ name: 's', update: updateSpy });
  w.clear();
  w.update(0.016);
  expect(updateSpy).not.toHaveBeenCalled();
});
```

- [ ] **Step 2 : Run, expect FAIL** (TS error: `init`/`cleanup` not in `System`, et `EcsWorld` n'a pas `clear`)

```bash
pnpm test src/tests/core/ecs.test.ts
```

- [ ] **Step 3 : Étendre type `System`** (`src/core/ecs/system.ts`)

```typescript
export interface System {
  readonly name: string;
  update(dt: number): void;
  init?(): void;
  cleanup?(): void;
}
```

- [ ] **Step 4 : Étendre `SystemScheduler`** (`src/core/ecs/system.ts`)

```typescript
export class SystemScheduler {
  private systems: System[] = [];

  register(system: System): void {
    this.systems.push(system);
    system.init?.();
  }

  update(dt: number): void {
    for (const system of this.systems) {
      system.update(dt);
    }
  }

  clear(): void {
    for (const system of this.systems) {
      try {
        system.cleanup?.();
      } catch (e) {
        console.warn(`[ecs] cleanup failed for system "${system.name}":`, e);
      }
    }
    this.systems = [];
  }

  getAll(): readonly System[] {
    return this.systems;
  }
}
```

- [ ] **Step 5 : Étendre `EcsWorld`** (`src/core/ecs/world.ts`)

Ajouter méthode `clear()` qui délègue au scheduler :

```typescript
clear(): void {
  this.scheduler.clear();
}
```

- [ ] **Step 6 : Run PASS, commit**

```bash
pnpm test src/tests/core/ecs.test.ts
git add src/core/ecs/system.ts src/core/ecs/world.ts src/tests/core/ecs.test.ts
git commit -m "feat(ecs): add System.init/cleanup lifecycle hooks + EcsWorld.clear"
```

## Task 1.1.2 — Brancher `cleanup` côté Game

**Files:**

- Modify: `src/game.ts:97-115`

- [ ] **Step 1 : Appeler `world.clear()` dans `Game.stop()`**

Dans `Game.stop()`, avant `cleanupPlayerEntity` :

```typescript
this.ecsWorld.clear();
```

- [ ] **Step 2 : Vérifier qu'aucun system existant ne casse (ils n'ont pas `cleanup` → no-op).**

```bash
pnpm test && pnpm dev # smoke test in/out world
```

- [ ] **Step 3 : Commit**

```bash
git commit -am "fix(game): clear ECS systems on stop()"
```

## Task 1.1.3 — Disposable pattern UI

**Files:**

- Create: `src/ui/utils/disposable.ts`
- Test: `src/tests/ui/disposable.test.ts`

- [ ] **Step 1 : Test**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { createDisposer } from '../../ui/utils/disposable';

describe('createDisposer', () => {
  it('runs all registered disposers in reverse order', () => {
    const calls: string[] = [];
    const d = createDisposer();
    d.add(() => calls.push('a'));
    d.add(() => calls.push('b'));
    d.dispose();
    expect(calls).toEqual(['b', 'a']);
  });

  it('listen() registers + removes a DOM listener', () => {
    const el = document.createElement('div');
    const fn = vi.fn();
    const d = createDisposer();
    d.listen(el, 'click', fn);
    el.dispatchEvent(new Event('click'));
    d.dispose();
    el.dispatchEvent(new Event('click'));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not double-dispose', () => {
    const fn = vi.fn();
    const d = createDisposer();
    d.add(fn);
    d.dispose();
    d.dispose();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2 : Run FAIL → implémenter**

`src/ui/utils/disposable.ts` :

```typescript
export type Disposer = () => void;

export interface Disposable {
  add(fn: Disposer): void;
  listen<K extends keyof HTMLElementEventMap>(
    el: EventTarget,
    type: K | string,
    handler: EventListenerOrEventListenerObject,
    opts?: AddEventListenerOptions | boolean,
  ): void;
  dispose(): void;
}

export function createDisposer(): Disposable {
  const fns: Disposer[] = [];
  let disposed = false;
  return {
    add(fn) {
      if (!disposed) fns.push(fn);
    },
    listen(el, type, handler, opts) {
      el.addEventListener(type as string, handler, opts);
      this.add(() => el.removeEventListener(type as string, handler, opts));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      while (fns.length) {
        try {
          fns.pop()!();
        } catch (e) {
          console.warn('[disposable]', e);
        }
      }
    },
  };
}
```

- [ ] **Step 3 : Run PASS, commit**

```bash
pnpm test src/tests/ui/disposable.test.ts
git add -A && git commit -m "feat(ui): add Disposable utility"
```

## Task 1.1.4 — Migrer les UI listeners vers Disposable

**Files:** `src/ui/gameListeners.ts`, `src/ui/pauseMenu.ts`, `src/ui/settingsUI.ts`, `src/ui/itemTooltip.ts`, `src/ui/hotbar.ts`

Pour chacun :

- [ ] **Step 1 : Importer `createDisposer`**, instancier en module ou via class field.
- [ ] **Step 2 : Remplacer chaque `el.addEventListener(...)` par `disposer.listen(el, ...)`.**
- [ ] **Step 3 : Exporter une fonction `disposeXxx(): void` qui appelle `disposer.dispose()`.**
- [ ] **Step 4 : Appeler ces dispose depuis `Game.stop()`** (créer `disposeUIBindings()` dans `gameListeners.ts` qui dispose toutes les UI-globales).
- [ ] **Step 5 : Critère pass automatable** : créer un test `src/tests/ui/listenerLeaks.test.ts` qui :
  ```typescript
  it('after dispose, no listener stays attached on document', () => {
    const before = (document as any).__listenerCount?.() ?? 0;
    setupUIBindings(); // appelle gameListeners.setupListeners(...)
    disposeUIBindings();
    const after = (document as any).__listenerCount?.() ?? 0;
    expect(after).toBe(before);
  });
  ```
  Pour compter, monkey-patch `document.addEventListener` en setup test (jsdom).
- [ ] **Step 6 : Smoke test : démarrer/arrêter un monde 10 fois → vérifier dans DevTools → Memory → Heap snapshot que les listeners ne s'accumulent pas.**
- [ ] **Step 7 : Commit par fichier**, ex: `git commit -am "fix(ui): cleanup gameListeners on dispose"`

## Task 1.1.5 — Cancel `previewRaf` dans `InventoryUI.close()`

**Files:** `src/ui/inventoryUI.ts:72-81`

- [ ] **Step 1 : Lire la zone, ajouter `cancelAnimationFrame(this.previewRaf)` dans `close()` (ou `dispose()`).**
- [ ] **Step 2 : Test manuel : open/close inventory rapidement (50×) → no growth.**
- [ ] **Step 3 : Commit `fix(ui): cancel preview RAF on inventory close`.**

## Task 1.1.6 — `disposePostProcessing()`

**Files:** `src/render/postProcessing.ts`

- [ ] **Step 1 : Localiser allocations** (`new THREE.WebGLRenderTarget`, `new ShaderMaterial`, etc.).
- [ ] **Step 2 : Implémenter** :

```typescript
export function disposePostProcessing(pp: PostProcessing): void {
  pp.rtA.dispose();
  pp.rtB.dispose();
  pp.bloomMaterial.dispose();
  pp.godRaysMaterial.dispose();
  pp.compositeMaterial.dispose();
  pp.fullscreenGeom.dispose();
}
```

- [ ] **Step 3 : Appeler depuis `disposeRenderSystems(rs)`** (`src/render/gameRenderer.ts`).
- [ ] **Step 4 : Smoke test :** start/stop 5×, vérifier `WebGL contexts` ne fuient pas (Chrome → about:gpu, ou `renderer.info`).
- [ ] **Step 5 : Commit `fix(render): dispose post-processing GPU resources`.**

## Task 1.1.7 — AudioContext pause/resume + source pool + dispose

**Files:**

- Modify: `src/audio/audioEngine.ts`
- Modify: `src/game.ts:147-150` (setPaused)
- Test: `src/tests/audio/audioEngine.test.ts` (Create)

- [ ] **Step 1 : Tests** (`vitest` + jsdom — mocker `AudioContext`).

```typescript
it('pauseAudio() suspends the context, resumeAudio() resumes', async () => {
  initAudioEngine();
  await resumeAudio();
  expect(getCtx()?.state).toBe('running');
  await pauseAudio();
  expect(getCtx()?.state).toBe('suspended');
});

it('disposeAllSources() disconnects active BufferSources', () => {
  /* spawn 3 sources via playBuffer, dispose, expect 0 active */
});
```

- [ ] **Step 2 : Implémenter `pauseAudio() / resumeAudio() / disposeAllSources()` dans `audioEngine.ts`.**
- [ ] **Step 3 : Garder une `Set<AudioBufferSourceNode>` active**, supprimer `onended`.
- [ ] **Step 4 : Brancher dans `Game.setPaused(p)`** : `p ? pauseAudio() : resumeAudio()`.
- [ ] **Step 5 : Brancher `disposeAllSources()` dans `Game.stop()`.**
- [ ] **Step 6 : Smoke test : pause menu → ambient music s'arrête. Reprendre → repart.**
- [ ] **Step 7 : Commit `fix(audio): pause/resume context with game; dispose sources`.**

## Task 1.1.8 — `creeperHissed` Set cleanup

**Files:** `src/gameplay/systems/aiSystem.ts:69`

- [ ] **Step 1 : Remplacer** `Set<number>` par `WeakRef<…>` n'est pas applicable (entity = number primitif). Donc : écouter `EntityDied` event et supprimer.
- [ ] **Step 2 : Dans `registerCoreSystems`** (où on init AI), s'abonner à `entityDied` event et appeler `creeperHissed.delete(entity)`.
- [ ] **Step 3 : Aussi clear sur `cleanup()` du système AI (Task 1.1.1).**
- [ ] **Step 4 : Test** : spawn creeper, simuler death event, expect Set vide.
- [ ] **Step 5 : Commit `fix(ai): cleanup creeperHissed on death`.**

## Task 1.1.9 — `onLadderMap` cleanup

**Files:** `src/gameplay/systems/physicsSystem.ts`

- [ ] **Step 1 : Localiser `onLadderMap`. Ajouter écouteur `EntityDespawned` qui appelle `onLadderMap.delete(entity)`.**
- [ ] **Step 2 : Aussi vider sur cleanup du système.**
- [ ] **Step 3 : Test rapide.**
- [ ] **Step 4 : Commit.**

---

# Famille 1.2 — Bugs gameplay

## Task 1.2.1 — Test coverage `retractPiston` + edge cases

**Note importante :** Vérification du code → `retractPiston()` **existe déjà** à `src/gameplay/systems/pistonSystem.ts:122-166` et `onPistonPowerChange()` à `:169-182` l'appelle correctement. La logique sticky-pull, IMMOVABLE check, OOB check et remesh sont déjà implémentés. **Le bug initial est faux.**

**Cependant**, vérification de `src/tests/gameplay/piston.test.ts` montre que **seul `tryExtendPiston` est testé**. Aucun test pour `retractPiston`, aucun test des edge cases (boundaries de chunks, bloc adjacent qui est lui-même un piston/redstone, OOB y<0). Cette tâche reste pertinente **transformée en couverture tests**.

**Files:**

- Test: `src/tests/gameplay/piston.test.ts` (Extend)

- [ ] **Step 1 : Lire les tests existants** pour suivre la même fixture (mock ChunkManager + EventBus).

```bash
pnpm test src/tests/gameplay/piston.test.ts
```

- [ ] **Step 2 : Ajouter tests régression `retractPiston`**

```typescript
import { tryExtendPiston, retractPiston, onPistonPowerChange } from '...';

describe('retractPiston', () => {
  it('removes piston head and leaves AIR when no sticky', () => {
    // setup piston extended, head at +z
    // retractPiston(...)
    // expect block at head pos === AIR
  });

  it('sticky piston pulls adjacent block back into head position', () => {
    // setup sticky piston extended, head at +z, block 2 ahead
    // retractPiston(...)
    // expect head pos === pulled block, pull pos === AIR
  });

  it('sticky piston with AIR ahead leaves AIR (no pull)', () => {
    /* ... */
  });

  it('sticky piston refuses to pull IMMOVABLE block (BEDROCK/OBSIDIAN)', () => {
    /* ... */
  });

  it('sticky piston with pull pos OOB (y<0 or y>=CHUNK_HEIGHT) leaves head AIR (no crash)', () => {
    /* ... */
  });

  it('does nothing when no PISTON_HEAD adjacent (already retracted)', () => {
    /* ... */
  });

  it('emits ChunkDirty for both head chunk and pull chunk if cross-boundary', () => {
    /* ... */
  });
});

describe('onPistonPowerChange', () => {
  it('calls tryExtendPiston when powered=true', () => {
    /* spy */
  });
  it('calls retractPiston when powered=false', () => {
    /* spy */
  });
});
```

- [ ] **Step 3 : Run, vérifier que tous PASS** (le code marche déjà — si un test fail, c'est un vrai bug à fixer).

- [ ] **Step 4 : Si l'un des edge cases révèle un bug réel** (ex: `retractPiston` ne gère pas correctement `pullBlock` qui est lui-même un piston extended), corriger le code source.

- [ ] **Step 5 : Commit**

```bash
git add src/tests/gameplay/piston.test.ts src/gameplay/systems/pistonSystem.ts
git commit -m "test(piston): add coverage for retractPiston + edge cases"
```

## Task 1.2.2 — Redstone signal decay

**Files:** `src/gameplay/systems/redstoneSystem.ts`

- [ ] **Step 1 : Test failing**

```typescript
it('signal drops to 0 when source (lever) is removed', () => {
  /* lever ON powers wire → expect 15 ; remove lever → expect 0 next tick */
});
```

- [ ] **Step 2 : Algorithme :**
  - À chaque update redstone d'une cellule, si **aucune source de signal active dans le voisinage** (15-step BFS), forcer `signal = 0`.
  - Reschedule le `BlockUpdateScheduler` sur les voisins quand une source disparaît.
- [ ] **Step 3 : Implémentation** : ajouter `recomputeSignalsFrom(x, y, z)` lors de placement/casse de levers/torches.
- [ ] **Step 4 : Run PASS, commit `fix(redstone): decay signal when source removed`.**

## Task 1.2.3 — `breakProgress` per entity

**Files:** `src/gameplay/systems/blockInteraction.ts:36`

- [ ] **Step 1 : Test multi-joueur conceptuel** — 2 entities cassent 2 blocs différents en parallèle, chaque progress isolé.
- [ ] **Step 2 : Remplacer** `let breakProgress = …` (module-level) par `const breakProgress = new Map<number /*entity*/, BreakState>()`.
- [ ] **Step 3 : Adapter `tickBreaking(entity, dt)` et `startBreaking(entity, x,y,z)`.**
- [ ] **Step 4 : Brancher la cleanup `EntityDied` → `breakProgress.delete(entity)`.**
- [ ] **Step 5 : Run all gameplay tests, commit `fix(blockInteraction): bind break progress to entity`.**

## Task 1.2.4 — Pathfinding > 64 + saut vertical > 1

**Files:** `src/gameplay/systems/pathfinding.ts`

- [ ] **Step 1 : Test : path A→B distant de 120 blocs trouvable.**
- [ ] **Step 2 : `DEFAULT_MAX_LENGTH = 64` → `256`** (ou paramétrer par type de mob).
- [ ] **Step 3 : `expandNeighbors`/`expandLevel` : autoriser delta Y `[-3, +1]` pour les mobs avec composant `JumpSkill`.**
- [ ] **Step 4 : Vérifier non-régression sur tests existants. Commit `fix(pathfinding): widen range and vertical hop`.**

## Task 1.2.5 — Knockback clamp

**Files:** `src/gameplay/systems/combatSystem.ts`

- [ ] **Step 1 : Test : `applyKnockback(entity, hugeForce)` → vélocité bornée à ±20 m/s.**
- [ ] **Step 2 : Constante `MAX_KNOCKBACK_VELOCITY = 20` ; `clamp(vel.dx, -M, M)` etc.**
- [ ] **Step 3 : Commit.**

## ~~Task 1.2.6~~ — DROPPED (`steerToward` guard déjà présent)

**Vérification :** `src/gameplay/systems/behaviors/aiPathfinding.ts:78` contient déjà `if (d < 0.001) return;` avant l'`atan2`. Quand `dx=dz=0`, `Math.atan2(0,0)` retourne `0` (pas NaN) en JavaScript de toute façon. Aucun bug à corriger.

**Action :** test régression facultatif si on veut figer le comportement (1 ligne dans `aiState.test.ts` ou nouveau `pathfinding.test.ts`). Sinon supprimer la tâche.

## ~~Task 1.2.7~~ — DROPPED (symbiosis null-check déjà présent)

**Vérification :** `src/gameplay/systems/behaviors/aiEcosystem.ts` :

- `'ride'` case (ligne 149-158) : `if (partnerTf) { … } else { enterIdle(ai); }` ✅
- `'pollinate'` case (ligne 162-171) : utilise `st.block` (statique, pas d'entité), pas de race possible ✅
- `'school'` case (ligne 175-186) : `if (partnerTf) { … }` ✅

Toutes les branches sont déjà sûres. Aucun bug à corriger.

**Action :** ajouter test régression si désiré, sinon supprimer la tâche.

---

# Famille 1.3 — Bugs world / storage

## Task 1.3.1 — Cross-chunk light propagation

**Files:**

- Modify: `src/world/lighting/lightMap.ts:78`
- Modify: `src/world/workers/chunkWorker.ts`
- Modify: `src/world/chunkLoader.ts`
- Test: `src/tests/world/lighting.test.ts`

- [ ] **Step 1 : Test failing** : 2 chunks adjacents, source de lumière au bord A → niveau >0 dans B à la frontière, niveau symétrique B→A.
- [ ] **Step 2 : Modifier** `propagateLight(chunk, neighbors)` : `neighbors` devient **requis** (4 voisins minimum). BFS itère cross-border.
- [ ] **Step 3 : Dans `chunkLoader.handleChunkGenerated`** : récupérer les voisins déjà chargés dans le `ChunkManager` et les passer.
- [ ] **Step 4 : Pour chunks déjà chargés**, après ajout d'un nouveau voisin, redécencher `propagateLight` sur les bords des voisins (un événement `ChunkAdded`).
- [ ] **Step 5 : Run test PASS. Smoke test : creuser un trou à la frontière → lumière propagée correctement.**
- [ ] **Step 6 : Commit `fix(lighting): bidirectional cross-chunk propagation`.**

## Task 1.3.2 — Fluide eau Y diagonale

**Files:** `src/world/fluid/fluidSimulation.ts:130`

- [ ] **Step 1 : Test : eau bloquée Y-1 avec voisin Y diagonal → ne reste pas coincée infiniment.**
- [ ] **Step 2 : `spreadOntoWaterSurface()` : étendre vérifs aux 4 voisins horizontaux à Y+0 ET Y-1, pas seulement Y+0.**
- [ ] **Step 3 : Commit.**

## Task 1.3.3 — Race `chunkLoader.applyPatches`

**Files:** `src/world/chunkLoader.ts:82`

- [ ] **Step 1 : Wrap try/catch** + check `chunkManager.has(cx, cz)` avant `applyPatches`.
- [ ] **Step 2 : Si chunk unloaded entre worker resp et handler, log warn et drop patches (ne pas crash).**
- [ ] **Step 3 : Test : simuler unload pendant pending, expect no throw, no patch applied.**
- [ ] **Step 4 : Commit.**

## Task 1.3.4 — `DB_VERSION` ↔ `CURRENT_SAVE_VERSION` sync + migrations réelles

**Files:**

- Modify: `src/world/storage/worldStorage.ts:6` (`DB_VERSION`)
- Modify: `src/world/storage/migrations.ts` (`CURRENT_SAVE_VERSION`)
- Test: `src/tests/world/migrations.test.ts`

**Audit préalable obligatoire (Step 0) :**

1. Lire chaque PR/commit qui a bumped `DB_VERSION` (1→2, 2→3, 3→4) pour comprendre **ce qui a changé** (schema IndexedDB ? enum block IDs ? format chunk ?).
2. Si aucune migration codée pour ces transitions, **DB_VERSION est suspect** — peut-être bumped sans justification. Décider :
   - (a) Aligner `DB_VERSION` à `CURRENT_SAVE_VERSION = 2` (downgrade DB version) — RISQUE : peut casser `onupgradeneeded` pour utilisateurs existants en v3/v4.
   - (b) Garder `DB_VERSION = 4`, bumper `CURRENT_SAVE_VERSION` à 4, écrire les migrations réellement nécessaires (idéal mais demande de connaître les vrais changements).
   - (c) Documenter le mismatch comme intentionnel et passer.

- [ ] **Step 1 : Faire l'audit ci-dessus**, choisir (a), (b) ou (c). Documenter dans un commit `chore(storage): document save/db versioning history`.
- [ ] **Step 2 : Selon choix, implémenter migrations** :
  - Si (b) : v0→v1 add `version` field ; v1→v2 redstone enum (no-op si append-only) ; v2→v3 et v3→v4 selon vrais diffs.
  - Si (a) : juste rebaisser DB_VERSION (transitionnel, à justifier).
- [ ] **Step 3 : Tests round-trip** : monde v1 chargé → save converti → reload v2 OK. Future-version detection : monde v5 chargé → reject avec message `"Save trop récente, mettez à jour le jeu"` (pas silent loss).
- [ ] **Step 4 : Commit `fix(storage): align DB_VERSION and CURRENT_SAVE_VERSION + real migrations`.**

## Task 1.3.5 — `Chunk.deserialize` valide la taille buffer

**Files:** `src/world/chunk/chunk.ts:77-89`

- [ ] **Step 1 : Test : `deserialize(0,0, smallBuf=Uint8Array(100))` doit lever `ChunkCorruptedError`.**
- [ ] **Step 2 : Implémenter** :

```typescript
const expected = CHUNK_WIDTH * CHUNK_HEIGHT * CHUNK_DEPTH;
if (buffer.byteLength !== expected) {
  throw new ChunkCorruptedError(`expected ${expected} bytes, got ${buffer.byteLength}`);
}
```

- [ ] **Step 3 : Côté `loadChunk` (`worldStorage`)** : try/catch, fallback sur regen si corrompu.
- [ ] **Step 4 : Commit.**

## Task 1.3.6 — Auto-save `await` + cancel en stop

**Files:** `src/game.ts:177-187, 97-115`

- [ ] **Step 1 : Tracker `currentAutoSave: Promise<void> | null`.**
- [ ] **Step 2 : Avant lancer auto-save, vérifier qu'aucune n'est en cours (`if (currentAutoSave) return;`).**
- [ ] **Step 3 : Dans `stop()`, await `currentAutoSave` avant `saveGame` final, et try/catch global.**
- [ ] **Step 4 : Si saveGame final fail, afficher toast (utiliser `showSaveIndicator`-like, mais erreur).**
- [ ] **Step 5 : Test : forcer auto-save en cours → stop → save final OK, pas d'erreur silencieuse.**
- [ ] **Step 6 : Commit `fix(save): await pending auto-save and surface stop() errors`.**

## Task 1.3.7 — Multi-tab lock via BroadcastChannel

**Files:** `src/world/storage/worldStorage.ts`

- [ ] **Step 1 : À l'ouverture d'un monde, créer `new BroadcastChannel('tomcraft:world:' + worldId)`.**
- [ ] **Step 2 : Au mount, envoyer `{type:'claim', tabId}` ; si on reçoit `{type:'claim'}` d'un autre tab dans les 200ms, refuser le load (afficher modal "monde déjà ouvert dans un autre onglet").**
- [ ] **Step 3 : Avant chaque save, émettre `{type:'savePing'}` ; si un autre tab répond `{type:'busy'}`, abort et log.**
- [ ] **Step 4 : Test (jsdom + manual mock BroadcastChannel).**
- [ ] **Step 5 : Commit `fix(storage): prevent multi-tab world corruption via BroadcastChannel`.**

---

# Famille 1.4 — Network sécurité

## Task 1.4.1 — Validators dans `protocol.ts`

**Note :** `src/tests/network/` n'existe pas encore. Phase 0 Task 0.10 le crée déjà avec `src/tests/network/protocol.test.ts`. Si Phase 0 a été mergée, étendre ce fichier ; sinon créer.

**Files:** `src/network/protocol.ts`, `src/tests/network/protocol.test.ts` (Create or Extend selon état Phase 0)

- [ ] **Step 1 : Tests**

```typescript
describe('validatePlayerInput', () => {
  it('accepts a valid input', () => {
    /* ... */
  });
  it('rejects non-finite rx/ry', () => {
    /* NaN, Infinity */
  });
  it('clamps rx/ry into [-π, π] / [-π/2, π/2]', () => {
    /* ... */
  });
  it('rejects hotbarSlot out of [0..8]', () => {
    /* ... */
  });
  it('returns null on missing fields', () => {
    /* ... */
  });
});

describe('validateBlockChange', () => {
  it('rejects coordinates outside [-30M, 30M]', () => {
    /* ... */
  });
  it('rejects unknown blockType', () => {
    /* ... */
  });
});
```

- [ ] **Step 2 : Implémenter** :

```typescript
export function validatePlayerInput(raw: unknown): PlayerInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (m.type !== MsgType.PLAYER_INPUT) return null;
  for (const k of ['forward', 'backward', 'left', 'right', 'jump', 'sprint', 'crouch', 'attack']) {
    if (typeof m[k] !== 'boolean') return null;
  }
  const rx = Number(m.rx),
    ry = Number(m.ry);
  if (!Number.isFinite(rx) || !Number.isFinite(ry)) return null;
  const slot = Number(m.hotbarSlot);
  if (!Number.isInteger(slot) || slot < 0 || slot > 8) return null;
  return {
    type: MsgType.PLAYER_INPUT,
    forward: m.forward as boolean,
    backward: m.backward as boolean,
    left: m.left as boolean,
    right: m.right as boolean,
    jump: m.jump as boolean,
    sprint: m.sprint as boolean,
    crouch: m.crouch as boolean,
    attack: m.attack as boolean,
    rx: clamp(rx, -Math.PI, Math.PI),
    ry: clamp(ry, -Math.PI / 2, Math.PI / 2),
    hotbarSlot: slot,
  };
}

const WORLD_BOUND = 30_000_000;
export function validateBlockChange(
  raw: unknown,
  knownBlockTypes: Set<number>,
): BlockChange | null {
  // similar pattern, check coords range + blockType in set
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
```

- [ ] **Step 3 : Run PASS, commit `feat(net): add strict validators for incoming messages`.**

## Task 1.4.2 — Brancher validators côté host

**Files:** `src/network/hostSystem.ts:69-88`

- [ ] **Step 1 : Dans `handleHostMessage`** : passer `msg` brut, valider via `validatePlayerInput / validateBlockChange / validateChat` avant de stocker / rebroadcast.
- [ ] **Step 2 : Si invalide, log warn `[host] dropped invalid msg from ${peerId}` (ne pas trust input).**
- [ ] **Step 3 : Tests dans `src/tests/network/hostSystem.test.ts` (Create) — exploit suite : NaN, oversize chat, hotbarSlot 999, coord 1e12, etc.**
- [ ] **Step 4 : Commit `fix(net): validate all guest messages on host`.**

## Task 1.4.3 — Rate limit jump

**Files:** `src/network/hostSystem.ts:91-136`

- [ ] **Step 1 : Tracker `lastJumpAt: Map<peerId, number>` ; ne convertir `input.jump → vel.dy = 6.5` que si `now - last > 250ms`.**
- [ ] **Step 2 : Test : envoyer 100 inputs avec jump=true en 1s → vel.dy doit être appliqué ≤4 fois.**
- [ ] **Step 3 : Commit.**

## Task 1.4.4 — Rate limit incoming peer

**Files:** `src/network/peerConnection.ts`

- [ ] **Step 1 : Token bucket par peer (ex: 50 messages/sec).**
- [ ] **Step 2 : Au-delà, drop message + log.**
- [ ] **Step 3 : Test.**
- [ ] **Step 4 : Commit `fix(net): rate-limit incoming per peer`.**

---

## Verification finale Phase 1

```bash
pnpm install --frozen-lockfile
pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build
```

Smoke checklist :

- [ ] Démarrer/arrêter un monde 10× → `performance.memory` stable (DevTools).
- [ ] Piston extend + retract OK, sticky pull OK.
- [ ] Lever ON → wire allumé. Casser le lever → wire éteint dans la frame suivante.
- [ ] Mob mob lointain (>100 blocs) chasse correctement.
- [ ] Creuser un trou à la frontière de chunk → lumière propage.
- [ ] Save/load v2 OK, v3 reject avec modal.
- [ ] Multijoueur : envoyer chat 1000 chars → tronqué à 256. Spam 200 inputs/s → drop. NaN rx/ry → drop.

## Estimation effort

| Famille                | Effort      |
| ---------------------- | ----------- |
| 1.1 Memory leaks       | 1.5 jour    |
| 1.2 Bugs gameplay      | 1.5 jour    |
| 1.3 Bugs world/storage | 2 jours     |
| 1.4 Network sécurité   | 1 jour      |
| **Total Phase 1**      | **6 jours** |

---

## Next phase

→ `2026-05-02-phase2-refactors-architecturaux.md` — ComponentRegistry, EntityFactory, découpage `game.ts`, data-driven blocks/biomes, mesher greedy réel, UI unification, protocol versionné.
