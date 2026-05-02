# Phase 2 — Refactors architecturaux

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformer une codebase qui marche en codebase qui **scale** : data-driven blocks/biomes/items/mobs, ECS robuste avec lifecycle, `game.ts` découplé, mesher vraiment greedy, UI uniformisée, protocol réseau versionné/binaire. Aucune nouvelle feature visible : pure dette technique structurante.

**Architecture:** Dix chantiers, chacun avec impact transversal. Tous les chantiers sont **comportement-préservant** : aucun changement de gameplay observable. La couverture tests passe à >80% sur les modules touchés. Branche `phase2-refactors`. Commits granulaires.

**Tech Stack:** TypeScript 5.6, Vitest 2.0, Three.js 0.170, Web Workers, IndexedDB.

**Pré-requis :** Phases 0+1 mergées. CI verte. Lifecycle `System.init/cleanup` (Task 1.1.1) en place.

---

## File Structure (chantiers majeurs)

| Chantier                                                   | Fichiers principaux                                                                                                                                                                     |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 ComponentRegistry + EntityFactory                      | `src/core/ecs/componentRegistry.ts` (new), `src/gameplay/entityFactory.ts` (new), `src/gameplay/playerEntity.ts` (rewrite), `src/gameSave.ts` (rewrite), `src/gameHelpers.ts` (rewrite) |
| 2.2 ItemRegistry + ItemTag system                          | `src/gameplay/data/itemRegistry.ts` (new), `src/gameplay/data/itemTags.ts` (new), refactor crafting/loot/armor/food maps                                                                |
| 2.3 BlockRegistry data-driven                              | `src/world/block/blockRegistry.ts` (new), `src/world/block/blockProperties.ts` (rename/move), JSON definitions                                                                          |
| 2.4 BiomeRegistry data-driven                              | `src/world/generation/biomeRegistry.ts` (new), modules de génération                                                                                                                    |
| 2.5 Découper `game.ts`                                     | `src/game/gameState.ts`, `src/game/gameTickEngine.ts`, `src/game/gameLoopController.ts`, `src/game/gameOrchestrator.ts` (new), `src/game.ts` → re-export                                |
| 2.6 Mesher vraiment greedy                                 | `src/world/meshing/greedyMesher.ts` (rewrite), benchmark suite                                                                                                                          |
| 2.7 Worker pool backpressure                               | `src/world/workers/workerPool.ts` (rewrite)                                                                                                                                             |
| 2.8 Render découplé du gameplay                            | `src/render/gameRenderer.ts` (refactor signatures)                                                                                                                                      |
| 2.9 UI unification (Slot/Grid/Modal)                       | `src/ui/components/slot.ts`, `src/ui/components/inventoryGrid.ts`, `src/ui/components/modalStack.ts` (new)                                                                              |
| 2.10 Network protocol v2 binaire + versionné + ENTITY_SYNC | `src/network/protocol.ts` (rewrite), `src/network/codec.ts` (new), `src/network/hostSystem.ts`, `src/network/guestSystem.ts`                                                            |
| 2.11 (bonus) Mob mesh builder factory                      | `src/render/systems/mobMeshBuilders/factory.ts` (new), data JSON                                                                                                                        |
| 2.12 (bonus) Behavior registry IA                          | `src/gameplay/systems/behaviorRegistry.ts` (new)                                                                                                                                        |
| 2.13 (bonus) Shader dedup                                  | `src/render/shaders/lighting.glsl.inc` (new)                                                                                                                                            |

---

# Chantier 2.1 — ComponentRegistry + EntityFactory

**Problème :** 10+ callsites font `transforms.set(e, …); inventories.set(e, …); …` manuellement. Risque d'oublier un component → bug silencieux. Source de vérité éparpillée entre `playerEntity.ts`, `gameSave.ts`, `gameHelpers.ts`.

## Task 2.1.1 — ComponentRegistry

**Files:**

- Create: `src/core/ecs/componentRegistry.ts`
- Test: `src/tests/core/componentRegistry.test.ts`

