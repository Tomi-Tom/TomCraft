<div align="center">

<!-- ═══════════════════════════════════════════════════════════════════════ -->
<!--                            HEADER                                     -->
<!-- ═══════════════════════════════════════════════════════════════════════ -->

<br>

```
████████╗ ██████╗ ███╗   ███╗ ██████╗██████╗  █████╗ ███████╗████████╗
╚══██╔══╝██╔═══██╗████╗ ████║██╔════╝██╔══██╗██╔══██╗██╔════╝╚══██╔══╝
   ██║   ██║   ██║██╔████╔██║██║     ██████╔╝███████║█████╗     ██║
   ██║   ██║   ██║██║╚██╔╝██║██║     ██╔══██╗██╔══██║██╔══╝     ██║
   ██║   ╚██████╔╝██║ ╚═╝ ██║╚██████╗██║  ██║██║  ██║██║        ██║
   ╚═╝    ╚═════╝ ╚═╝     ╚═╝ ╚═════╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝        ╚═╝
```

<br>

# 🧊 TomCraft

### _Un monde de voxels infini, directement dans votre navigateur._

<br>

<img src="https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
<img src="https://img.shields.io/badge/Three.js-r170-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js">
<img src="https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
<img src="https://img.shields.io/badge/Vitest-126_tests-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest">
<img src="https://img.shields.io/badge/GLSL-Shaders-FF6F00?style=for-the-badge&logo=opengl&logoColor=white" alt="GLSL">
<img src="https://img.shields.io/badge/version-1.6.2-E8872A?style=for-the-badge" alt="Version">

<br><br>

> **Pas de plugins. Pas de telechargement. Juste des cubes.** 🟫🟩🟦

<br>

---

</div>

## 📸 Captures d'ecran

<div align="center">

> _Bientot disponible — lancez le jeu et explorez par vous-meme !_

| 🌄 Lever de soleil sur les plaines |     🏠 Village genere     |        🌙 Ciel etoile        |
| :--------------------------------: | :-----------------------: | :--------------------------: |
|    _`pnpm dev` pour decouvrir_     | _Structures procedurales_ | _3000 etoiles scintillantes_ |

</div>

---

## 🎮 C'est quoi TomCraft ?

**TomCraft** est un jeu sandbox voxel inspire de Minecraft, construit **entierement from scratch** avec Three.js, TypeScript et Vite. Il tourne **100% cote client** dans un simple onglet de navigateur : pas de serveur, pas de backend, juste du code qui pousse des pixels.

```bash
pnpm install && pnpm dev
```

