# Review Notes — Plans 2026-05-02

Synthèse des reviews dispatchées le 2026-05-02 par 8 plan-document-reviewer subagents (un par phase). Phases 0 et 1 ont été **fixées en édition directe** dans leurs plans respectifs. Les advisories des autres phases (2-7) sont **consolidées ici** plutôt que dispersées dans les plans, car ils restent globalement approved.

L'engineer qui exécute une phase doit lire ce fichier d'abord.

---

## Phase 2 — Refactors architecturaux (Approved with advisories)

### Critique pertinente

- **Chantier 2.5 (split `game.ts`) : collision de noms.** Créer `src/game/gameState.ts` etc. en parallèle de `src/game.ts` (file) crée un dossier `src/game/` ET un fichier `src/game.ts` au même niveau. TS l'accepte mais c'est confusant. **Recommandation :** renommer la façade en `src/gameOrchestrator.ts` et faire `src/game.ts` un simple `export * from './gameOrchestrator'` pour préserver les imports existants.
- **Chantier 2.6 (mesher greedy) : AO/light splitent les quads.** Le plan dit "encoder dans le masque (32 bits = tileIndex<<8 | aoCorners)". Mais le mesher actuel émet par-vertex AO + light + animType + tileIndex (9 attributs Float32). Vrai greedy merging signifie qu'AO/light qui diffèrent au sein du quad merged doivent **bloquer le merge**. Sur du terrain naturel (AO variable), gain peut être seulement -30%, pas -50% à -80%. **Ajuster les attentes** dans le bench baseline.
- **Chantier 2.10.2 :** Vérifier d'abord que `encodeMessage(msg)` existe vraiment dans `peerConnection` (pas vérifié en review). C'est dans `protocol.ts`, mais il faut confirmer le call site avant le swap.
- **Header :** dit "Dix chantiers" mais y'en a 13 (10 + 3 bonus). Cosmétique.

### Recommandations advisory

1. **Rollback strategy :** chaque chantier sur sa propre sub-branch, smoke test gate avant squash-merge dans `phase2-refactors`.
2. **Acceptance "behavior-preserving" :** enregistrer un input log + replay avant/après → comparer hash bloc state final.
3. **Chantier 2.6 : feature flag `USE_LEGACY_MESHER=true`** pour 1 release au cas où regressions visuelles (AO seams, tile-index encoding bugs).
4. **2.10.1 : version-gate transition** — garder JSON decode pour msgs v1 quelques semaines pour migration douce.
5. **Chantiers parallélisables** (peuvent partir en // en multi-dev) : 2.7, 2.8, 2.13 indépendants des registries data-driven.

---

## Phase 3 — Performance (Approved with minor issues)

### Critique pertinente (à corriger avant exécution)

- **Task 3.1.2 :** `src/render/shaders/bloom.frag.glsl` **existe déjà** (43 lignes, déjà wired avec `uIntensity`/`uDaylight`). Le plan dit "Create" — corriger en **"Modify/Replace"** + s'assurer pas de conflit avec god rays dans `postProcessing.ts`. Renommer les nouveaux shaders `bloomThreshold.frag.glsl` / `bloomBlur.frag.glsl` / `bloomComposite.frag.glsl` (préciser que l'ancien `bloom.frag.glsl` est repurposed ou supprimé).
- **Task 3.1.6 (mipmap atlas) : sub-step manquant.** Padding 2px par tuile requiert update UV math dans :
  - `terrain.vert.glsl` (calcul UV depuis tileIndex)
  - `chunkMeshManager` / `greedyMesher` (encoded UV ranges)
  - `handMeshes`, `itemDropRenderer`, `firstPersonHand` (réutilisent atlas)
  - Risque sous-estimé. Ajouter sub-task explicite.
- **Task 3.2.3 (BFS ring buffer) : rationale partiellement fausse.** `lightMap.ts` autour ligne 56-75 utilise déjà `head++` pour la queue (pas `.shift()`). La queue est `LightNode[]` avec head pointer + push-only. Le **vrai gain** = remplacer object queue par `Uint32Array` packed `(x,y,z,level)` pour killer le GC pressure, pas éliminer `shift()`. **Reformuler la rationale** dans le plan.
- **Task 3.3.1 (RLE chunks) : couvre seulement blocs (33% payload).** `Chunk.serialize()`, `serializeLight()`, `serializeMeta()` produisent 3 buffers de 16KB chacun (49KB total). RLE doit s'appliquer aux 3 sinon gain seulement 33%. Ajouter codec coverage explicit pour light + meta, ou marquer out-of-scope.