- [ ] **Step 1 : Test failing**

```typescript
import { describe, it, expect } from 'vitest';
import { ComponentStore } from '../../core/ecs/component';
import { ComponentRegistry, defineArchetype } from '../../core/ecs/componentRegistry';

describe('ComponentRegistry', () => {
  it('spawn() initializes all archetype components', () => {
    const transforms = new ComponentStore<{ x: number }>();
    const healths = new ComponentStore<{ hp: number }>();
    const PlayerArchetype = defineArchetype('Player', {
      transform: { store: transforms, init: () => ({ x: 0 }) },
      health: { store: healths, init: () => ({ hp: 20 }) },
    });
    const reg = new ComponentRegistry();
    reg.register(PlayerArchetype);
    const e = reg.spawn(7, 'Player');
    expect(e).toBe(7);
    expect(transforms.get(7)).toEqual({ x: 0 });
    expect(healths.get(7)).toEqual({ hp: 20 });
  });

  it('despawn() removes all components', () => {
    /* ... */
  });
  it('validate(entity) returns false if a component is missing', () => {
    /* ... */
  });
});
```

- [ ] **Step 2 : Run FAIL → Implémenter**

```typescript
export interface ComponentSpec<T> {
  store: ComponentStore<T>;
  init: () => T;
}
export interface Archetype {
  name: string;
  specs: Record<string, ComponentSpec<unknown>>;
}
export function defineArchetype(
  name: string,
  specs: Record<string, ComponentSpec<unknown>>,
): Archetype {
  return { name, specs };
}

export class ComponentRegistry {
  private archetypes = new Map<string, Archetype>();
  register(a: Archetype): void {
    this.archetypes.set(a.name, a);
  }
  spawn(entity: number, name: string): number {
    const a = this.archetypes.get(name);
    if (!a) throw new Error(`unknown archetype ${name}`);
    for (const spec of Object.values(a.specs)) spec.store.set(entity, spec.init());
    return entity;
  }
  despawn(entity: number, name: string): void {
    const a = this.archetypes.get(name);
    if (!a) return;
    for (const spec of Object.values(a.specs)) spec.store.delete(entity);
  }
  validate(entity: number, name: string): boolean {
    const a = this.archetypes.get(name);
    if (!a) return false;
    return Object.values(a.specs).every((s) => s.store.has(entity));
  }
}
```

- [ ] **Step 3 : Run PASS, commit `feat(ecs): add ComponentRegistry + Archetype`.**

## Task 2.1.2 — EntityFactory

**Files:**

- Create: `src/gameplay/entityFactory.ts`
- Modify: `src/gameplay/playerEntity.ts`
- Test: `src/tests/gameplay/entityFactory.test.ts`

- [ ] **Step 1 : Définir tous les archetypes** (Player, Mob, Projectile, ItemDrop, FallingBlock) dans `entityFactory.ts`.
- [ ] **Step 2 : Helpers explicites** : `createPlayer(world, opts)`, `createMob(world, type, pos)`, `createProjectile(world, …)`, etc. Ces helpers font `world.allocEntity()` puis `registry.spawn(e, 'Player')` puis appliquent les overrides (position initiale, mob type).
- [ ] **Step 3 : Réécrire `spawnPlayerEntity` / `cleanupPlayerEntity`** comme thin wrappers sur les helpers.
- [ ] **Step 4 : Migrer `gameSave.applyComponents`** → utiliser `registry.validate(entity, 'Player')` puis appliquer overrides.
- [ ] **Step 5 : Migrer `gameHelpers.teleportToSpawn` / `resetPlayerStats`** → ne plus toucher directement aux stores ; passer par helpers `setPlayerPosition(e, x,y,z)`, `resetPlayerVitals(e)`.
- [ ] **Step 6 : Tests : spawn → vérifier tous les components présents ; despawn → vérifier tous absents.**
- [ ] **Step 7 : Commit `refactor(gameplay): centralize entity creation via EntityFactory`.**