Ouvrez [http://localhost:5173](http://localhost:5173) et plongez dans l'aventure. ⛏️

---

## ✨ Fonctionnalites

### 🌍 Generation de monde

- **Terrain procedural infini** — Bruit FBM multi-couches avec echelle continentale
- **12 biomes** — Plaines, Foret, Foret de bouleaux, Taiga, Neige, Desert, Mesa, Montagne, Jungle, Marais, Champignons, Savane
- **Rivieres sinueuses** — Profondeur variable, berges lisses
- **Lacs de lave** — Bassins rares cercles de pierre a la surface
- **Veines de minerai** — Charbon, Fer, Or, Diamant via bruit 3D
- **Grottes & ravins** — Exploration souterraine avec sols amenages

### 🏗️ Structures generees

- **Villages** — Maisons a 2 etages, forgeron, etals de marche
- **Cabanes** — Meubles interieurs, jardins clotures, cheminees
- **Tours de guet** — 12 blocs de haut, plateformes multiples
- **Temples du desert** — Colonnes, salles au tresor souterraines
- **Phares** — Anneau de verre, echelle en spirale, balise
- **Huttes de sorciere** — Cabane en epicea sur pilotis
- **Portails en ruine** — Cadres d'obsidienne deteriores (rare)
- **Ponts** — Tablier en chene avec rambardes en barriere

### 🧱 Blocs & objets

- **50+ types de blocs** — Terrain, minerais, variantes de bois, pierre, decoratifs
- **3 types de portes** — Chene, Bouleau, Epicea — geometrie fine, ouverture au clic droit
- **Torches & lanternes** — Sources de lumiere chaude, craftables
- **Barrieres, echelles, cactus** — Geometries non-cubiques personnalisees
- **20 outils** — Pioche, Hache, Pelle, Epee en 5 materiaux (Bois, Pierre, Fer, Or, Diamant)
- **5 materiaux de craft** — Baton, Charbon, Lingot de fer, Lingot d'or, Diamant

### ⚔️ Gameplay

| Fonctionnalite                   | Details                                              |
| -------------------------------- | ---------------------------------------------------- |
| **Modes de jeu**                 | Survie & Creatif                                     |
| **Inventaire complet**           | 27 emplacements + 9 hotbar, glisser-deposer          |
| **Craft 2x2 et 3x3**             | Grille personnelle + Table de craft                  |
| **Combat**                       | Frappez les mobs, flash rouge, degats d'outil        |
| **Sante & faim**                 | Coeurs + barre de nourriture, regeneration naturelle |
| **Degats de chute**              | Attention ou vous mettez les pieds !                 |
| **Sprint & accroupissement**     | Double-tap W / maintenir Shift                       |
| **Ecran de mort**                | Overlay rouge, reapparition ou retour au menu        |
| **Systeme de fourneau**          | Cuisson et fonte des minerais                        |
| **Enchantements**                | Ameliorez vos outils et armures                      |
| **Echanges avec les villageois** | Systeme de commerce complet                          |

### 🐄 Mobs & Intelligence artificielle

- **20+ especes** — Vaches, cochons, moutons, poulets, loups, ours, renards, zombies, squelettes, creepers, araignees, abeilles, poissons, tortues...
- **Systeme de personnalite** — Traits sociaux, paresseux, curieux, timides, agressifs
- **Ecosysteme predateur-proie** — Les loups chassent les moutons, les renards attrapent les poulets
- **Comportement de meute** — Encerclement, approche furtive, embuscade
- **Curiosite** — Les mobs passifs peuvent s'approcher de vous
- **Faim & fatigue** — Les mobs mangent, dorment, se fatiguent

### 🎨 Rendu graphique

- **Greedy meshing** — Fusion des faces pour minimiser les draw calls
- **Geometrie de blocs personnalisee** — Portes fines, cactus inseres, petites lanternes, poteaux
- **Post-processing** — God rays solaires, eclairage chaud, bloom
- **Cycle jour/nuit** — Longues phases jour/nuit, transitions aube/crepuscule
- **Ombres dynamiques** — Shadow maps PCFSoft 2048
- **Eclairage de blocs** — 32 lumieres ponctuelles pour torches, lanternes, lave
- **Brouillard atmospherique** — S'adapte automatiquement a la distance de rendu
- **3000 etoiles** — Distribution aleatoire, tailles variees, scintillement
- **Meteo** — Pluie, tonnerre, eclairs
- **Effets ambiants** — Trainées de vent, poussieres, lucioles nocturnes
- **Etoiles filantes** — Traversent le ciel nocturne

### 🖥️ Interface utilisateur

- **Theme steampunk** — Accents en laiton, police VT323, engrenages animes
- **Titre anime** — Jusqu'a 200px avec texte d'accroche pulsant
- **Particules flottantes** — 250 particules de laiton en arriere-plan du menu
- **Systeme multi-sauvegardes** — Creer plusieurs mondes, jouer/supprimer individuellement
- **Parametres complets** — Distance de rendu, FOV, sensibilite, graphismes, audio, controles
- **Minimap** — Carte en temps reel en haut a droite
- **Boussole** — Orientation cardinale en haut de l'ecran
- **Ecran de debug** — Infos FPS, position, chunk, biome

### 💾 Persistance

- **Sauvegarde automatique** — Chunks, position, inventaire, sante, faim, temps de jeu
- **Restauration complete** — Reprenez exactement la ou vous avez quitte
- **IndexedDB** — Stockage natif du navigateur, aucun serveur necessaire
- **Metadonnees de blocs** — Rotation par bloc pour les portes et mecanismes

### 🌐 Multijoueur

- **WebRTC peer-to-peer** — Connexion directe entre joueurs
- **Mode hote/invite** — Un joueur heberge, les autres rejoignent
- **Synchronisation des blocs** — Les modifications sont partagees en temps reel

---

## 🕹️ Controles

<div align="center">

| Action                 | Touche                                     |
| :--------------------- | :----------------------------------------- |
| 🚶 Se deplacer         | `W` `A` `S` `D`                            |
| 🏃 Sprinter            | Double-tap `W`                             |
| 🦆 S'accroupir         | `Shift`                                    |
| 🦘 Sauter              | `Espace`                                   |
| 👀 Regarder            | Souris                                     |
| ⛏️ Casser un bloc      | Maintenir `Clic gauche`                    |
| 🧱 Placer / Interagir  | `Clic droit`                               |
| 🎒 Ouvrir l'inventaire | `E`                                        |
| 🔢 Selection hotbar    | `1`-`9` ou `Molette`                       |
| 📷 Vue 3eme personne   | `0` ou `V`                                 |
| 🪜 Grimper une echelle | `W`/`Espace` monter, `S`/`Shift` descendre |
| ⏸️ Pause               | `Echap`                                    |

</div>

---

## 🛠️ Stack technique

<div align="center">

| Couche       | Technologie             | Description                       |
| :----------- | :---------------------- | :-------------------------------- |
| 💬 Langage   | **TypeScript 5.6**      | Typage strict, ES2022             |
| 🎮 Moteur 3D | **Three.js r170**       | Rendu WebGL, scene, camera        |
| ⚡ Build     | **Vite 6**              | Dev server ultra-rapide, HMR      |
| 🌊 Bruit     | **simplex-noise 4**     | Generation procedurale            |
| 🗄️ Stockage  | **IndexedDB**           | Persistance cote client           |
| 🧵 Workers   | **Web Workers**         | Generation de terrain hors thread |
| 🧪 Tests     | **Vitest 2**            | 126 tests, couverture V8          |
| 🎨 Shaders   | **GLSL custom**         | Terrain, eau, god rays, bloom     |
| 🔧 Qualite   | **ESLint + Prettier**   | Linting et formatage automatique  |
| 🪝 Hooks     | **Husky + lint-staged** | Pre-commit hooks                  |

</div>

---

## 🚀 Installation & utilisation

### Pre-requis

- [Node.js](https://nodejs.org/) >= 18
- [pnpm](https://pnpm.io/) (recommande) ou npm

### Demarrage rapide

```bash
# 📥 Cloner le depot
git clone https://github.com/Tomi-Tom/TomCraft.git
cd TomCraft

# 📦 Installer les dependances
pnpm install

# 🎮 Lancer le serveur de developpement
pnpm dev
```

Ouvrez [http://localhost:5173](http://localhost:5173) dans votre navigateur et c'est parti !

### Commandes disponibles

```bash
pnpm dev              # 🔥 Serveur de dev avec hot reload
pnpm build            # 📦 Build de production (tsc + vite)
pnpm preview          # 👁️ Previsualiser le build
pnpm test             # 🧪 Lancer les 126 tests
pnpm test:watch       # 👀 Tests en mode watch
pnpm coverage         # 📊 Rapport de couverture
pnpm lint             # 🔍 Verifier le code avec ESLint
pnpm format           # ✨ Formater avec Prettier
pnpm gen-textures     # 🎨 Generer les textures procedurales
pnpm gen-sounds       # 🔊 Generer les sons proceduraux
```

---

## 📁 Structure du projet

```
TomCraft/
├── 📄 index.html              # Point d'entree HTML (UI complete inline)
├── 📄 vite.config.ts           # Configuration Vite + plugin GLSL
├── 📄 tsconfig.json            # Configuration TypeScript stricte
├── 📄 vitest.config.ts         # Configuration des tests
├── 📄 eslint.config.js         # Regles ESLint
│
├── 📂 src/
│   ├── 📄 main.ts              # Bootstrap, menu principal, lancement du jeu
│   ├── 📄 game.ts              # Boucle de jeu, ECS, tick/render
│   ├── 📄 gameSave.ts          # Sauvegarde/restauration joueur
│   ├── 📄 gameInit.ts          # Initialisation des sous-systemes
│   │
│   ├── 📂 core/                # Fondations du moteur
│   │   ├── 📂 ecs/             #   Systeme Entite-Composant (ECS)
│   │   ├── 📂 events/          #   Bus d'evenements
│   │   ├── 📂 math/            #   Bruit, PRNG, utilitaires math
│   │   └── 📂 utils/           #   Constantes, helpers
│   │
│   ├── 📂 world/               # Simulation du monde
│   │   ├── 📂 block/           #   Types de blocs, proprietes
│   │   ├── 📂 chunk/           #   Gestion des chunks 16x16x64
│   │   ├── 📂 generation/      #   Generation procedurale (biomes, grottes, structures)
│   │   ├── 📂 meshing/         #   Greedy mesher + geometries custom
│   │   ├── 📂 fluid/           #   Simulation eau/lave
│   │   ├── 📂 lighting/        #   Propagation de lumiere
│   │   ├── 📂 storage/         #   Persistance IndexedDB
│   │   └── 📂 workers/         #   Web Worker de generation
│   │
│   ├── 📂 render/              # Pipeline de rendu
│   │   ├── 📂 shaders/         #   GLSL (terrain, eau, god rays, bloom)
│   │   ├── 📂 sky/             #   Ciel, etoiles, etoiles filantes
│   │   ├── 📂 effects/         #   Particules, meteo, lumiere de blocs
│   │   ├── 📂 systems/         #   Rendu des mobs, joueur, objets
│   │   └── 📄 ...              #   Camera, scene, post-processing
│   │
│   ├── 📂 gameplay/            # Logique de jeu
│   │   ├── 📂 components/      #   Composants ECS (sante, faim, inventaire...)
│   │   ├── 📂 systems/         #   49 systemes (physique, combat, IA, redstone...)
│   │   ├── 📂 crafting/        #   Recettes et resolveur de craft
│   │   └── 📂 data/            #   Enchantements, nourriture, loots
│   │
│   ├── 📂 network/             # Multijoueur WebRTC
│   │   ├── 📄 peerConnection.ts
│   │   ├── 📄 hostSystem.ts
│   │   ├── 📄 guestSystem.ts
│   │   └── 📄 protocol.ts
│   │
│   ├── 📂 audio/               # Moteur audio
│   │   ├── 📄 soundSystem.ts   #   Systeme de sons global
│   │   ├── 📄 audioEngine.ts   #   Moteur procedural
│   │   ├── 📄 ambientMusic.ts  #   Musique ambiante
│   │   └── 📄 biomeAmbience.ts #   Sons par biome
│   │
│   ├── 📂 ui/                  # Interface utilisateur (40+ fichiers)
│   │   ├── 📄 menu.ts          #   Menu principal steampunk
│   │   ├── 📄 hotbar.ts        #   Barre d'outils
│   │   ├── 📄 inventoryUI.ts   #   Inventaire complet
│   │   ├── 📄 craftingTableUI.ts  # Table de craft 3x3
│   │   ├── 📄 furnaceUI.ts     #   Interface du fourneau
│   │   ├── 📄 enchantUI.ts     #   Table d'enchantement
│   │   ├── 📄 tradeUI.ts       #   Commerce avec les villageois
│   │   └── 📄 ...              #   Debug, minimap, boussole, parametres...
│   │
│   └── 📂 tests/               # Tests unitaires
│
├── 📂 scripts/                 # Outils de generation
│   ├── 📄 generate-textures.js #   Generateur de textures procedurales
│   ├── 📄 generate-sounds.js   #   Generateur de sons proceduraux
│   └── 📄 ...                  #   Autres scripts utilitaires
│
├── 📂 docs/                    # Documentation technique
│   ├── 📄 architecture.md      #   Vue d'ensemble de l'architecture
│   ├── 📄 engine.md            #   Documentation du moteur
│   ├── 📄 gameplay.md          #   Mecanique de jeu
│   └── 📄 rendering.md         #   Pipeline de rendu
│
└── 📂 public/assets/           # Ressources statiques (textures, sons)
```

---

## 🏛️ Points forts de l'architecture

<div align="center">

```
┌─────────────────────────────────────────────────────────────────────┐
│                           main.ts                                   │
│            Bootstrap · Boucle de jeu · Interactions                 │
└──────────┬──────────────────────┬───────────────────────────────────┘
           │                      │
   ┌───────▼──────────┐  ┌───────▼───────────────────────────────────┐
   │   Couche UI      │  │           Couche Moteur                    │
   │  40+ modules     │  │  ECS · Chunks · Generation · Physique      │
   │  Theme steampunk │  │  Craft · Combat · IA · Redstone            │
   └──────────────────┘  └────────────────────┬──────────────────────┘
                                              │
                         ┌────────────────────▼──────────────────────┐
                         │           Couche Worker                    │
                         │   Generation de terrain hors thread        │
                         │   Communication par transferables          │
                         └───────────────────────────────────────────┘
           ┌─────────────────────────────────────────────────────────┐
           │                  Couche Rendu                            │
           │  Three.js · Shaders GLSL · Post-processing              │
           │  Greedy meshing · Eclairage · Particules                │
           └─────────────────────────────────────────────────────────┘
```

</div>

- **ECS (Entity Component System)** — Entites composables avec 17 types de composants et 49 systemes
- **Chunks 16x16x64** — Stockage en `Uint8Array` plat, acces memoire optimise pour le mesher
- **Web Worker** — Generation de terrain dans un thread dedie, zero-copy via transferables
- **Pipeline de shaders** — Materiau terrain avec atlas lookup, AO, ombres, lumieres ponctuelles, brouillard
- **Simulation de fluides** — Eau et lave avec propagation par niveaux
- **Mesher de geometrie custom** — Formes non-cubiques pour portes, barrieres, torches, cactus, echelles

---

## 👨‍💻 Auteur

<div align="center">

Cree avec ❤️ et beaucoup de ☕ par

### **Tomi-Tom**

[![GitHub](https://img.shields.io/badge/GitHub-Tomi--Tom-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Tomi-Tom)

</div>

---

## 📜 Licence

Le code est un projet personnel, tous droits reserves.

**Textures** — les textures de `public/assets/textures/pixel-perfection/` (et les
blocs qui en derivent) proviennent du pack **Pixel Perfection Community Edition**,
d'apres *Pixel Perfection* de XSSheep, distribue sous licence
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Elles restent sous
cette licence.

---

<div align="center">

<br>

_Construit avec des cubes et de la cafeine._ ☕🧊

**TomCraft v1.6.2**

<br>

</div>
