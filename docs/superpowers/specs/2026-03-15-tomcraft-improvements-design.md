# TomCraft — Plan d'améliorations massif

## Vue d'ensemble

Plan structuré en 5 phases progressives. Chaque phase construit sur la précédente et produit un jeu jouable/testable.

---

## Phase 1 — Fondations manquantes

### 1.1 Coffres

- **BlockType:** `CHEST` (nouveau)
- **Géométrie:** Bloc standard avec texture cube-net dédiée (bois + fermoir)
- **Stockage:** 27 slots par coffre
- **UI:** Nouvel écran `ChestUI` similaire à `InventoryUI`, ouvert par clic droit sur le coffre
- **Persistance:** Contenu stocké dans le chunk metadata (`chunkMeta` existant étendu avec un map blockPos → items)
- **Interaction:** Clic droit ouvre, ESC ferme, drag-and-drop entre inventaire et coffre

### 1.2 Four/Fourneau

- **BlockType:** `FURNACE`, `FURNACE_LIT` (allumé, émission lumière 13)
- **Géométrie:** Cube standard, texture front différente quand allumé
- **UI:** `FurnaceUI` avec 3 slots : input (minerai/nourriture), fuel (charbon/bois/planches), output
- **Mécanique:** Tick-based (1 item = 10 secondes). Le fuel a une durée (charbon=80s, planks=15s, bois=15s, stick=5s)
- **Recettes cuisson:**
  - Iron Ore → Iron Ingot
  - Gold Ore → Gold Ingot
  - Sand → Glass
  - Cobblestone → Stone
  - Raw Beef → Cooked Beef (nouveau item)
  - Raw Chicken → Cooked Chicken (nouveau item)
  - Raw Pork → Cooked Pork (nouveau item)
- **Persistance:** État du four (fuel restant, progression, contenu) dans chunkMeta

### 1.3 Lit

- **BlockType:** `BED` (occupe 2 blocs, tête + pied, via metadata rotation)
- **Géométrie:** Custom block (demi-hauteur, 2 blocs de long)
- **Fonctionnalité:** Clic droit la nuit → skip au matin, set respawn point
- **Respawn:** Position du lit sauvegardée dans `PlayerState` comme `spawnPoint?: {x,y,z}`
- **Craft:** 3 Wool + 3 Planks = 1 Bed

### 1.4 Escaliers & Dalles

- **BlockTypes:** `STAIRS_OAK`, `STAIRS_STONE`, `STAIRS_COBBLE`, `STAIRS_BIRCH`, `STAIRS_SPRUCE`, `STAIRS_BRICK`
- **BlockTypes:** `SLAB_OAK`, `SLAB_STONE`, `SLAB_COBBLE`, `SLAB_BIRCH`, `SLAB_SPRUCE`, `SLAB_BRICK`
- **Géométrie:** Custom meshes dans `customBlockGeometry`
  - Dalles: demi-bloc (Y 0→0.5), collider adapté
  - Escaliers: forme en L (marche + contre-marche), rotation via metadata
- **Collision:** AABB adaptées pour marcher dessus naturellement
- **Craft:** 6 blocs → 4 escaliers, 3 blocs → 6 dalles

### 1.5 Sons

- **Système audio:** `AudioManager` singleton avec Web Audio API
- **Catégories:**
  - Pas: son différent par type de surface (pierre, bois, herbe, sable, neige)
  - Casse/Placement: son par matériau
  - Ambient: vent léger, oiseaux jour, crickets nuit, grotte souterraine
  - Combat: hit, mort de mob, dégâts reçus
  - UI: clic bouton, ouverture inventaire/coffre
- **Volume:** Contrôlable dans les settings (master, musique, effets, ambiance)
- **Spatialisation:** Sons 3D basés sur distance au joueur

---

## Phase 2 — Survie enrichie

### 2.1 Agriculture