---

# Chantier 2.2 — ItemRegistry + ItemTag system

**Problème :** 200+ refs hardcodées `BlockType.OAK_PLANKS`, `BlockType.BIRCH_PLANKS`. Recipes dupliquées par essence de bois. Aucun stack-size enforcement, aucun max durability central.

## Task 2.2.1 — ItemTag enum + ITEM_TAGS map

**Files:**

- Create: `src/gameplay/data/itemTags.ts`
- Test: `src/tests/gameplay/itemTags.test.ts`

- [ ] **Step 1 : Enum `ItemTag`** : `WOOD, PLANKS, LOG, LEAVES, INGOT, ORE, STONE, GLASS, FOOD, TOOL, ARMOR_*, REDSTONE, …`.
- [ ] **Step 2 : `ITEM_TAGS: Map<BlockType, ReadonlySet<ItemTag>>`** rempli explicitement (~300 entrées, mais réutilisable partout après).
- [ ] **Step 3 : Helpers `hasTag(item, tag)`, `itemsWithTag(tag): BlockType[]`**.
- [ ] **Step 4 : Tests : oak_planks ∈ PLANKS, iron_pickaxe ∈ TOOL, etc.**
- [ ] **Step 5 : Commit `feat(items): add ItemTag system`.**

## Task 2.2.2 — Recipe tagged ingredients

**Files:**

- Modify: `src/gameplay/crafting/recipe.ts`
- Modify: `src/gameplay/crafting/craftingResolver.ts`
- Modify: `src/gameplay/crafting/toolRecipes.ts`, `armorRecipes.ts`, `miscRecipes.ts`, `redstoneRecipes.ts`

- [ ] **Step 1 : Étendre `Recipe.grid`** : cellule = `BlockType | { tag: ItemTag } | null`.
- [ ] **Step 2 : `craftingResolver.matchCell(input, expected)`** : si `expected` est un tag, accepter tout item ayant ce tag.
- [ ] **Step 3 : Réécrire les 16 recettes d'outils** en `{tag: PLANKS}` au lieu d'enregistrer 5× la même recette.
- [ ] **Step 4 : Tests : recipe pickaxe en birch planks marche ; recipe accepte mix oak/birch.**
- [ ] **Step 5 : Commit `refactor(crafting): use ItemTag for recipe ingredients (-300 LOC)`.**

## Task 2.2.3 — ItemRegistry (stack size, max durability, rarity, tooltip)

**Files:**

- Create: `src/gameplay/data/itemRegistry.ts`
- Modify: `src/gameplay/components/inventory.ts` (utiliser `getStackSize(item)`)

- [ ] **Step 1 : Interface** :

```typescript
export interface ItemProperties {
  id: BlockType;
  name: string;
  stackSize: number; // default 64
  maxDurability?: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic';
  tooltip?: string;
}
export const ITEMS = new Map<BlockType, ItemProperties>();
export function defineItem(p: ItemProperties): void {
  ITEMS.set(p.id, p);
}
export function getItem(id: BlockType): ItemProperties {
  return ITEMS.get(id) ?? { id, name: 'Unknown', stackSize: 64, rarity: 'common' };
}
```

- [ ] **Step 2 : Bootstrap `defineAllItems()`** dans `itemRegistry/bootstrap.ts` (split par catégorie : `defineWoodItems`, `defineToolItems`, etc.).
- [ ] **Step 3 : Migrer `armorRecipes` ARMOR_POINTS / ARMOR_DURABILITY → `itemRegistry`** (+ écrire un helper `getArmor(id)` qui regarde le registry).
- [ ] **Step 4 : Migrer `foodValues.FOOD_VALUES` → registry.**
- [ ] **Step 5 : Inventory `addItem(item, count)`** consulte `getItem(item).stackSize`.
- [ ] **Step 6 : Tests overflow : `addItem(diamond, 100)` → 1 stack de 64 + 1 stack de 36.**
- [ ] **Step 7 : Commit `refactor(items): centralize item properties in ItemRegistry`.**