### Recommandations advisory

- Confirmer en prérequis : pnpm est le package manager (post Phase 0).
- Bench baseline obligatoire avant chaque optim (déjà dans le plan, garder).

---

## Phase 4 — Polish visuel & UX (Issues Found)

### Critique pertinente (à corriger avant exécution)

- **Task 4.1.1 (HDR cubemap) :**
  - Asset acquisition hand-waved. Préciser : source CC0 (Polyhaven / Spacescape), résolution cible (1024² ou 2048²), licence vérifiée.
  - **KTX2 transcoder absent du plan.** Three.js KTX2Loader requiert `KTX2Loader` + Basis Universal transcoder dans `public/basis/`. Ajouter step explicite : "Verify KTX2Loader transcoder files copied to `public/basis/` (`basis_transcoder.js`, `basis_transcoder.wasm`)".
  - Fallback si licensing fail : couleur unie actuelle.
- **Task 4.1.5 (crack overlay textures) :** Minecraft textures non CC0. Sourcer un pack CC0 (Faithful CC0, Pixel Perfection CC0) ou générer procéduralement.
- **Task 4.1.6 Step 4 (animations bloc — portes) :** **Le système de portes a été supprimé** en commit `2ed2052` ("feat: remove entire door system (doors, trapdoors, fence gates)"). Cette step est **morte**. Remplacer par autre bloc animable (chest open animation? piston extending? furnace burning glow?), ou supprimer la step.
- **Task 4.1.2 (volumetric fog) Step 2 :** "skip rendering si eyeBlock !== AIR" → cela tue le fog dans les grottes alors que c'est PRÉCISÉMENT là qu'il est le plus utile (cave fog atmosphère). **Inverser la logique** : switch vers fog dense short-range underground, pas skip.
- **Task 4.2.6 (touch controls) :** "Smoke test sur appareil iOS Safari + Android Chrome" sans critère acceptance. Ajouter device matrix : iPhone 12 baseline (60fps target ; sinon 30fps min), Pixel 6 baseline.
- **Reduced-motion : couverture incomplète.** Tasks 4.2.2 (drag fade), 4.3.2 (XP scale pulse), 4.3.3 (floating damage), 4.1.6 (anim blocs) introduisent du mouvement sans honorer `prefers-reduced-motion`. **Ajouter une exigence cross-cutting** : toute animation > 200ms ou avec scale > 1.1× DOIT respecter `prefers-reduced-motion`.

### Performance budget

- Phase 4 empile : volumetric fog (≤3ms) + bloom + SSAO (Phase 3) + contact shadows + HDR skybox. Sur GTX 1060 / M1, total post-FX peut atteindre 10-12ms, laissant <5ms pour le reste à 60fps. **Ajouter Task 4.4 "Phase 4 perf gate"** : total post-FX ≤6ms sur ref hardware, sinon auto-disable l'effet le moins prioritaire.

### Recommandations advisory

- **"Asset Acquisition" pre-task** en haut d'Axe 4.1 : table Asset / Source URL / Licence / Target path AVANT toute task.
- **A11y row** dans smoke checklist : run keyboard-only complet, toggle reduced-motion, screen reader sur tooltip.
- **Lighthouse / WPT delta** vs Phase 3 baseline (FCP, TBT) — KTX2 + transcoder ajoutent ~500KB-1MB au critical path.

---

## Phase 5 — Features gameplay (Approved with advisories)

### Critique pertinente (à clarifier avant 5.1 sprint)