- **Nouveaux blocs:** `WHEAT_0` à `WHEAT_7` (8 stades de croissance), `CARROT_0`-`CARROT_3`, `POTATO_0`-`POTATO_3`
- **Items:** `WHEAT_SEEDS`, `WHEAT`, `CARROT`, `POTATO`
- **Mécanique:**
  - Farmland humidifié (eau à 4 blocs) = croissance accélérée
  - Croissance tick-based (random tick, ~5 min par stade)
  - Récolte = drop graines + produit
  - Planter = clic droit avec graines sur farmland
- **Cross-sprites:** Textures en croix comme tall_grass, variant par stade

### 2.2 Nourriture cuite & Système alimentaire

- **Nouveaux items:** Raw Beef, Cooked Beef, Raw Chicken, Cooked Chicken, Raw Pork, Cooked Pork, Bread, Apple, Mushroom Stew
- **Valeurs nutritives:** Chaque aliment restaure food + saturation différents
  - Cooked Beef: 8 food, 12.8 sat
  - Bread: 5 food, 6 sat
  - Apple: 4 food, 2.4 sat
  - Raw meat: 3 food, 1.8 sat (risque de faim)
- **Consommation:** Clic droit maintenu (1.5s) pour manger

### 2.3 Système de drops

- **Mob drops:** Chaque mob a une loot table
  - Cow → Raw Beef (1-3), Leather (0-2)
  - Pig → Raw Pork (1-3)
  - Chicken → Raw Chicken (1), Feather (0-2)
  - Sheep → Wool (1), Raw Mutton (1-2)
  - Zombie → Rotten Flesh (0-2)
  - Skeleton → Bone (0-2), Arrow (0-2)
  - Spider → String (0-2)
  - Creeper → Gunpowder (0-2)
- **Block drops:** Certains blocs drop autre chose que le bloc
  - Leaves → Apple (2% chance), Stick (5%)
  - Tall Grass → Wheat Seeds (10%)
  - Coal Ore → Coal
  - Diamond Ore → Diamond

### 2.4 Arc & Flèches

- **Items:** `BOW`, `ARROW`
- **Craft:** Bow = 3 Sticks + 3 String, Arrow = Flint + Stick + Feather
- **Mécanique:** Clic droit maintenu = charge (0.5-1.5s), relâche = tire
- **Projectile:** Entité avec physique (gravité, vélocité), dégâts basés sur charge (1-9)
- **Rendu:** Sprite flèche orienté dans la direction du mouvement

### 2.5 Bouclier

- **Item:** `SHIELD`
- **Craft:** 6 Planks + 1 Iron Ingot
- **Mécanique:** Clic droit = bloque (réduit dégâts de 50%), ralentit mouvement
- **Cooldown:** 5s après blocage réussi

### 2.6 Armures