---

# Chantier 2.3 — BlockRegistry data-driven

**Problème :** propriétés (isSolid, isTransparent, hardness, drop) dispersées dans `blockRegistry.ts`, `blockEvents.ts`, `blockDependents.ts`. `customBlockGeometry` switch case sur enum.

## Task 2.3.1 — `BlockProperties` + registry

**Files:**

- Create: `src/world/block/blockProperties.ts`
- Modify: `src/world/block/blockRegistry.ts` (becomes registry pattern)

- [ ] **Step 1 :**

```typescript
export interface BlockProperties {
  id: BlockType;
  isSolid: boolean;
  isTransparent: boolean;
  hardness: number; // 0 = instant break
  toolTag?: ItemTag; // required tool tag for drop
  drops?: { item: BlockType; min: number; max: number }[];
  lightEmission?: number; // 0..15
  geometry: 'cube' | 'cross' | 'fluid' | 'custom';
  customGeomBuilder?: string; // key into geometry registry
  textureFaces: Record<'top' | 'bottom' | 'north' | 'south' | 'east' | 'west', number>;
}
export const BLOCKS = new Map<BlockType, BlockProperties>();
export function defineBlock(p: BlockProperties): void {
  BLOCKS.set(p.id, p);
}
export function getBlock(id: BlockType): BlockProperties {
  /* throw if unknown */
}
```

- [ ] **Step 2 : Bootstrap dans `bootstrap/blocks/<category>.ts`** (woods, ores, fluids, redstone, foliage, custom).
- [ ] **Step 3 : Remplacer dans `blockEvents` / `blockDependents` les conditions ad-hoc par `getBlock(id).isSolid` etc.**
- [ ] **Step 4 : Geometry registry** : `geometryBuilders: Map<string, (chunk, x,y,z, meta, out) => void>` ; `customBlockGeometry` boucle iterate `BLOCKS` au lieu de switch.
- [ ] **Step 5 : Tests : ajouter un nouveau bloc test (`MITHRIL = 999`) avec `defineBlock(...)` → mesher l'affiche correctement, drop OK, sans toucher mesher/blockEvents.**
- [ ] **Step 6 : Commit `refactor(world): data-driven BlockRegistry`.**

---

# Chantier 2.4 — BiomeRegistry data-driven

**Files:**

- Create: `src/world/generation/biomeRegistry.ts`
- Modify: `src/world/generation/columnFiller.ts`, `terrainGenerator.ts`, `treeGenerator.ts`

- [ ] **Step 1 : Interface** : `BiomeProperties { id, name, noiseProfile {…}, surfaceBlock, subSurfaceBlock, decorations: {tree?: TreeKind, flora?: FloraKind, mobs: MobType[] } }`.
- [ ] **Step 2 : Bootstrap** dans `bootstrap/biomes.ts` (plains, forest, desert, taiga, etc.).
- [ ] **Step 3 : `columnFiller`** lit `getBiome(id).surfaceBlock` au lieu de switch hardcoded.
- [ ] **Step 4 : `treeGenerator`** réutilise une factory `buildTree(kind, ...)` indexée par `BiomeProperties.decorations.tree`.
- [ ] **Step 5 : Tests : nouveau biome (`SAVANNA`) ajouté via `defineBiome(...)` génère correctement.**
- [ ] **Step 6 : Commit.**

---

# Chantier 2.5 — Découper `game.ts` (God Object 216 LOC)

**Files:**

- Create: `src/game/gameState.ts`, `src/game/gameTickEngine.ts`, `src/game/gameLoopController.ts`, `src/game/gameOrchestrator.ts`
- Modify: `src/game.ts` → simple façade qui ré-exporte `Game` (pour ne pas casser les imports `from './game'`)

## Découpage

