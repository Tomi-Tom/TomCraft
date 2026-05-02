# Phase 4 — Polish visuel & UX

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hisser le jeu d'un rendu fade et d'une UI utilitaire vers un rendu et une UX comparables aux meilleurs clones Minecraft web. Aucune nouvelle mécanique ; tout est polish (visuel, audio, feedback, accessibilité).

**Architecture:** Trois axes parallèles : visuel 3D (skybox, fog, particules, ombres, animations bloc), UX UI (animations modales, drag preview, sons UI, navigation clavier/touch), UX gameplay (saturation bar, hurt flash, XP feedback, death cause). Chaque amélioration est mesurable visuellement (screenshots avant/après dans la PR) ou par usabilité (clic-test).

**Tech Stack:** Three.js (skybox, sprite particles, RT, instanced lines/billboards), CSS3 (animations, transforms), Web Audio (UI sons), Pointer Events (touch).

**Pré-requis :** Phase 3 mergée (post-FX déjà en place : bloom + SSAO).

---

## File Structure

| Axe                 | Fichiers principaux                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **4.1 Visuel 3D**   | `src/render/sky/skyRenderer.ts` (HDR), `src/render/effects/volumetricFog.ts` (new), `src/render/effects/contactShadows.ts` (new), `src/render/effects/particles.ts` (étendre), `src/render/shaders/{blockAnim,fluidWave,leafSway}.glsl`, `src/render/effects/blockBreakingOverlay.ts` (new), `src/render/effects/hurtFlash.ts` (new) |
| **4.2 UX UI**       | `src/ui/styles/animations.css` (new), `src/ui/components/dragPreview.ts` (new), `src/ui/components/tooltip.ts` (debounce + a11y), `src/ui/components/keyboardNav.ts` (new), `src/ui/sounds/uiSounds.ts` (new), `src/ui/components/touchControls.ts` (new)                                                                            |
| **4.3 UX gameplay** | `src/ui/hud.ts` (saturation bar, XP animation), `src/ui/deathScreen.ts` (cause), `src/ui/damageVignette.ts` (flash rouge), `src/ui/itemTooltip.ts` (enchant display), `src/ui/components/floatingDamage.ts` (new)                                                                                                                    |

---

# Axe 4.1 — Visuel 3D

## Task 4.1.1 — Skybox HDR + horizon fog

**Files:**

- Modify: `src/render/sky/skyRenderer.ts`
- Add: `public/assets/sky/sky_<day|sunset|night>.ktx2` (ou 6 PNGs cubemap)

- [ ] **Step 1 : Trouver/produire 3 cubemaps** day/sunset/night (CC0). Outils : `Spacescape`, `Polyhaven`.
- [ ] **Step 2 : Convertir en KTX2** (texture compressée GPU, ~200KB par cubemap).
- [ ] **Step 3 : Charger en `THREE.CubeTextureLoader` au boot.**
- [ ] **Step 4 : `scene.background = skyTexture`** ; `scene.environment` pour reflets.
- [ ] **Step 5 : Cross-fade 3 cubemaps** selon `daylightFactor` via custom shader (sample 2 cubemaps + lerp).
- [ ] **Step 6 : Conserver sun/moon/stars/clouds** existants en sprites par-dessus.
- [ ] **Step 7 : Bench taille bundle / first-paint impact.**
- [ ] **Step 8 : Settings** : `skyQuality: hdr | classic` (fallback couleur unie).
- [ ] **Step 9 : Commit `feat(sky): HDR cubemap with day/sunset/night cross-fade`.**

## Task 4.1.2 — Fog volumétrique

**Files:**

- Create: `src/render/effects/volumetricFog.ts`, `src/render/shaders/volumetricFog.frag.glsl`