- **Slots:** Casque, Plastron, Jambières, Bottes (4 slots dédiés dans l'inventaire)
- **Matériaux & protection:**
  - Cuir: 7 points d'armure total
  - Fer: 15 points
  - Or: 11 points
  - Diamant: 20 points
- **Réduction dégâts:** `damage * (1 - armorPoints * 0.04)` (max 80% réduction)
- **Durabilité:** Similaire aux outils, perd 1 par hit reçu
- **Craft:** Pattern Minecraft classique
- **UI:** 4 slots armure visibles dans l'inventaire à gauche du joueur

---

## Phase 3 — Monde plus riche

### 3.1 Nouveaux biomes

- **JUNGLE:** Grands arbres 2x2 avec lianes (climbable), bambou, perroquets, humidité élevée
- **SWAMP:** Eau marron, nénuphars, arbres avec mousse, sorcières, brouillard bas
- **MUSHROOM:** Mycelium au sol, champignons géants (tronc + chapeau), mooshrooms
- **SAVANNA:** Herbe sèche jaune, acacias (tronc incliné), éléphants/girafes

### 3.2 Grottes améliorées

- **Stalactites/Stalagmites:** Blocs pointus avec custom geometry
- **Lacs souterrains:** Poches d'eau sous Y=30
- **Veines de minerais:** Blobs plus gros et plus variés en profondeur
- **Grottes luxuriantes:** Mousse, lianes, glow berries sous certains biomes
- **Cavernes ouvertes:** Grandes salles avec piliers naturels

### 3.3 Hauteur du monde

- **CHUNK_HEIGHT:** 64 → 256
- **Impact:** Montagnes jusqu'à Y=200, grottes profondes jusqu'à Y=0, bedrock à Y=0
- **Optimisation:** Section-based chunks (16x16x16 sections, seules les non-vides sont stockées/meshées)

### 3.4 Coffres dans les structures

- **Loot tables:** Par type de structure
  - Village: nourriture, graines, outils bois/pierre
  - Donjon: lingots, diamants, outils fer, enchantements
  - Temple: or, diamants, outils rares
- **Coffres pré-placés:** Positionnés lors de la génération de structures
- **Contenu aléatoire:** Basé sur le seed du monde

### 3.5 Villages vivants

- **PNJ Villageois:** Nouvelle entité, apparence humanoïde
- **Métiers:** Fermier, forgeron, bibliothécaire, boucher, pêcheur
- **Commerce:** Clic droit = UI de troc (items contre items, pas de monnaie)
- **AI:** Wandering dans le village, rentre la nuit, fuit les hostiles
- **Génération:** Maisons assignées, lits, postes de travail

---

## Phase 4 — Combat avancé

### 4.1 Boss : Dragon

- **Spawn:** Arène souterraine spéciale (structure rare profonde)
- **Stats:** 200 HP, 10 dégâts
- **Phases:** Vol (crache feu), atterrissage (attaque mêlée), rage (<50 HP, plus rapide)
- **Drop:** Dragon Egg (trophée), 500 XP
- **Rendu:** Modèle multi-segments (corps, ailes, tête, queue)

### 4.2 Boss : Wither

- **Invocation:** 4 Soul Sand + 3 Wither Skulls
- **Stats:** 300 HP, 8 dégâts + Wither effect
- **Phases:** Vol avec projectiles explosifs, berserk à <150 HP
- **Drop:** Nether Star (crafting beacon), 250 XP

### 4.3 Spawners

- **BlockType:** `SPAWNER` avec metadata (mob type)
- **Mécanique:** Spawn 1 mob toutes les 20-40s si joueur à <16 blocs
- **Apparence:** Cage avec mini-mob tournant à l'intérieur
- **Trouvés dans:** Donjons, forteresses

### 4.4 Système XP

- **Gain:** Tuer mobs (1-5 XP), miner minerais (1-3 XP), cuire items (0.5 XP)
- **Niveaux:** XP cumulatif, formule exponentielle
- **Orbes:** Entités ramassables qui flottent vers le joueur
- **Utilisation:** Enchantements, réparation d'outils

### 4.5 Enchantements

- **Table d'enchantement:** Craft = 4 Obsidian + 2 Diamond + 1 Book
- **Enchantements outils:**
  - Efficacité I-V (vitesse de minage)
  - Fortune I-III (plus de drops)
  - Solidité I-III (durabilité)
- **Enchantements armes:**
  - Tranchant I-V (dégâts)
  - Recul I-II (knockback)
  - Flamme I (feu)
- **Enchantements armure:**
  - Protection I-IV (réduction dégâts)
  - Chute amortie I-IV (réduction fall damage)
- **Coût:** XP levels, aléatoire basé sur level

### 4.6 Potions

- **Table d'alchimie:** Craft = 3 Cobblestone + 1 Blaze Rod
- **Ingrédients:** Nether Wart, Spider Eye, Blaze Powder, Glistering Melon, etc.
- **Effets (durée 3-8 min):**
  - Vitesse, Force, Soin instant, Régénération, Résistance au feu, Vision nocturne, Saut
- **Splash potions:** Lancées, affectent zone

---

## Phase 5 — Confort & Polish

### 5.1 Panneaux

- **BlockType:** `SIGN`
- **Custom geometry:** Panneau sur pied (thin slab + stick)
- **UI:** Input texte (4 lignes, 15 chars/ligne) au placement
- **Rendu:** Texte dessiné sur canvas → texture dynamique

### 5.2 Peintures/Tableaux

- **Entité décorative:** Placée sur un mur
- **Variantes:** 10 peintures de tailles variées (1x1, 2x1, 2x2)
- **Sélection:** Aléatoire au placement

### 5.3 Pistons

- **BlockTypes:** `PISTON`, `STICKY_PISTON`
- **Mécanique:** Activés par redstone (simplifié: clic droit toggle)
- **Pousse:** 1-12 blocs dans la direction du piston
- **Sticky:** Ramène le bloc au retrait

### 5.4 Musique & Ambiance

- **Musique:** 3-4 pistes ambient (piano/guitare/pad), rotation aléatoire avec pauses
- **Ambiance jour:** Oiseaux, vent, eau courante
- **Ambiance nuit:** Crickets, hiboux, vent plus fort
- **Ambiance grotte:** Echo, gouttes d'eau, sons inquiétants
- **Combat:** Musique plus intense lors d'attaques

### 5.5 TNT

- **BlockType:** `TNT`
- **Activation:** Clic droit ou feu/lave à proximité
- **Timer:** 4 secondes, entité clignotante
- **Explosion:** Rayon 4 blocs, détruit les blocs non-bedrock, dégâts aux entités
- **Craft:** 5 Gunpowder + 4 Sand

### 5.6 Bateaux

- **Entité:** Placée sur l'eau, le joueur monte dedans (clic droit)
- **Contrôle:** WASD pour naviguer, vitesse 6 u/s
- **Physique:** Flotte sur l'eau, dérive avec le courant
- **Craft:** 5 Planks

### 5.7 Carte/Minimap

- **UI overlay:** Coin supérieur droit, toggle avec M
- **Rendu:** Canvas 2D, 1 pixel par bloc (top-down vue)
- **Exploration fog:** Zones non visitées en gris
- **Marqueurs:** Position joueur, spawn, lits

### 5.8 Multijoueur (bonus)

- **Serveur:** Node.js WebSocket
- **Sync:** Position joueurs, état des blocs, entités
- **Chat:** Input texte en jeu
- **Max:** 4-8 joueurs par monde
- **Architecture:** Serveur autoritaire pour la physique/combat

---

## Ordre d'implémentation recommandé

| Priorité | Items                                     | Estimation |
| -------- | ----------------------------------------- | ---------- |
| P1       | Coffres, Four, Lit, Escaliers/Dalles      | Phase 1    |
| P1       | Sons de base (pas, casse, placement)      | Phase 1    |
| P2       | Drops mobs, Nourriture cuite, Agriculture | Phase 2    |
| P2       | Arc/Flèches, Armures                      | Phase 2    |
| P3       | Nouveaux biomes, Grottes améliorées       | Phase 3    |
| P3       | Coffres dans structures, Loot tables      | Phase 3    |
| P4       | Système XP, Enchantements                 | Phase 4    |
| P4       | Boss, Spawners                            | Phase 4    |
| P5       | TNT, Bateaux, Pistons                     | Phase 5    |
| P5       | Minimap, Musique, Panneaux                | Phase 5    |
| P6       | Multijoueur                               | Bonus      |

---

## Contraintes techniques

- **Max 200 lignes par fichier** (eslint rule existante)
- **ECS architecture** — nouveaux systèmes dans `gameplay/systems/`
- **Chunk metadata** — étendre pour stocker état des blocs fonctionnels (coffres, fours)
- **Custom geometry** — via `customBlockMesher` existant
- **Web Worker** — la génération de terrain reste dans le worker
- **IndexedDB** — toutes les données persistées dans TomCraftV2