```
GameState         := { ecs, chunks, events, loader, save, hotbar, audio }
GameTickEngine    := runTicks(state, dt) — fixed timestep
GameLoopController:= RAF loop, FPS limiter, paused state
GameOrchestrator  := wires render/audio/multiplayer/save side-effects
Game              := façade orchestrant les 4
```

- [ ] **Step 1 : Extraire `GameState`** comme record passé partout. Aucun comportement, juste data.
- [ ] **Step 2 : Extraire `runTicks(state, dt)`** dans `GameTickEngine` (fonction pure).
- [ ] **Step 3 : Extraire `loop()`** dans `GameLoopController` (gère RAF + FPS limit).
- [ ] **Step 4 : `GameOrchestrator`** : init/start/stop appellent les 3 sous-modules.
- [ ] **Step 5 : `game.ts`** réduit à <80 LOC : juste re-export `Game = GameOrchestrator`.
- [ ] **Step 6 : Tests : monter `GameState` minimal en jsdom, run 10 ticks, vérifier ECS update + save trigger.**
- [ ] **Step 7 : Commit `refactor(game): split God Object into State/Tick/Loop/Orchestrator`.**

---

# Chantier 2.6 — Mesher vraiment greedy (quad merging)

**Problème :** `greedyMesher.ts:365` fait du **face culling** + emit par bloc, **pas** du greedy meshing. Un mur 16×64 = 1024 quads au lieu de 1.

## Task 2.6.1 — Benchmark baseline

**Files:**

- Create: `src/tests/world/mesher.bench.ts` (Vitest bench API)

- [ ] **Step 1 : Bench `greedyMesh(solidChunk16x64x16)` actuel** → mesurer `vertCount`, `time`.
- [ ] **Step 2 : Bench `greedyMesh(checkerboardChunk)`** → vertCount élevé attendu (cas worst).
- [ ] **Step 3 : Commit baseline `chore(mesher): add benchmarks`.**

## Task 2.6.2 — Implémentation greedy (Smith 2006)

- [ ] **Step 1 : Lire le post Mikola Lysenko sur greedy meshing** (référence canonique).
- [ ] **Step 2 : Refactor `greedyMesh()`** :
  - Pour chaque axe (X, Y, Z), pour chaque slice perpendiculaire, construire un masque 2D `Int32Array` (face id ou 0).
  - Itérer le masque, pour chaque cellule non-vide, étendre quad au max possible (W×H), zéro les cellules consommées, émettre un seul quad pour ce W×H.
- [ ] **Step 3 : Préserver AO + tile index** : encoder dans le masque (32 bits = tileIndex<<8 | aoCorners).
- [ ] **Step 4 : Tests existants doivent passer** (mesher.test.ts).
- [ ] **Step 5 : Bench : vérifier `vertCount` -50% à -80% sur cas dense, temps comparable ou meilleur.**
- [ ] **Step 6 : Commit `perf(mesher): real greedy quad merging (-50% to -80% verts)`.**

## Task 2.6.3 — Pool `columnsData`

- [ ] **Step 1 : `columnsPool.ts`** : `acquire() → ColumnsData`, `release(d)`.
- [ ] **Step 2 : Brancher dans `terrainGenerator`** : alloc une fois, recycler.
- [ ] **Step 3 : Bench mémoire (heap snapshot avant/après).**
- [ ] **Step 4 : Commit.**

---

# Chantier 2.7 — Worker pool backpressure

**Files:** `src/world/workers/workerPool.ts`

- [ ] **Step 1 : `pending: Map<id, Request>` borné à 256.**
- [ ] **Step 2 : Si full + nouveau request : reject le plus ancien (LRU), warn.**
- [ ] **Step 3 : Round-robin → least-loaded** (worker avec `inflight` minimal).
- [ ] **Step 4 : Tests : flood 1000 requests, vérifier `pending.size <= 256`, anciens rejected proprement.**
- [ ] **Step 5 : Commit `fix(workers): bounded pending queue + least-loaded scheduling`.**

---

# Chantier 2.8 — Render découplé du gameplay

**Files:** `src/render/gameRenderer.ts`