- [ ] **Step 1 : Ray march 16 steps** dans le frag shader, sample noise 3D pour densité variable.
- [ ] **Step 2 : Pas dans grottes (test bloc joueur)** : skip rendering si `eyeBlock !== AIR`.
- [ ] **Step 3 : Couleur reliée au `fogColor` actuel** (déjà calculé via daylight).
- [ ] **Step 4 : Performance : half-resolution RT** + bilateral upsample.
- [ ] **Step 5 : Settings : Off / Low (8 steps) / High (16).**
- [ ] **Step 6 : Bench coût ≤3ms/frame.**
- [ ] **Step 7 : Commit `feat(render): volumetric fog post-FX`.**

## Task 4.1.3 — Contact shadows mobs

**Files:**

- Create: `src/render/effects/contactShadows.ts`

- [ ] **Step 1 : Au lieu de shadowmap globale (coûteuse pour mobs), generate per-mob alpha disk** (`PlaneGeometry` 1.5×1.5 avec sprite radial gradient).
- [ ] **Step 2 : Ground-snap : raycast vers le bas depuis mob → position disque.**
- [ ] **Step 3 : Opacité varie avec distance verticale** (mob qui saute = ombre faible).
- [ ] **Step 4 : Instancing** (réutiliser InstancedMesh de Phase 3.1.7).
- [ ] **Step 5 : Smoke test : tous les mobs ont une ombre douce.**
- [ ] **Step 6 : Commit `feat(render): contact shadows for mobs via instanced sprites`.**

## Task 4.1.4 — Particules supplémentaires

**Files:** `src/render/effects/particles.ts`, `src/render/effects/actionParticles.ts`

- [ ] **Step 1 : Block break amélioré** : 24 particules au lieu de 12, randomized rotation, ground bounce.
- [ ] **Step 2 : Redstone update** : étincelles bleues sur cellules updated cette frame.
- [ ] **Step 3 : Portal swirl** (préparation Phase 5 dimensions, mais effet déjà utilisable sur enchant table).
- [ ] **Step 4 : Footstep dust** au sprint sur sand/gravel.
- [ ] **Step 5 : Splash water** quand entité tombe dans eau (≤8 particules).
- [ ] **Step 6 : Commit (1 commit / type) `feat(particles): add <type>`.**

## Task 4.1.5 — Block breaking crack overlay

**Files:**

- Create: `src/render/effects/blockBreakingOverlay.ts`
- Add: `public/assets/textures/break_<0..9>.png` (10 stages crack)

- [ ] **Step 1 : Afficher quad transparent en superposition** sur le bloc en cours de break, texture choisie selon `breakProgress / hardness * 10`.
- [ ] **Step 2 : Multi-joueur ready** : un overlay par entity-en-train-de-break (utilise Map de Task 1.2.3).
- [ ] **Step 3 : Smoke test : 2 joueurs cassent 2 blocs voisins → 2 cracks visibles.**
- [ ] **Step 4 : Commit `feat(render): per-entity block-breaking crack overlay`.**

## Task 4.1.6 — Animations bloc

**Files:** `src/render/shaders/{blockAnim,fluidWave,leafSway}.glsl`

- [ ] **Step 1 : Torches** : sprite animé via `tileIndex` cyclant chaque 0.1s (déjà présent ?). Vérifier ; sinon ajouter `uTime`-driven.
- [ ] **Step 2 : Eau/lave surface** : amplitude `sin` augmentée, opacité variable.
- [ ] **Step 3 : Feuilles** : sway encore plus marqué + offset par `worldPos`.
- [ ] **Step 4 : Portes** : animation transition open/close via `meta.openProgress` (lerp 0→1 sur 0.2s).
- [ ] **Step 5 : Commit individuel par animation.**

## Task 4.1.7 — Hurt flash plein écran

**Files:** `src/render/effects/hurtFlash.ts`, `src/ui/damageVignette.ts`

- [ ] **Step 1 : Au `PlayerHurt` event, déclencher overlay rouge transparent fade 200ms** (CSS pure, pas WebGL).
- [ ] **Step 2 : Intensité ∝ damage / maxHp.**
- [ ] **Step 3 : Variant "drown" (bleu)** si death source = water. "burn" (orange) si lava.
- [ ] **Step 4 : Préf accessibilité : `prefers-reduced-motion` → opacity max 0.3.**
- [ ] **Step 5 : Commit.**