- **Audit existing UIs first.** Tasks 5.1.3 (`EnchantUI`), 5.4.3 (`TradeUI`), 5.2.5 (`BrewingUI` — n'existe pas), 5.3.3 (Spawner UI — n'existe pas) : préciser pour chacune `src/ui/<file>.ts` actuel et ce qui manque.
- **Custom block geometry path** (Tasks 5.2.4 Brewing Stand, 5.5.1 Beacon, 5.8.6 Nether Portal) : non-cube blocks passent par un pipeline mesher spécial. Ajouter référence : "uses non-cube mesh path established in Phase 2.3 (`BlockProperties.geometry: 'custom'`) et `geometryBuilders` registry".
- **Tile Entity system : prerequisite caché.** Task 5.3.1 (`MobSpawner Tile Entity`) et 5.5.1 (Beacon stateful) supposent que le pattern Tile Entity existe. **Vérifier avant** : `grep -r "TileEntity" src/world/block` ; voir `src/world/block/tileEntity.ts`. Si système absent, c'est un blocker qui bloque 5.3 + 5.5.
- **Multi-dimension (Task 5.8.1) : devrait être 5.0 prerequisite.** Touche `Game`, `ChunkManager`, save format, render, player state. **Extraire** comme tâche 5.0 indépendante AVANT 5.8 et 5.9.
- **Behavior tree infra (Task 5.9.5) :** Ender Dragon AI avec 5 phases sans mention que Phase 2.12 (behavior registry) doit l'avoir préparé. Si BT non présent, c'est 1 semaine de plus.
- **Task 5.9.7 (12000 XP orbs) :** À cette échelle = perf killer. Cap à 200 orbs, value-scaled (60 XP/orb au lieu de 1).
- **Task 5.10.3 (`uSeasonTint`)** : suppose que les shaders leaf/grass acceptent un uniform de tint. Pas garanti — vérifier `terrain.frag.glsl` et `leafSway.glsl`.

### Recommandations advisory

- **Ajouter section "5.0 Shared infrastructure"** : Tile Entity check, multi-dim archi, BT availability — débloque plusieurs features et est actuellement éparpillé.
- **Splitter 5.9 en 5.9a (End gen + portal)** et **5.9b (Dragon boss fight)** pour PR independant.
- **Smoke checklist** : ajouter critères succès chiffrés (e.g., "ghast fireball 2 dmg", "dragon dies in <10 min combat").

---

## Phase 6 — Multijoueur (Approved with refinements)

### Critique pertinente (à folder dans le plan avant 6.5/6.6)

- **Task 6.1.3 (ICE restart) :** WebRTC `restartIce()` requiert renégociation : caller doit `createOffer({iceRestart: true})` puis re-échange SDP via signaling. Comme le signaling actuel TomCraft est manuel (copy-paste codes via UI), **préciser** : reconnect réutilise le canal existant ou nécessite nouveaux codes ? Sinon, l'engineer peut découvrir trop tard que copy-paste reconnect = UX horrible.
- **Task 6.5 (voice chat) : conflit 6.5.3 vs 6.5.5.** 6.5.3 route vers `<audio autoplay>`, 6.5.5 ajoute spatial audio via `PannerNode`. **`<audio>` element bypass le Web Audio graph**, donc PannerNode n'a aucun effet. Choisir UNE voie : soit `<audio>` (pas de spatial), soit `MediaStreamAudioSourceNode` → `PannerNode` → `AudioContext.destination` (full Web Audio). Documenter le choix.
- **Task 6.5.5 sub-tasks à splitter** : (a) attach `MediaStreamAudioSourceNode` à `PannerNode`, (b) update `PannerNode.positionX/Y/Z` per frame depuis peer entity transform, (c) set `AudioListener` from local camera transform.
- **Mock RTC (Tasks 6.1.6, 6.5.8, 6.7.1)** : créer fixture partagée `src/tests/__mocks__/webrtc.ts` au lieu de mocks dupliqués 3 fois.
- **Task 6.6.1 (delta encoding) :** spec encoder concrète manquante. Préciser : "varint position delta en cm units (-32k..+32k cm), full quaternion si rotation Δ > 5°". Sans spec, le -60% bandwidth claim est fumeux.
- **Task 6.6.4 (resync trigger) :** "baseline >5s old" est UN trigger. Ajouter trigger : "ack gap > 50 (probable packet loss)".
- **Task 6.8.1 (HMAC) :** signing dans `JOIN_ACCEPT` over same DataChannel = anti-spoof entre peers authentifiés, **pas** anti-MITM (tout MITM sur signaling voit la clé). Documenter explicitement.
- **Smoke 6.5.9 : Chrome autoplay block.** Ajouter "click to enable audio" gate visible dans UI sinon mic ne capture rien.

### Recommandations advisory

- **Verification block :** ajouter snippet `pc.getStats()` pour mesurer bandwidth (`bytesSent / bytesReceived` par DataChannel) → vérifier ≤30 KB/s/peer.

