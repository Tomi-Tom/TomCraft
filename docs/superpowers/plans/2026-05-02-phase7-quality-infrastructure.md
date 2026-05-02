# Phase 7 — Quality infrastructure

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cimenter la qualité long-terme du projet : couverture tests cible 80% global / 95% core, tooling renforcé (coverage threshold, perf bench versionné, regen scripts CI-checked), docs complètes (audio, network, contributing, architecture mise à jour), onboarding contributeur ≤30min.

**Architecture:** Plutôt qu'une "phase finale", c'est un **mode opérationnel continu** : à exécuter en parallèle des phases gameplay (5) et multijoueur (6) pour ne pas accumuler de dette nouvelle. La structure est : (A) tests manquants critiques (couvrir les bugs trouvés en Phases 1-2), (B) tooling renforcé, (C) documentation à jour.

**Tech Stack:** Vitest 2.0 + coverage v8, ESLint 9, TypeDoc, MkDocs ou Docusaurus (optionnel), GitHub Actions.

**Pré-requis :** Phase 0 (CI en place). Idéalement entamée _en parallèle_ des Phases 1-6.

---

## File Structure

| Axe                    | Fichiers                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Tests manquants** | `src/tests/{core,audio,network,world,gameplay,ui}/...` (création nombreuse)                                                                                |
| **B. Tooling**         | `vitest.config.ts`, `eslint.config.js`, `package.json`, `.github/workflows/ci.yml`, `bench/runner.ts` (Phase 3)                                            |
| **C. Docs**            | `docs/architecture.md` (refresh), `docs/audio.md` (new), `docs/network.md` (new), `docs/contributing.md` (new), `docs/roadmap.md` (new), JSDoc public APIs |

---

# Axe A — Tests manquants critiques

## A.1 Core

| Module                                           | Coverage actuelle | Cible | Tests à ajouter                                         |
| ------------------------------------------------ | ----------------- | ----- | ------------------------------------------------------- |
| `core/math/aabb.ts`                              | 0%                | 100%  | `aabbFromCenter`, `aabbIntersects`, `aabbContainsPoint` |
| `core/math/vector3.ts`                           | 0%                | 100%  | `vec3Add/Sub/Scale/Length/Normalize`, edge zero/large   |
| `core/utils/pool.ts`                             | 0%                | 95%   | acquire/release cycle, reset, preallocate, auto-shrink  |
| `core/utils/spatialHash.ts`                      | déjà bon          | 100%  | sphère vs carré (Phase 3.2.4)                           |
| `core/ecs/componentRegistry.ts` (créé Phase 2.1) | 0%                | 95%   | spawn/despawn, validate                                 |

- [ ] **A.1.1 - A.1.5** : pour chaque fichier, créer test, viser 100% sur public API.

## A.2 Audio

Aucun test actuellement.

- [ ] **A.2.1 `audioEngine.test.ts`** : buffer cache (dedup load), procedural cache, channel busy tracking, pause/resume context (Phase 1.1.7).
- [ ] **A.2.2 `soundSystem.test.ts`** : event wiring (BlockBroken → playBuffer call), footstep polling, biome ambient switch.
- [ ] **A.2.3 `proceduralSounds.test.ts`** : generateNoise/generateTone determinism.

Cible coverage `src/audio/` ≥80%.

## A.3 Network

- [ ] **A.3.1 `protocol.test.ts`** : déjà créé Phase 0.10 + 1.4.1 (validators). Ajouter : codec round-trip (Phase 2.10.1).
- [ ] **A.3.2 `hostSystem.test.ts`** : exploit suite (Phase 1.4.2), broadcast PLAYER_STATE, ENTITY_SYNC, BLOCK_CHANGE.
- [ ] **A.3.3 `guestSystem.test.ts`** : interpolation, reconcile remote players + remote mobs.
- [ ] **A.3.4 `peerConnection.test.ts`** : mock RTC, reconnect (Phase 6.1.6), rate limit (Phase 1.4.4).
- [ ] **A.3.5 `pingPong.test.ts`** : RTT calc (Phase 6.2.6).
- [ ] **A.3.6 `snapshotEncoder.test.ts`** : delta round-trip (Phase 6.6.5).