---

# Axe 4.2 — UX UI

## Task 4.2.1 — Animations modales

**Files:** `src/ui/styles/animations.css`

- [ ] **Step 1 : Définir `@keyframes`** : `modalFadeIn`, `modalFadeOut`, `slideUp`, `slotPulse`, `xpFlash`.
- [ ] **Step 2 : Classes `.modal--enter`, `.modal--exit`** appliquées par `ModalStack` (Task 2.9.3).
- [ ] **Step 3 : Respecter `prefers-reduced-motion`** : `.no-anim *{animation:none!important;transition:none!important}` toggle.
- [ ] **Step 4 : Smoke test ouverture/fermeture inventory smooth.**
- [ ] **Step 5 : Commit `feat(ui): modal enter/exit animations with reduced-motion support`.**

## Task 4.2.2 — Drag preview ghost

**Files:** `src/ui/components/dragPreview.ts`

- [ ] **Step 1 : Au drag start**, créer `<div>` flottant suivant la souris avec image item + count.
- [ ] **Step 2 : Slot d'origine** : opacity 0.5 pendant drag.
- [ ] **Step 3 : Slot survolé valide** : highlight border vert. Invalide : rouge.
- [ ] **Step 4 : Au drop, fade-out smooth (200ms).**
- [ ] **Step 5 : Smoke test 6 inventory screens.**
- [ ] **Step 6 : Commit.**

## Task 4.2.3 — Tooltip debounce + a11y

**Files:** `src/ui/components/tooltip.ts` (refactor depuis `itemTooltip.ts`)

- [ ] **Step 1 : Debounce 300ms** : tooltip apparaît seulement si hover stable.
- [ ] **Step 2 : Annuler `mousemove` listener global** (Phase 1.1.3 déjà via Disposable).
- [ ] **Step 3 : `role="tooltip"`, `aria-describedby` lié au slot.**
- [ ] **Step 4 : Position auto : si sortie viewport, flip côté.**
- [ ] **Step 5 : Tests : show/hide après debounce, escape ferme.**
- [ ] **Step 6 : Commit `refactor(ui): tooltip with debounce + a11y`.**

## Task 4.2.4 — Navigation clavier inventaires

**Files:** `src/ui/components/keyboardNav.ts`

- [ ] **Step 1 : Tab cycle entre slots ; Arrows pour grille 2D ; Enter/Space active ; Shift+Enter = transfer.**
- [ ] **Step 2 : `tabindex=0` sur chaque slot, `tabindex=-1` sur autres.**
- [ ] **Step 3 : Focus ring visible (`:focus-visible` outline).**
- [ ] **Step 4 : Smoke test : naviguer inventory entièrement au clavier.**
- [ ] **Step 5 : Commit.**

## Task 4.2.5 — Sons UI

**Files:** `src/ui/sounds/uiSounds.ts`

- [ ] **Step 1 : Petite lib** : `playUIClick(), playSlotPickup(), playSlotPlace(), playLevelUpJingle()`.
- [ ] **Step 2 : Sons procéduraux courts** (~50ms) via `audioEngine.generateTone()` (déjà dispo).
- [ ] **Step 3 : Volume séparé `uiVolume` dans settings (slider).**
- [ ] **Step 4 : Brancher sur ModalStack push/pop, slot click, hotbar switch, level up.**
- [ ] **Step 5 : Mute par défaut si système prefers reduced motion ? Optionnel.**
- [ ] **Step 6 : Commit `feat(audio): procedural UI sound effects`.**

## Task 4.2.6 — Touch controls (mobile)

**Files:** `src/ui/components/touchControls.ts`

- [ ] **Step 1 : Détection `(pointer: coarse)` ou `navigator.maxTouchPoints > 0`.**
- [ ] **Step 2 : Joystick virtuel à gauche** (move), bouton jump+attack à droite, swipe écran = caméra.
- [ ] **Step 3 : Hotbar tap-to-select.**
- [ ] **Step 4 : Long-press = break, tap = place.**
- [ ] **Step 5 : Plein écran auto sur mobile (`requestFullscreen`).**
- [ ] **Step 6 : Smoke test sur appareil iOS Safari + Android Chrome.**
- [ ] **Step 7 : Commit `feat(ui): mobile touch controls`.**