- [ ] **Step 1 : Identifier toutes les imports de `gameplay/` ou `world/` depuis `render/gameRenderer.ts`** (`getDaylightFactor`, `getWorldBlock`, etc.).
- [ ] **Step 2 : Définir interface `RenderInputs`** : `{ daylightFactor, sunDir, fogColor, playerPos, playerEyeBlockId, … }`.
- [ ] **Step 3 : `drawFrame(rs, inputs)`** au lieu de `drawFrame(rs, ecs, chunks, dt, transform)`. L'orchestrator construit `inputs` et appelle `drawFrame`.
- [ ] **Step 4 : `underwaterEffect`** prend `eyeBlockId` injecté au lieu de `getWorldBlock(cm, …)`.
- [ ] **Step 5 : Tests : render appelable sans ECS (mocker `RenderInputs` minimal).**
- [ ] **Step 6 : Commit `refactor(render): pure inputs, no gameplay/world imports`.**

---

# Chantier 2.9 — UI unification

## Task 2.9.1 — `Slot` component unique

**Files:**

- Create: `src/ui/components/slot.ts`
- Delete: `src/ui/slotRenderer.ts`, `src/ui/inventorySlotBuilder.ts`, `src/ui/craftingTableBuilder.ts`, `src/ui/furnaceHelpers.mkSlot`
- Modify: tous les UI consommateurs

- [ ] **Step 1 : Interface** :

```typescript
export interface SlotConfig {
  kind: 'inv' | 'hotbar' | 'craft' | 'output' | 'fuel' | 'armor' | 'enchant';
  index: number;
  getData(): { item: BlockType | null; count: number; durability?: number } | null;
  onLeftClick?(ev: MouseEvent): void;
  onRightClick?(ev: MouseEvent): void;
  onShiftClick?(ev: MouseEvent): void;
  tooltipEl?: HTMLElement;
}
export function createSlot(cfg: SlotConfig, disposer: Disposable): HTMLElement {
  /* ... */
}
export function refreshSlot(el: HTMLElement, cfg: SlotConfig): void {
  /* ... */
}
```

- [ ] **Step 2 : Implémentation unique** qui couvre tous les cas (varie par `cfg.kind`).
- [ ] **Step 3 : Migrer un par un les écrans** (commit par écran : inventoryUI, craftingTableUI, chestUI, furnaceUI, enchantUI, tradeUI).
- [ ] **Step 4 : Supprimer les anciens fichiers.**
- [ ] **Step 5 : `git diff --stat` pour vérifier ~-200 LOC.**
- [ ] **Step 6 : Smoke test exhaustif des 6 écrans.**
- [ ] **Step 7 : Commit final `refactor(ui): unify slot creation across 6 screens (-200 LOC)`.**

## Task 2.9.2 — `InventoryGrid` component

**Files:**

- Create: `src/ui/components/inventoryGrid.ts`

- [ ] **Step 1 : Config `InventoryGridConfig`** : `{ root, layout: { storage, hotbar, craft, … }, source: ()=>InventoryData, disposer }`.
- [ ] **Step 2 : `InventoryGrid` instancie les bons `Slot` selon layout, expose `refresh()`.**
- [ ] **Step 3 : Migrer `inventoryUI`, `chestUI`, `furnaceUI`, `enchantUI`, `tradeUI` pour utiliser ce composant. Constants `S0=0, SC=27, H0=27, HC=9` deviennent un `STANDARD_LAYOUT` exporté.**
- [ ] **Step 4 : Commit `refactor(ui): InventoryGrid component eliminates 6× duplication`.**

## Task 2.9.3 — `ModalStack` manager

**Files:**

- Create: `src/ui/components/modalStack.ts`

- [ ] **Step 1 : API** :

```typescript
class ModalStack {
  push(modal: Modal): void; // closes prev, focuses new
  pop(): void; // closes top, restores focus
  closeAll(): void;
  topIs(modal: Modal): boolean;
}
```