Cible `src/network/` ≥85%.

## A.4 World

| Manque                                                     | Action                                                            |
| ---------------------------------------------------------- | ----------------------------------------------------------------- |
| Cross-chunk integration (gen → light → mesh → save → load) | A.4.1 — créer `src/tests/world/integration.test.ts`               |
| Perf bench mesher                                          | A.4.2 — `mesher.bench.ts` (Phase 3.1.1 — déjà prévu)              |
| Fluid stress (large body)                                  | A.4.3 — étendre `fluid.test.ts`                                   |
| Biome boundaries                                           | A.4.4 — étendre `biome.test.ts`                                   |
| Storage round-trip                                         | A.4.5 — `worldStorage.test.ts` (save chunk → load → assert equal) |
| Migrations réelles                                         | A.4.6 — étendre `migrations.test.ts` (Phase 1.3.4)                |
| Multi-tab race                                             | A.4.7 — `worldStorage.multitab.test.ts` (Phase 1.3.7)             |
| Chunk corrupted detect                                     | A.4.8 — étendre `chunk.test.ts` (Phase 1.3.5)                     |
| Worker pool backpressure                                   | A.4.9 — `workerPool.test.ts` (Phase 2.7)                          |

## A.5 Gameplay

| Manque                              | Action                                                              |
| ----------------------------------- | ------------------------------------------------------------------- |
| `hunger.test.ts` (absent)           | A.5.1 — exhaustion accum, regen, starve damage                      |
| `blockInteraction.test.ts` (absent) | A.5.2 — break progress per entity (Phase 1.2.3), drop loot, raycast |
| Piston retract + sticky             | A.5.3 — Phase 1.2.1 déjà                                            |
| Redstone decay                      | A.5.4 — Phase 1.2.2                                                 |
| Pathfinding long + hop              | A.5.5 — Phase 1.2.4                                                 |
| Knockback clamp                     | A.5.6 — Phase 1.2.5                                                 |
| Behaviors registry coverage         | A.5.7 — `behaviorRegistry.test.ts` (Phase 2.12)                     |
| Combat armor mitigation             | A.5.8 — étendre `combat.test.ts`                                    |
| Ladder physics + fall damage        | A.5.9 — étendre `physics.test.ts`                                   |
| Crafting rotation/overflow          | A.5.10 — étendre `crafting.test.ts` (Phase 2.2.2 + Phase 2.2.3)     |
| Smelting recipes                    | A.5.11 — `smelting.test.ts` (new)                                   |

## A.6 UI

Actuellement 0 test UI.

- [ ] **A.6.1 `slot.test.ts`** : créer slot, refresh, click handlers (jsdom).
- [ ] **A.6.2 `inventoryGrid.test.ts`** : layout, refresh, slot lookup.
- [ ] **A.6.3 `modalStack.test.ts`** : push/pop, focus restore.
- [ ] **A.6.4 `disposable.test.ts`** : Phase 1.1.3 déjà.
- [ ] **A.6.5 `keyboardNav.test.ts`** : tab cycle, arrows.
- [ ] **A.6.6 `tooltip.test.ts`** : debounce 300ms.

Cible `src/ui/` ≥60% (DOM testing reste laborieux).

---

# Axe B — Tooling

## B.1 Coverage thresholds

**Files:** `vitest.config.ts`

- [ ] **B.1.1 Ajouter** :

```typescript
test: {
  coverage: {
    provider: 'v8',
    thresholds: {
      lines: 70, functions: 70, branches: 60, statements: 70,
      'src/core/**': { lines: 90, functions: 90 },
      'src/network/**': { lines: 80 },
      'src/audio/**': { lines: 75 },
    },
    exclude: ['src/tests/**', 'src/render/shaders/**', 'src/main.ts'],
  },
},
```

- [ ] **B.1.2 CI fail si threshold non atteint.**
- [ ] **B.1.3 Commit `chore(test): enforce coverage thresholds in CI`.**

## B.2 ESLint strict

**Files:** `eslint.config.js`

- [ ] **B.2.1 Activer règles strictes** : `@typescript-eslint/no-floating-promises: error`, `prefer-const: error`, `no-console: warn` (sauf `console.warn|error`).
- [ ] **B.2.2 Réduire la whitelist `max-lines`** au fil des refactors Phase 2 (idéalement 200 LOC strict).
- [ ] **B.2.3 Commit progressif** par catégorie de violation.

