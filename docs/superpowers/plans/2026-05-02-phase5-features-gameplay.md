# Phase 5 — Nouvelles features gameplay

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Étendre le contenu et la profondeur du jeu avec des mécaniques classiques Minecraft manquantes (enchanting complet, potions, dimensions, beacon, etc.). Toutes les features s'appuient sur les registries data-driven mis en place en Phase 2 — chaque feature ≈ 1 sprint indépendant.

**Architecture:** Chaque feature = 1 chantier autonome (UI + system + data + tests). Commit par feature complète. **Aucun bloc/item hardcodé** : tout passe par `BlockRegistry`, `ItemRegistry`, `BiomeRegistry`. Les features lourdes (Nether/End) sont fractionnées en sous-tâches.

**Tech Stack:** TypeScript 5.6, Three.js 0.170, ECS, Vitest. Toutes les Phases 0-4 doivent être mergées.

**Pré-requis :**

- ✅ Phase 2 (registries data-driven, ItemTag system, EntityFactory)
- ✅ Phase 3 (perf headroom pour ajouter contenu)
- ✅ Phase 4 (UI components réutilisables : Slot, InventoryGrid, ModalStack, sons UI)

---

## Feature Map (priorités décroissantes)

| Feature                          | Priorité | Effort | Débloquée par                    |
| -------------------------------- | -------- | ------ | -------------------------------- |
| 5.1 Enchanting complet           | P0       | 4 j    | XP system, ItemRegistry          |
| 5.2 Brewing & Potions            | P0       | 5 j    | ItemRegistry, EntityFactory      |
| 5.3 Mob Spawners + XP loop       | P0       | 3 j    | EntityFactory                    |
| 5.4 Villager trading complet     | P1       | 4 j    | ItemRegistry, UI components      |
| 5.5 Beacon Blocks                | P1       | 3 j    | Redstone, particules             |
| 5.6 Weather → gameplay           | P1       | 2 j    | Phase 4 weather visuel           |
| 5.7 Boats + Minecart physics     | P1       | 4 j    | Pathfinding (rails déjà partiel) |
| 5.8 Nether dimension             | P2       | 8 j    | BiomeRegistry, BlockRegistry     |
| 5.9 End dimension + Ender Dragon | P2       | 12 j   | Nether, IA boss                  |
| 5.10 Saisons / cycle long        | P3       | 3 j    | BiomeRegistry                    |

Total estimé : **~48 jours**. Recommandation : livrer par incréments (1 feature = 1 PR mergeable).

---

# 5.1 — Enchanting complet

## Objectifs

- Bookshelves boostent niveaux d'enchant.
- 3 propositions aléatoires affichées, masquées (révélation partielle).
- XP consommé selon niveau requis.
- Lapis lazuli requis.
- Enchantement applique modificateurs gameplay (déjà partiellement présent).

## Tasks

- [ ] **5.1.1 Mécanique sélection enchants** : `enchantmentRoller(level, item)` retourne 1-3 enchants random pondérés.
- [ ] **5.1.2 Bookshelf bonus** : compter bookshelves dans rayon 1 → bonus level (max 30).
- [ ] **5.1.3 UI EnchantUI étendue** : afficher 3 slots avec niveau requis + glyphe pseudo-aléatoire (texte galactique).
- [ ] **5.1.4 XP cost** : `consumeXp(player, level)` réduit XP, ne descend pas en dessous de 0.
- [ ] **5.1.5 Lapis cost** : 1-3 lapis selon slot, vérifié dans inventory.
- [ ] **5.1.6 Apply enchant** : `inventory.slots[i].enchantments[name] = level`.
- [ ] **5.1.7 Persist** : déjà dans Inventory (champ existe), juste branché.
- [ ] **5.1.8 Tests** : roller distribution, bookshelf bonus, XP/lapis consume, persistence après save/load.
- [ ] **5.1.9 Recipes** : Enchanting Table déjà existante ; ajouter Bookshelf (3 books + 6 planks).