- [ ] **Step 2 : Tracker `previousFocus: HTMLElement|null` pour restore.**
- [ ] **Step 3 : Replace `pauseMenu.ts:35-46` boucle ad-hoc** par `modalStack.push/pop`.
- [ ] **Step 4 : Tous les UI panels (inventory, chest, …)** s'enregistrent via `push()` à open et `pop()` à close.
- [ ] **Step 5 : Tests : push 3 modals, pop, vérifier ordre.**
- [ ] **Step 6 : Commit.**

---

# Chantier 2.10 — Network protocol v2 (binaire + versionné + ENTITY_SYNC)

## Task 2.10.1 — Binary codec

**Files:**

- Create: `src/network/codec.ts`
- Test: `src/tests/network/codec.test.ts`

- [ ] **Step 1 : Tests round-trip** pour chaque MsgType.
- [ ] **Step 2 : Implémenter** `encode(msg): ArrayBuffer` / `decode(buf): NetMessage|null` avec `DataView`.
  - Premier byte = `version` (0x02), 2e byte = `MsgType`, payload binaire.
  - Strings = u16 length + UTF-8.
  - Booléens groupés en bitfield.
- [ ] **Step 3 : `MAX_MESSAGE_SIZE = 4096` byte cap.**
- [ ] **Step 4 : Bench encode/decode vs JSON ⇒ -70%.**
- [ ] **Step 5 : Commit `feat(net): binary codec v2 (versioned, -70% bandwidth)`.**

## Task 2.10.2 — Migration côté `peerConnection`

- [ ] **Step 1 : `dataChannel.send(encodeMessage(msg))` → `dataChannel.send(encode(msg))`.**
- [ ] **Step 2 : `onmessage` : `decode(ev.data)` retourne null si version mismatch → log + drop.**
- [ ] **Step 3 : Smoke test host+guest.**
- [ ] **Step 4 : Commit `refactor(net): switch DataChannel to binary codec`.**

## Task 2.10.3 — Implémenter `ENTITY_SYNC`

**Files:** `src/network/hostSystem.ts`, `src/network/guestSystem.ts`

- [ ] **Step 1 : Côté host** : à chaque `BROADCAST_INTERVAL`, queryer toutes les entités avec `mobTags`, sérialiser id+pos+ry+type, broadcast `ENTITY_SYNC`.
- [ ] **Step 2 : Côté guest** : `handleGuestMessage(ENTITY_SYNC)` → reconcile `remoteMobs: Map<id, RemoteMobState>` (interpolation).
- [ ] **Step 3 : `mobRenderSystem`** : si guest, rendre `remoteMobs` au lieu de `queryEntities([transforms, mobTags])`.
- [ ] **Step 4 : Smoke test : host spawn cow, guest doit voir la cow bouger.**
- [ ] **Step 5 : Commit `feat(net): implement ENTITY_SYNC for guest mob visibility`.**

---

# Chantier 2.11 (bonus) — Mob mesh builder factory

**Files:**

- Create: `src/render/systems/mobMeshBuilders/factory.ts`
- Create: `src/render/systems/mobMeshBuilders/data/*.json` (1 fichier par mob)

- [ ] **Step 1 : Définir schéma JSON `MobMeshDef`** (limbs, sizes, colors, anim hints).
- [ ] **Step 2 : `buildMobFromDef(def)` factory** consomme ces JSON, retourne `THREE.Group`.
- [ ] **Step 3 : Migrer 1 mob de chaque famille** (cow, zombie, wolf, snake) en JSON. Garder hardcoded les autres temporairement.
- [ ] **Step 4 : Une fois validé, migrer le reste.**
- [ ] **Step 5 : Supprimer `hostileMeshes.ts`, `passiveMeshes.ts`, etc. — gain ~1500 LOC.**
- [ ] **Step 6 : Commit `refactor(render): data-driven mob mesh factory`.**

---

# Chantier 2.12 (bonus) — Behavior registry IA

**Files:**