## B.3 Bench infrastructure (Phase 3.1.1) versionné

- [ ] **B.3.1 CI run `pnpm perf` sur PR** et commenter delta vs baseline (action GitHub).
- [ ] **B.3.2 Garder dernier `bench/results/` du main** pour comparaison.
- [ ] **B.3.3 Alert si régression >10%.**

## B.4 Scripts npm complémentaires

**Files:** `package.json`

- [ ] **B.4.1 Ajouter** :

```json
{
  "test:core": "vitest run src/tests/core",
  "test:gameplay": "vitest run src/tests/gameplay",
  "test:network": "vitest run src/tests/network",
  "test:world": "vitest run src/tests/world",
  "test:ui": "vitest run src/tests/ui",
  "test:audio": "vitest run src/tests/audio",
  "test:integration": "vitest run src/tests/integration",
  "perf": "tsx bench/runner.ts",
  "verify": "pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build",
  "check-textures": "node scripts/check-textures-mapping.js",
  "check-sounds": "node scripts/check-sounds-mapping.js"
}
```

## B.5 Pre-commit (Husky) renforcé

**Files:** `.husky/pre-commit`

- [ ] **B.5.1 Actuel** : lint-staged + tsc + vitest.
- [ ] **B.5.2 Ajouter** : `pnpm check-textures` + `pnpm check-sounds` (vérifient cohérence assets ↔ mappings).
- [ ] **B.5.3 Cap `vitest run` à `--changed` pour rester rapide pré-commit.**

## B.6 GitHub Actions étendu

**Files:** `.github/workflows/ci.yml` (Phase 0.4 baseline)

- [ ] **B.6.1 Job `coverage`** : run + upload Codecov.
- [ ] **B.6.2 Job `bench`** : run + comment PR si régression >10%.
- [ ] **B.6.3 Job `e2e`** (optionnel) : Playwright spawn 2 instances browser, smoke multijoueur.
- [ ] **B.6.4 Cache pnpm store** + cache `node_modules` pour CI rapide.

## B.7 Bundle size monitoring

- [ ] **B.7.1 Action `actions-cool/check-bundle-size`** sur dist/ ; alert si chunk dépasse cap.
- [ ] **B.7.2 Cap initial : index < 80KB, three < 600KB, render < 350KB.**

---

# Axe C — Documentation

## C.1 README mise à jour

**Files:** `README.md`

- [ ] **C.1.1 Section "Quick start"** : `pnpm i && pnpm dev` (3 lignes).
- [ ] **C.1.2 Section "Architecture overview"** : diagramme à jour (post-Phase 2 split game.ts).
- [ ] **C.1.3 Liens vers `docs/architecture.md`, `docs/contributing.md`, `docs/roadmap.md`.**
- [ ] **C.1.4 Status badges** (CI, coverage, bundle size).

## C.2 `docs/architecture.md` refresh

- [ ] **C.2.1 Mettre à jour le diagramme** (couches Core/Gameplay/World/Render/UI/Network/Audio + flux ECS).
- [ ] **C.2.2 Section "Data-driven registries"** (BlockRegistry, ItemRegistry, BiomeRegistry).
- [ ] **C.2.3 Section "ECS lifecycle"** (System.init/cleanup, ComponentRegistry).
- [ ] **C.2.4 Section "Save format & migrations"**.

## C.3 `docs/audio.md` (new)

- [ ] **C.3.1 Architecture** : audioEngine, soundSystem, ambientMusic, biomeAmbience, mobIdleSounds.
- [ ] **C.3.2 Event names** + payload schema.
- [ ] **C.3.3 Comment ajouter un son** (asset → mapping → event handler).
- [ ] **C.3.4 Procedural synthesis** : tutorial 1 son procedural.
- [ ] **C.3.5 Mixer & volume buses** (mater/sfx/music/ui).

## C.4 `docs/network.md` (new)