---

# 5.2 — Brewing & Potions

## Architecture

- Nouveau composant `Buff` (entity-side) : `Map<BuffKind, { magnitude, expiresAt }>`.
- Nouveau bloc Brewing Stand (custom geometry).
- Nouveaux items : Glass Bottle, Water Bottle, Potion of `Healing|Speed|Strength|Slow Falling|Night Vision|Poison|...`.
- Nettoie buffs périmés à chaque tick.

## Tasks

- [ ] **5.2.1 BuffComponent + BuffSystem** : tick décroît, applique modifications stats (speed, strength multiplier, etc.).
- [ ] **5.2.2 PotionRegistry** : data-driven `{ id, color, buffs: [{kind, magnitude, duration}] }`.
- [ ] **5.2.3 Glass bottle recipe** (3 glass).
- [ ] **5.2.4 Brewing Stand bloc** + recipe (1 blaze rod + 3 cobblestone, ou approximation).
- [ ] **5.2.5 BrewingUI** : 3 slots input + 1 ingrédient + barre progression.
- [ ] **5.2.6 BrewingSystem** : 30s par recette, consomme blaze powder fuel.
- [ ] **5.2.7 Drink potion** : right-click → consume, applique buff.
- [ ] **5.2.8 HUD buffs** : icônes en haut-droite avec timer.
- [ ] **5.2.9 Tests** : recipe match, buff apply/expire, multi-stack potions.
- [ ] **5.2.10 Smoke test** : speed potion → vitesse ×1.4 pendant 3 min.

---

# 5.3 — Mob Spawners + XP loop

## Architecture

- Bloc `MOB_SPAWNER` (Tile Entity avec `mobType: MobType`, `cooldown: number`).
- Drop XP orbs à mob death (entité ECS `XpOrb` avec collision joueur → consume).
- Rendu cage 3D + mini-mob tournant à l'intérieur.

## Tasks

- [ ] **5.3.1 MobSpawner Tile Entity** : tick check players nearby (<16m), spawn mob si <4 mobs même type dans 8m.
- [ ] **5.3.2 Custom geometry cage** (12 wireframe edges + sphere flame intérieure).
- [ ] **5.3.3 Mini-mob preview rotatif** (réutilise mobMeshFactory de 2.11).
- [ ] **5.3.4 XpOrb entity** : `{ value: number, age: number }`, magnétisme vers joueur (~5m).
- [ ] **5.3.5 Drop XP** : sur EntityDied event, spawn 1-N orbs valeur ~mob.xpDrop.
- [ ] **5.3.6 Loot tables** : already in `lootTables.ts`, ajouter `xpDrop` champ.
- [ ] **5.3.7 Spawner naturels en grottes** : terrainGenerator.placeStructures() ajoute spawner aléatoire dans donjons (probabilité 1/200 par chunk).
- [ ] **5.3.8 Tests** : spawner cooldown, XP collection, magnétisme.
- [ ] **5.3.9 Smoke test** : creuser jusqu'à un spawner, mobs apparaissent, drop XP.

---

# 5.4 — Villager trading complet

## Tasks

- [ ] **5.4.1 VillagerTrades data** : `Map<VillagerProfession, TradeOffer[]>` (farmer, librarian, smith, cleric, etc.).
- [ ] **5.4.2 TradeOffer** : `{ wants: [Item, count], gives: Item, count, maxUses }`.
- [ ] **5.4.3 TradeUI étendue** : déjà existante, ajouter list of offers + "Trade" button per offer.
- [ ] **5.4.4 Trade resolve** : check inventory, swap items, increment uses, disable si maxUses atteint.
- [ ] **5.4.5 Villager profession assigné** : sur spawn, random parmi les 6 pros, attribut visuel (couleur robe).
- [ ] **5.4.6 Restock** : every 8 in-game min, reset uses.
- [ ] **5.4.7 Reputation** : trader+1 par trade, hostile mobs ignore villageois si rep>5 (placeholder).
- [ ] **5.4.8 Tests** : trade resolve, restock, profession assignment.