---

# Axe 4.3 — UX gameplay

## Task 4.3.1 — Saturation bar séparée

**Files:** `src/ui/hud.ts`

- [ ] **Step 1 : Ajouter mini-bar dorée superposée sur food bar** (montre `saturation / 20`).
- [ ] **Step 2 : Update visuel à chaque tick.**
- [ ] **Step 3 : Tooltip explicatif au hover.**
- [ ] **Step 4 : Commit.**

## Task 4.3.2 — XP bar animée

**Files:** `src/ui/hud.ts`

- [ ] **Step 1 : Au gain XP, flash green + scale pulse + son levelUp si level++.**
- [ ] **Step 2 : Compteur level animé** (compte chiffre par chiffre quand level up).
- [ ] **Step 3 : Commit.**

## Task 4.3.3 — Damage indicators flottants

**Files:** `src/ui/components/floatingDamage.ts`

- [ ] **Step 1 : Au `EntityHurt` event sur mob, spawner texte 3D-projected** (ou DOM positionné via projection caméra) au-dessus du mob.
- [ ] **Step 2 : Texte rouge, monte de 0.5m sur 1s, fade.**
- [ ] **Step 3 : Crit hit = jaune + scale 1.5×.**
- [ ] **Step 4 : Pool de ~20 éléments DOM réutilisables.**
- [ ] **Step 5 : Commit `feat(ui): floating damage numbers`.**

## Task 4.3.4 — Death cause display

**Files:** `src/ui/deathScreen.ts`

- [ ] **Step 1 : Gameplay-side : tracker `lastDamageSource: { type: 'mob'|'fall'|'lava'|'drown'|'starve', mobType?: MobType }`.**
- [ ] **Step 2 : Death screen : "Tué par un Zombie" / "Tombé de trop haut" / "Brûlé dans la lave".**
- [ ] **Step 3 : Tests sur les 5 cas.**
- [ ] **Step 4 : Commit.**

## Task 4.3.5 — Enchant tooltip visible

**Files:** `src/ui/itemTooltip.ts`

- [ ] **Step 1 : Si `item.enchantments`, lister "Tranchant III, Solidité II" en italique colorées.**
- [ ] **Step 2 : Style : couleur par rareté (commun=blanc, rare=bleu, épique=violet).**
- [ ] **Step 3 : Smoke test enchant table → drop d'item enchanté → tooltip visible.**
- [ ] **Step 4 : Commit.**

---

## Verification finale Phase 4

```bash
pnpm install --frozen-lockfile
pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build
```

Smoke checklist :

- [ ] Skybox HDR change matin/soir/nuit, pas de bleu uni.
- [ ] Fog volumétrique visible dans une vallée à l'aube.
- [ ] Mobs ont une ombre au sol, mais pas en sautant.
- [ ] Casser un bloc montre crack progressif texture.
- [ ] Inventaire navigable au clavier 100%.
- [ ] Drag d'item montre ghost suivant souris.
- [ ] Tooltip ne flash plus, débounce 300ms.
- [ ] Sons UI à chaque clic important.
- [ ] Sur tablet, joystick virtuel jouable.
- [ ] Death screen indique la cause.
- [ ] Damage flottants visibles au combat.

## Estimation effort

| Axe               | Effort        |
| ----------------- | ------------- |
| 4.1 Visuel 3D     | 5 j           |
| 4.2 UX UI         | 4 j           |
| 4.3 UX gameplay   | 2 j           |
| **Total Phase 4** | **~11 jours** |

---

## Next phase

→ `2026-05-02-phase5-features-gameplay.md` — Enchanting Table, Brewing & Potions, Beacon, Mob Spawners + XP loop, Nether/End dimensions, Villager trading complet, Boats/Minecart physics, Weather effects, Saisons.