- [ ] **C.4.1 Architecture P2P WebRTC** + diagramme host/guest.
- [ ] **C.4.2 Protocol v2 binary format** (table de chaque MsgType + champs).
- [ ] **C.4.3 Sécurité** : validators, rate limits, sanitize, signing.
- [ ] **C.4.4 Reconnect strategy**.
- [ ] **C.4.5 Bandwidth budget** (target ≤30KB/s/peer).

## C.5 `docs/contributing.md` (new)

- [ ] **C.5.1 Setup environnement** (Node 20, pnpm).
- [ ] **C.5.2 Workflow** : branch → commit conventionnel → PR → review.
- [ ] **C.5.3 Conventions code** : naming, file size, TDD obligatoire pour nouveau code.
- [ ] **C.5.4 Tests** : comment écrire un test, fixtures, mocks.
- [ ] **C.5.5 Performance** : interdiction `new THREE.Vector3` en hotpath, utilisation pools.
- [ ] **C.5.6 Adding content** : nouveau bloc, nouveau biome, nouveau mob, nouvelle recette (guides séparés).
- [ ] **C.5.7 Code of conduct** + lien.

## C.6 `docs/roadmap.md` (new)

- [ ] **C.6.1 Tableau des Phases 0-7** avec statut (✅ done / 🚧 in progress / 📅 planned).
- [ ] **C.6.2 Liens vers `docs/superpowers/plans/2026-05-02-phaseN-*.md`.**
- [ ] **C.6.3 Section "Idées long-terme"** : multiverse, dedicated server, modding API, level editor.

## C.7 JSDoc public APIs

- [ ] **C.7.1 Setup TypeDoc** : `pnpm add -D typedoc` ; `typedoc.json` config minimal.
- [ ] **C.7.2 Annoter les exports publics** de `core/`, `audio/audioEngine.ts`, `audio/soundSystem.ts`, `network/protocol.ts`, `gameplay/data/itemRegistry.ts`, `world/block/blockRegistry.ts`.
- [ ] **C.7.3 `pnpm docs:gen` script** → `docs/api/` HTML.
- [ ] **C.7.4 Optionnel : déployer sur GitHub Pages.**

---

## Verification finale Phase 7

```bash
pnpm install --frozen-lockfile
pnpm verify            # lint + tsc + test + build
pnpm coverage          # ≥ thresholds
pnpm perf              # bench non-régression
pnpm docs:gen          # docs builds
```

Smoke checklist :

- [ ] CI passe avec coverage threshold respecté.
- [ ] PR montrant régression perf bloquée par bot.
- [ ] Nouveau contributeur clone → `pnpm i && pnpm dev` → joue en <5min.
- [ ] `docs/audio.md` permet d'ajouter un son sans lire le code source.
- [ ] `docs/network.md` permet de comprendre le protocol sans lire `protocol.ts`.

## Estimation effort

| Axe                                                                                    | Effort        |
| -------------------------------------------------------------------------------------- | ------------- |
| A — Tests manquants (~30 fichiers test)                                                | 6 j           |
| B — Tooling (coverage, ESLint strict, bench, scripts, CI)                              | 2 j           |
| C — Documentation (README, architecture, audio, network, contributing, roadmap, JSDoc) | 3 j           |
| **Total Phase 7**                                                                      | **~11 jours** |

À répartir en parallèle des autres phases pour éviter le big bang.

---

## Roadmap globale (rappel)

| Phase                  | Effort                  | Statut |
| ---------------------- | ----------------------- | ------ |
| 0 — Hygiène repo       | 1-2 j                   | 📅     |
| 1 — Bugs critiques     | 6 j                     | 📅     |
| 2 — Refactors archi    | 21 j                    | 📅     |
| 3 — Performance        | 9.5 j                   | 📅     |
| 4 — Polish visuel & UX | 11 j                    | 📅     |
| 5 — Features gameplay  | 48 j                    | 📅     |
| 6 — Multijoueur        | 11 j                    | 📅     |
| 7 — Quality infra      | 11 j (continu)          | 📅     |
| **Total**              | **~118 jours dev solo** |        |

---

🎯 **Prochaine action recommandée** : commencer par **Phase 0** (1-2 jours, débloque tout). Puis Phase 1 + entamer Axe A de Phase 7 en parallèle. Phase 2 dépendante. Phases 3-6 séquencables ou parallélisables selon ressources.