---

# 5.5 — Beacon Blocks

## Tasks

- [ ] **5.5.1 Beacon bloc** custom geometry + crystal animé.
- [ ] **5.5.2 BeaconSystem** : check pyramid base (3×3 → 5×5 → 7×7 → 9×9 niveaux iron/gold/diamond), expose niveau 1-4.
- [ ] **5.5.3 BeaconUI** : choisir effet (Speed, Haste, Resistance, Jump Boost, Strength).
- [ ] **5.5.4 Apply buff aux joueurs dans rayon** (10/20/30/40m selon niveau) via BuffComponent (5.2.1).
- [ ] **5.5.5 Sky beam** : `THREE.Mesh` cylindre transparent émissif vers le ciel.
- [ ] **5.5.6 Tests** : pyramid validation, range buff, multi-beacon overlap.

---

# 5.6 — Weather → gameplay

## Tasks

- [ ] **5.6.1 Pluie remplit cauldron** placé en surface.
- [ ] **5.6.2 Foudre allume feux** : impact sur bloc inflammable → fire entity.
- [ ] **5.6.3 Foudre crée Charged Creeper** (1% chance creeper hit par foudre = supercharged, +50% explosion).
- [ ] **5.6.4 Pluie éteint feux** dans rayon 1.
- [ ] **5.6.5 Snow accumulation** dans biomes froids : layer snow 1 block tall après N ticks de neige.
- [ ] **5.6.6 Tests + smoke**.

---

# 5.7 — Boats + Minecart physics

## Tasks

- [ ] **5.7.1 Boat entity** : custom mesh, flotte (`y` clamped to water surface), input WASD pilote.
- [ ] **5.7.2 Boat collision avec rivages** : damage léger, destroy après N hits.
- [ ] **5.7.3 Minecart physics sur rails** : lit `railShape` du bloc sous lui, suit la courbe.
- [ ] **5.7.4 Powered rail** : accélère le minecart si redstone-powered.
- [ ] **5.7.5 Detector rail** : émet signal redstone si minecart dessus.
- [ ] **5.7.6 Mount/dismount** : right-click pour monter, sneak pour descendre. Player en passenger transform child.
- [ ] **5.7.7 Tests rail** : extends `rail.test.ts` avec minecart scenarios.

---

# 5.8 — Nether dimension

## Architecture

- Nouvelle dimension : autre `ChunkManager` instance avec sa propre génération.
- Nether portal multibloc (frame obsidienne 4×5, intérieur active sur right-click flint+steel).
- Téléportation : ratio 1:8 (X/Z divisés).
- Nether biomes : nether wastes, soul sand valley, basalt deltas, crimson forest, warped forest.
- Nether mobs : ghast, blaze, zombie pigman, magma cube, wither skeleton.

## Tasks (sub-plan)

- [ ] **5.8.1 Multi-dimension architecture** : `Game` gère `dimensions: Map<DimId, ChunkManager>`. `playerDimension: DimId` détermine quel ChunkManager render.
- [ ] **5.8.2 Save dimension per chunk** : `worldStorage` accepte `dimId` dans la clé.
- [ ] **5.8.3 Nether biome registry** : 5 biomes via Phase 2.4.
- [ ] **5.8.4 Nether ore generation** : nether quartz, ancient debris.
- [ ] **5.8.5 Lava ocean** : default y<32.
- [ ] **5.8.6 Nether portal block + activation** (flint+steel sur obsidian frame).
- [ ] **5.8.7 Portal teleport system** : 3s standing → teleport, ratio 1:8, find/create portal côté arrivée.
- [ ] **5.8.8 5 mobs nether** (ghast = float + fireball, blaze, etc.) — réutiliser EntityFactory + behavior registry.
- [ ] **5.8.9 Nether-only items** : gold ingot uses (nether wart farming), nether wart, crimson/warped wood.
- [ ] **5.8.10 Tests** : portal activation, teleport ratio, dimension save/load, ghast fireball.
- [ ] **5.8.11 Smoke** : build portal, traverse, return.