- Create: `src/gameplay/systems/behaviorRegistry.ts`
- Modify: `src/gameplay/systems/aiSystem.ts:418-484` (switch monolithique)

- [ ] **Step 1 : `Map<AiStateName, BehaviorFn>`** — chaque entrée encapsule `(ai, tf, vel, mob, ctx) => void`.
- [ ] **Step 2 : Remplacer le switch** par `registry.get(ai.state)?.(args)`.
- [ ] **Step 3 : Hunt styles → `huntStrategies: Map<HuntStyle, HuntStrategy>`** (Strategy pattern).
- [ ] **Step 4 : Brancher publication d'events `AiStateChanged` → audio listener** plutôt que `playCreeperHiss()` direct (découplage).
- [ ] **Step 5 : Tests : ajout d'un nouvel état `meditate` via `registry.register('meditate', myFn)` sans toucher aiSystem.ts.**
- [ ] **Step 6 : Commit `refactor(ai): registry-based behaviors, decouple audio`.**

---

# Chantier 2.13 (bonus) — Shader dedup

**Files:**

- Create: `src/render/shaders/lighting.glsl.inc`
- Modify: `src/render/shaders/terrain.frag.glsl`, `water.frag.glsl`

- [ ] **Step 1 : Extraire le bloc lighting + shadow** (dupliqué ~70 lignes) dans `lighting.glsl.inc`.
- [ ] **Step 2 : `vite-plugin-glsl` supporte les `#include`** : utiliser `#include "lighting.glsl.inc"` dans les deux frag.
- [ ] **Step 3 : Vérifier rendu pixel-pour-pixel identique** (compare screenshots avant/après).
- [ ] **Step 4 : Commit `refactor(shaders): dedup lighting block via include`.**

---

## Verification finale Phase 2

```bash
pnpm install --frozen-lockfile
pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build
```

Métriques cibles :

- `git diff --stat phase2-refactors..main` → **net négatif** sur `src/ui/`, `src/render/systems/mobMeshBuilders/`, `src/world/meshing/`.
- Coverage `src/core/`, `src/world/block/`, `src/gameplay/data/` ≥ 85%.
- Bench mesher : `vertCount` solidChunk -60% au moins.
- Bandwidth réseau : `du` sur capture WebRTC simulation ≥-65%.

Smoke checklist :

- [ ] Spawn player avec `EntityFactory` → tous components présents (`registry.validate(...) === true`).
- [ ] Crafting recipe pickaxe accepte mix oak/birch planks.
- [ ] Ajouter un bloc test via `defineBlock(...)` sans toucher mesher → mesher l'affiche.
- [ ] Save/load OK avec nouvelle architecture.
- [ ] Multijoueur : guest voit les mobs, bandwidth chute clairement (DevTools Network).

## Estimation effort

| Chantier                               | Effort        |
| -------------------------------------- | ------------- |
| 2.1 ComponentRegistry/Factory          | 1.5 j         |
| 2.2 ItemTag/Registry                   | 2 j           |
| 2.3 BlockRegistry data-driven          | 2 j           |
| 2.4 BiomeRegistry                      | 1 j           |
| 2.5 Découper game.ts                   | 2 j           |
| 2.6 Mesher greedy                      | 3 j           |
| 2.7 Worker pool                        | 0.5 j         |
| 2.8 Render découplé                    | 1 j           |
| 2.9 UI unification                     | 3 j           |
| 2.10 Network protocol v2 + ENTITY_SYNC | 2 j           |
| 2.11 Mob mesh factory (bonus)          | 2 j           |
| 2.12 Behavior registry (bonus)         | 1 j           |
| 2.13 Shader dedup (bonus)              | 0.5 j         |
| **Total Phase 2**                      | **~21 jours** |

---

## Next phase

→ `2026-05-02-phase3-performance.md` — GPU (bloom/SSAO/occlusion), CPU (vec3Pool généralisé, BFS ring buffer, spatialHash sphère), Storage (delta compression chunks).