---

## Phase 7 — Quality infrastructure (Approved with minor issues)

### Critique pertinente

- **A.1.4 :** référence "Phase 3.2.4" pour spatialHash sphère. OK existe vraiment dans Phase 3.
- **A.5.3 / A.5.5 / A.5.6 :** ambigus — "déjà Phase 1.2.X" sans dire qui owns. **Clarifier** : Phase 1 fait le fix + premier test, Phase 7 étend si gaps subsistent. Sinon double-comptage effort.
- **B.1.1 (Vitest config snippet) :** Ajouter aussi :
  ```typescript
  coverage: {
    enabled: true,
    reporter: ['text', 'html', 'json', 'lcov'],
    reportsDirectory: './coverage',
    // ...thresholds...
  }
  ```
- **B.3.1 (bench delta CI) :** action concrète non nommée. Recommandation : `benchmark-action/github-action-benchmark@v1` avec `tool: 'customSmallerIsBetter'`.
- **B.6.3 (Playwright e2e) :** marqué optionnel mais Phase 6 multijoueur dépend de mock RTC — pas le même besoin. Documenter explicitement : "e2e WebRTC réel skip — mocks suffisent". Garder optional.
- **B.7.2 (bundle caps) :** valeurs (index <80KB, three <600KB, render <350KB) à vérifier vs `dist/` actuel post-`b90304d`. **Ajouter Task B.7.0** : mesurer baseline `pnpm build && du -h dist/assets/*.js` puis ajuster caps à +10% du baseline.
- **C.2 (architecture.md refresh) :** fichier existe déjà. Préciser "incremental update preserving existing sections" pour ne pas clobber.
- **C.3 / C.4 / C.5 (new docs) :** outlines mais pas de critères acceptance. Ajouter : "≥1 code example par section, ≥800 mots par doc, table of contents, links vers source files".
- **C.7.2 (JSDoc) :** `gameplay/data/itemRegistry.ts` et `world/block/blockRegistry.ts` n'existeront qu'**après** Phase 2.2 et 2.3. Ajouter dépendance explicite.

### Recommandations advisory

- **Phase-dependency matrix** au top : tableau A.X.Y → bloqué par Phase Z.W. Évite que l'engineer attaque A.3.6 alors que Phase 6.6.5 n'est pas mergée.
- **Test file template** : créer `src/tests/_template.test.ts` avec imports/fixtures/structure standard pour les ~30 nouveaux fichiers test.

---

## Synthèse pour l'exécutant

| Phase | Statut après review                                                                                     | Action requise                                              |
| ----- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 0     | ✅ Plan corrigé                                                                                         | Exécuter tel quel                                           |
| 1     | ✅ Plan corrigé (Tasks 1.2.6 + 1.2.7 dropped, 1.2.1 reframed, 1.1.1 API fixed, 1.3.4 audit step ajouté) | Exécuter tel quel                                           |
| 2     | ⚠️ Lire ci-dessus avant 2.5, 2.6, 2.10                                                                  | Folder advisories au sprint planning                        |
| 3     | ⚠️ Lire ci-dessus avant 3.1.2, 3.1.6, 3.2.3, 3.3.1                                                      | Folder advisories au sprint planning                        |
| 4     | ⚠️ Lire ci-dessus avant 4.1.1, 4.1.5, 4.1.6, 4.1.2, 4.2.6 + cross-cutting reduced-motion                | Folder advisories + Task 4.4 perf gate                      |
| 5     | ⚠️ Lire ci-dessus, ajouter section 5.0 prerequisites                                                    | Audit Tile Entity / multi-dim / BT avant 5.3, 5.5, 5.8, 5.9 |
| 6     | ⚠️ Lire ci-dessus avant 6.1, 6.5, 6.6, 6.8                                                              | Décider audio path (<audio> vs Web Audio) avant 6.5         |
| 7     | ⚠️ Lire ci-dessus, créer test template + dependency matrix                                              | Folder advisories au début                                  |

---

🔄 **Prochaine action recommandée :**

1. Commit ces fixes : `git add docs/superpowers/plans/ && git commit -m "docs(plans): fix Phase 0+1 per review, consolidate advisories for Phases 2-7"`
2. Démarrer Phase 0 (1-2 jours, débloque tout).
3. Au début de chaque phase suivante, lire la section correspondante de ce fichier.