---

# 5.9 — End dimension + Ender Dragon

## Tasks (haut-niveau)

- [ ] **5.9.1 End portal (multibloc 3×3 + 12 eyes of ender)**.
- [ ] **5.9.2 Génération End** : île centrale + petites îles flottantes, end stone bloc.
- [ ] **5.9.3 Obsidian pillars** au spawn avec end crystals on top (régen dragon).
- [ ] **5.9.4 Ender Dragon entity** : path nodes prédéfinis (5 phases : circling, perch, strafe, fireball, dying).
- [ ] **5.9.5 Dragon AI** : behavior tree dédié, cible joueur, breath attack.
- [ ] **5.9.6 Crystals destructibles** : ranged shot avec arc, crystal regen dragon HP.
- [ ] **5.9.7 Death ceremony** : dragon meurt → animation lévitation, pluie XP (12000 orbs), egg drop, portal exit.
- [ ] **5.9.8 Endermen mobs** + warp behavior + don't look in eyes mecanique.
- [ ] **5.9.9 Tests** : phase transitions, crystal regen, victory ceremony.

---

# 5.10 — Saisons / cycle long

## Tasks

- [ ] **5.10.1 SeasonSystem** : `season: 'spring'|'summer'|'autumn'|'winter'`, cycle 7 in-game days par saison.
- [ ] **5.10.2 BiomeRegistry étendu** : `surfaceBlockBySeason`, `colorTintBySeason`.
- [ ] **5.10.3 Re-tinting feuilles/herbe** via shader uniform `uSeasonTint`.
- [ ] **5.10.4 Hivers : neige spread automatique, eau gèle (ice block).**
- [ ] **5.10.5 Affichage HUD calendrier** (mini icône sun/leaf/snow).
- [ ] **5.10.6 Tests** : tint changes, season cycle persistence.

---

## Verification finale Phase 5

```bash
pnpm install --frozen-lockfile
pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build
```

Smoke checklist (par feature) :

- [ ] Enchant : sword en Diamond → enchant Sharpness III → damage augmenté in-combat.
- [ ] Potion : speed 5min → speed observable.
- [ ] Spawner : trouver naturellement → mobs spawn → orbs XP collectés.
- [ ] Villager : trader emerald ↔ wheat fonctionne, restock après 8 min.
- [ ] Beacon : pyramid 9×9 → buff Speed II actif au joueur.
- [ ] Pluie remplit cauldron extérieur.
- [ ] Boat sur eau, minecart sur rails (avec powered rail accélérateur).
- [ ] Nether : portal traverse OK, biomes différents, ghast fireball.
- [ ] End : portal traverse OK, dragon spawn, kill dragon → XP rain.
- [ ] Saisons : automne → feuilles oranges, hiver → neige.

## Estimation effort

| Feature                    | Effort        |
| -------------------------- | ------------- |
| 5.1 Enchanting             | 4 j           |
| 5.2 Brewing & Potions      | 5 j           |
| 5.3 Mob Spawners + XP loop | 3 j           |
| 5.4 Villager trading       | 4 j           |
| 5.5 Beacon                 | 3 j           |
| 5.6 Weather gameplay       | 2 j           |
| 5.7 Boats + Minecart       | 4 j           |
| 5.8 Nether dimension       | 8 j           |
| 5.9 End + Ender Dragon     | 12 j          |
| 5.10 Saisons               | 3 j           |
| **Total Phase 5**          | **~48 jours** |

---

## Next phase

→ `2026-05-02-phase6-multijoueur.md` — Auto-reconnect, ping/RTT, lobby UI complet, voice chat WebRTC, snapshot delta encoding, exploit suite.
