# Refonte du système de fluides — spec

**Date** : 2026-05-12
**Auteur** : design issu d'un brainstorm avec Tomi-Tom
**Statut** : à implémenter (writing-plans suit)

---

## 1. Contexte et objectif

TomCraft (jeu voxel TypeScript + Three.js) possède actuellement un système d'eau et de lave qui souffre de plusieurs limitations :

- **Mesh cubique** : l'eau est rendue comme des blocs pleins ; aucun rendu de hauteur partielle visible alors que la simulation gère des niveaux 0–8.
- **Couplage avec le greedy mesher du terrain** : les faces d'eau sont émises par le même mesher que les blocs solides, ce qui rend le greedy mesher monolithique (~600 LOC) et freine toute évolution de l'eau.
- **Shader spécifique à l'eau** : `water.{vert,frag}.glsl` ne factorise rien — ajouter un nouveau fluide impose un duplicate complet.
- **Pas de courants** : la simulation ne calcule pas de direction d'écoulement, donc aucune interaction "l'eau qui coule pousse les entités".

L'objectif de ce rework est de remplacer ce système par une **architecture générique modulaire** où chaque fluide (eau, lave, futurs) est une instance d'un même framework, avec :

- Hauteur partielle visible (16 niveaux discrets) avec **coins lissés** entre cellules.
- **Courants directionnels** (8 directions cardinales) qui poussent les entités immergées.
- Mesh fluide **séparé** du greedy mesher terrain.
- **Shader unique paramétré** par le `FluidDef` (palette, vagues, foam, opacité, émission).
- Saves cassées (DB version bumpée, anciens mondes supprimables uniquement).

Esthétique cible : **voxel stylisé cohérent** — la surface reste visiblement à blocs (pas de mesh continu lisse), mais avec hauteur partielle et coins inclinés pour un look "Minecraft amélioré".

## 2. Cadrage et non-objectifs

### Inclus

- Système de fluides générique avec eau et lave comme instances initiales.
- Hauteur partielle visible (16 niveaux), coins lissés multi-cellules.
- Courants directionnels (calcul + stockage + push entités).
- Mesh fluide dédié, par chunk × par fluide.
- Shader fluide unique paramétré.
- Migration cassée des saves (DB_VERSION 5).
- Tests par module (sim, mesh, material).

### Exclus de ce rework

- Splash particles à l'immersion (couvert par `fluidEffectsSystem` actuel, inchangé).
- Wake / sillage derrière entités (gameplay choisi : courants seuls).
- Marées globales (oscillation du niveau de la mer).
- Vraies réflexions planar / SSR / cubemap.
- Réfraction des objets immergés (uniform en place mais non branché en v1).
- Caustiques sous-marines.
- Migration des anciens mondes (choix : casser).

## 3. Architecture globale

### 3.1 Arborescence cible

```
src/world/fluid/
├── core/
│   ├── fluidDef.ts             # Interface FluidDef étendue
│   ├── fluidRegistry.ts        # registerFluid, getFluidDef, getFluidForBlock, allFluids
│   └── fluidState.ts           # Encodage chunk : level (4b) + flowDir (4b), helpers, FLOW_VECTORS
│
├── sim/
│   ├── simulation.ts           # Orchestrateur tick → drain queue → process updates
│   ├── flowRules.ts            # tryFlowDown, spreadHorizontally, retraction, spreadOntoSurface
│   ├── flowDirection.ts        # computeFlowDir, quantize8, recomputeFlowAround
│   ├── tickQueue.ts            # Queue d'updates avec budget temporel
│   └── interactions.ts         # water+lava → cobblestone/obsidian (data-driven future)
│
└── mesh/
    ├── fluidMesher.ts          # buildFluidMesh(chunk, neighbors, fluid) → MeshData
    ├── cornerHeight.ts         # cornerHeight aux 4 coins partagés
    ├── faceEmitter.ts          # emitTopQuad, emitLateralQuad, emitBottomQuad
    ├── flowEncoding.ts         # flowToRadians pour vertex attribute
    └── remeshQueue.ts          # markChunkForRemesh, flushFluidRemesh

src/render/shaders/fluid/
├── fluidMaterial.ts            # Factory createFluidMaterial(fluid, atlas) → ShaderMaterial
├── fluid.vert.glsl             # Vagues paramétrées, flow attributes
└── fluid.frag.glsl             # Depth tint, foam, fresnel, emission, opacity, fog

src/render/
└── chunkMeshManager.ts         # Étendu : Map<chunkKey, { opaque, fluids: Map<fluidId, Mesh> }>

src/gameplay/systems/
└── fluidSystem.ts              # Étendu : applyFlowPush(velocity, cm, fluid, dt)

src/world/storage/
├── worldStorage.ts             # DB_VERSION = 5, onUpgradeNeeded wipe chunks stores
└── migrations.ts               # markAllWorldsOutdated
```

### 3.2 Fichiers supprimés ou déplacés

| Avant                                  | Après                                                                        |
| -------------------------------------- | ---------------------------------------------------------------------------- |
| `src/world/fluid/fluidType.ts`         | split en `core/fluidDef.ts` + `core/fluidRegistry.ts`                        |
| `src/world/fluid/fluidSimulation.ts`   | split en `sim/simulation.ts` + `sim/flowRules.ts`                            |
| `src/world/fluid/fluidTickQueue.ts`    | `sim/tickQueue.ts`                                                           |
| `src/world/fluid/fluidInteractions.ts` | `sim/interactions.ts`                                                        |
| `src/world/fluid/fluidUtils.ts`        | split : helpers state → `core/fluidState.ts`, remesh → `mesh/remeshQueue.ts` |
| `src/render/shaders/water.vert.glsl`   | supprimé                                                                     |
| `src/render/shaders/water.frag.glsl`   | supprimé                                                                     |

### 3.3 Flux runtime

```
[génération chunk]
  worker remplit chunk.blocks (eau / lave)
  worker NE calcule PAS flowDir (fait au main thread après load)

[chargement main thread]
  pour chaque fluide enregistré :
    fluidMesher.build(chunk, neighbors, fluid) → MeshData
    chunkMeshManager.uploadFluidMesh(chunkKey, fluid.id, meshData)
  scheduleChunkFluidUpdates(chunk) → premier tick calcule flowDir

[chaque tick]
  fluidSimulation.tick(cm, bus) :
    tickQueue.drain (budget temporel) →
      pour chaque update :
        processInteractions (water+lava)
        applyFlowRules (down / horizontal / retract / spread surface)
        recomputeFlowAround (cellule + 4 voisins)
        markChunkForRemesh
  flushFluidRemesh → ChunkMeshed event

[chaque tick - physicsSystem / fluidSystem]
  pour chaque entité avec collider :
    block = getWorldBlock(t.x, t.y + h/2, t.z)
    fluid = getFluidForBlock(block)
    si fluid : applyDrag, applyBuoyancy, applyDamage
    si fluid.flow.enabled : applyFlowPush(velocity, ...)
```

### 3.4 Extensibilité

Ajouter un nouveau fluide :

```typescript
registerFluid({
  id: 'acid',
  sourceBlock: BlockType.ACID,
  flowingBlock: BlockType.FLOWING_ACID,
  spread: { maxDistance: 6, delay: 8, flowsDownFirst: true, canReplace: REPLACEABLE_AIR_PLANTS },
  effects: { damagePerSecond: 8, movementModifier: 0.3, lightEmission: 0 },
  flow: { enabled: true, pushStrength: 0.4, visualSpeed: 0.8 },
  visual: { shallowColor: [...], deepColor: [...], /* etc. */ },
});
```

Aucune modification du mesher, du shader, ou de la simulation. Un draw call de plus par chunk où le fluide est présent.

## 4. Modèle de données : `FluidDef`

### 4.1 Interface complète

```typescript
// src/world/fluid/core/fluidDef.ts

export interface FluidDef {
  /** Identifiant unique du fluide. */
  id: string;

  /** Bloc source (saturé, niveau maximal). */
  sourceBlock: BlockType;
  /** Bloc qui s'écoule (niveau 1..MAX-1). */
  flowingBlock: BlockType;

  /** Comportement de propagation. */
  spread: {
    /** Niveaux horizontaux max (water=12, lava=4). */
    maxDistance: number;
    /** Ticks entre updates (water=4, lava=30). */
    delay: number;
    /** Le fluide privilégie-t-il la chute verticale ? */
    flowsDownFirst: boolean;
    /** Blocs que le fluide peut écraser (air, plantes…). */
    canReplace: ReadonlySet<BlockType>;
  };

  /** Effets sur les entités immergées. */
  effects: {
    damagePerSecond: number; // 0 / 4
    movementModifier: number; // 0.4 / 0.2
    lightEmission: number; // 0 / 15
  };

  /** Courants directionnels. */
  flow: {
    enabled: boolean; // true / false
    pushStrength: number; // m/s² par niveau saturé (0.6 / 0)
    visualSpeed: number; // multiplicateur scroll UV (1.0 / 0.2)
  };

  /** Paramètres visuels (consommés par le shader via uniforms). */
  visual: {
    shallowColor: readonly [number, number, number]; // RGB 0..1
    deepColor: readonly [number, number, number];
    foamColor: readonly [number, number, number];
    waveAmplitude: number; // m
    waveFrequency: number;
    waveSpeed: number;
    opacityShallow: number; // 0..1
    opacityDeep: number;
    fresnelStrength: number; // 0..1 (0 = pas de reflet ciel)
    emission: number; // 0..1 (lava glow)
    foamThreshold: number; // 0..1
    refractionStrength: number; // 0..1 (placeholder v1, non branché)
    tileIndex: number; // index dans l'atlas
  };
}
```

### 4.2 Enregistrements initiaux

```typescript
// water
registerFluid({
  id: 'water',
  sourceBlock: BlockType.WATER,
  flowingBlock: BlockType.FLOWING_WATER,
  spread: { maxDistance: 12, delay: 4, flowsDownFirst: true, canReplace: REPLACEABLE_AIR_PLANTS },
  effects: { damagePerSecond: 0, movementModifier: 0.4, lightEmission: 0 },
  flow: { enabled: true, pushStrength: 0.6, visualSpeed: 1.0 },
  visual: {
    shallowColor: [0.3, 0.65, 0.85],
    deepColor: [0.05, 0.18, 0.4],
    foamColor: [0.95, 0.98, 1.0],
    waveAmplitude: 0.08,
    waveFrequency: 0.9,
    waveSpeed: 1.2,
    opacityShallow: 0.55,
    opacityDeep: 0.88,
    fresnelStrength: 0.45,
    emission: 0,
    foamThreshold: 0.7,
    refractionStrength: 0.12,
    tileIndex: WATER_TILE,
  },
});

// lava
registerFluid({
  id: 'lava',
  sourceBlock: BlockType.LAVA,
  flowingBlock: BlockType.FLOWING_LAVA,
  spread: { maxDistance: 4, delay: 30, flowsDownFirst: true, canReplace: REPLACEABLE_AIR_PLANTS },
  effects: { damagePerSecond: 4, movementModifier: 0.2, lightEmission: 15 },
  flow: { enabled: false, pushStrength: 0, visualSpeed: 0.2 },
  visual: {
    shallowColor: [1.0, 0.55, 0.15],
    deepColor: [0.7, 0.15, 0.05],
    foamColor: [1.0, 0.85, 0.5],
    waveAmplitude: 0.03,
    waveFrequency: 0.4,
    waveSpeed: 0.3,
    opacityShallow: 1.0,
    opacityDeep: 1.0,
    fresnelStrength: 0,
    emission: 1.0,
    foamThreshold: 0.6,
    refractionStrength: 0,
    tileIndex: LAVA_TILE,
  },
});
```

### 4.3 Registry

```typescript
// src/world/fluid/core/fluidRegistry.ts

const registry = new Map<string, FluidDef>();
const blockToFluid = new Map<BlockType, FluidDef>();

export function registerFluid(def: FluidDef): void;
export function getFluidDef(id: string): FluidDef | undefined;
export function getFluidForBlock(block: BlockType): FluidDef | undefined;
export function isSourceBlock(block: BlockType): boolean;
export function isFlowingBlock(block: BlockType): boolean;
export function allFluids(): FluidDef[];
```

Identique à l'API actuelle de `fluidType.ts`, juste split en 2 fichiers.

## 5. Encodage du state dans le chunk

### 5.1 Format

Un octet par voxel, stocké dans `chunk.fluidState: Uint8Array` (renommé depuis `chunk.light`) :

```
bit 7 6 5 4 | bit 3 2 1 0
   flowDir  |    level
```

- **bits 0–3** : niveau du fluide, `0..15` (était `0..8` avant)
- **bits 4–7** : direction du courant, `0..15`
  - `0` = still / pas de courant
  - `1..8` = N, NE, E, SE, S, SW, W, NW (par pas de 45°)
  - `9..15` = réservé pour usage futur

### 5.2 Helpers

```typescript
// src/world/fluid/core/fluidState.ts

export const LEVEL_MASK = 0x0f;
export const FLOW_MASK = 0xf0;
export const FLOW_SHIFT = 4;

export const FLUID_LEVEL_MAX = 15;
export const FLOW_STILL = 0;
export const FLOW_N = 1;
export const FLOW_NE = 2;
export const FLOW_E = 3;
export const FLOW_SE = 4;
export const FLOW_S = 5;
export const FLOW_SW = 6;
export const FLOW_W = 7;
export const FLOW_NW = 8;

export function getLevel(state: number): number;
export function getFlow(state: number): number;
export function makeState(level: number, flow: number): number;

/** Vecteur 2D unité (dx, dz) pour chaque valeur FLOW_*. Index 0 = still → (0,0). */
export const FLOW_VECTORS: ReadonlyArray<readonly [number, number]> = [
  [0, 0], // FLOW_STILL
  [0, -1], // FLOW_N
  [0.707, -0.707], // FLOW_NE
  [1, 0], // FLOW_E
  [0.707, 0.707], // FLOW_SE
  [0, 1], // FLOW_S
  [-0.707, 0.707], // FLOW_SW
  [-1, 0], // FLOW_W
  [-0.707, -0.707], // FLOW_NW
];
```

### 5.3 API `Chunk`

```typescript
// src/world/chunk/chunk.ts

export class Chunk {
  readonly fluidState: Uint8Array; // remplace `light`

  getFluidLevel(x, y, z): number; // existant, lecture des 4 bits bas
  setFluidLevel(x, y, z, lvl): void; // préserve les bits flow
  getFluidFlow(x, y, z): number; // NEW, lecture des 4 bits hauts
  setFluidFlow(x, y, z, flow): void; // NEW, préserve les bits level

  serializeFluidState(): ArrayBuffer;
  /** Étend la signature `deserialize` existante avec un buffer fluidState
   *  optionnel ; rejette si byteLength !== CHUNK_VOLUME. */
  static deserialize(
    cx: number,
    cz: number,
    blocksBuf: ArrayBuffer,
    fluidStateBuf?: ArrayBuffer,
    metaBuf?: ArrayBuffer,
  ): Chunk;
}
```

### 5.4 Migration

```typescript
// src/world/storage/worldStorage.ts
const DB_VERSION = 5; // était 4

function onUpgradeNeeded(db, oldVersion) {
  if (oldVersion < 5) {
    // Niveau de fluide passe de 0..8 à 0..15, encodage incompatible
    for (const name of ['chunks', 'fluids', 'meta', 'tiles']) {
      if (db.objectStoreNames.contains(name)) db.deleteObjectStore(name);
    }
    db.createObjectStore('chunks');
    db.createObjectStore('fluids');
    db.createObjectStore('meta');
    db.createObjectStore('tiles');
    markAllWorldsOutdated(db);
  }
}
```

UI : au premier lancement post-update, le menu monde liste les mondes existants avec un badge "outdated". Clic Play sur un monde outdated → modale "Mise à jour majeure — ce monde ne peut plus être joué. Supprimer ?" avec actions Supprimer (danger) / Annuler.

## 6. Simulation (`src/world/fluid/sim/`)

### 6.1 `simulation.ts` (orchestrateur)

```typescript
import { tickQueue } from './tickQueue';
import { applyFlowRules } from './flowRules';
import { processInteractions } from './interactions';
import { flushFluidRemesh } from '../mesh/remeshQueue';

export function tickFluidSimulation(cm: ChunkManager, bus: EventBus): void {
  tickQueue.drain(cm, bus, (x, y, z) => {
    if (processInteractions(cm, bus, x, y, z)) return;
    applyFlowRules(cm, bus, x, y, z);
  });
  flushFluidRemesh(cm, bus);
}
```

### 6.2 `flowRules.ts`

Reprise de la logique actuelle (`fluidSimulation.ts`) avec un appel à `recomputeFlowAround` après chaque modification :

```typescript
export function applyFlowRules(cm, bus, x, y, z) {
  const block = getWorldBlock(cm, x, y, z);
  const fluid = getFluidForBlock(block);
  if (!fluid) return;
  const isSource = block === fluid.sourceBlock;
  const level = isSource ? FLUID_LEVEL_MAX : getLevel(cm, x, y, z);

  if (tryFlowDown(cm, x, y, z, fluid)) {
    recomputeFlowAround(cm, x, y, z, fluid);
    return;
  }
  const belowFluid = getFluidForBlock(getWorldBlock(cm, x, y - 1, z));
  if (belowFluid !== fluid) spreadHorizontally(cm, x, y, z, fluid, level);
  if (isSource) spreadOntoSurface(cm, x, y, z, fluid);
  if (!isSource) retractIfNeeded(cm, x, y, z, fluid);

  recomputeFlowAround(cm, x, y, z, fluid);
}
```

Toutes les sous-fonctions (tryFlowDown, spreadHorizontally, spreadOntoSurface, retractIfNeeded, computeExpectedLevel) sont des reprises directes de l'existant, ajustées pour `FLUID_LEVEL_MAX = 15` et le nouveau format `fluidState`.

### 6.3 `flowDirection.ts`

```typescript
const NEIGHBORS_4: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** Calcule la direction du courant d'une cellule. Retourne FLOW_STILL si pas applicable. */
export function computeFlowDir(cm, x, y, z, fluid): number {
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
  if (dx === 0 && dz === 0) return FLOW_STILL;
  return quantize8(dx, dz);
}

function quantize8(dx: number, dz: number): number {
  // Convention : on utilise atan2(dz, dx) car FLOW_VECTORS encode (dx, dz)
  // avec z croissant vers le sud (cohérent avec world coords). L'angle 0
  // pointe vers l'est (+X), π/2 vers le sud (+Z), -π/2 vers le nord (-Z).
  const TWO_PI = Math.PI * 2;
  const angle = Math.atan2(dz, dx);
  const normalized = (angle + TWO_PI) % TWO_PI; // [0, 2π)
  const sector = Math.round(normalized / (Math.PI / 4)) % 8;
  return SECTOR_TO_FLOW[sector];
}

// Mapping sector → FLOW_* (à enumérer, doit rester aligné avec FLOW_VECTORS) :
//   sector 0 (angle ≈ 0)        → FLOW_E    (+X)
//   sector 1 (angle ≈ π/4)      → FLOW_SE   (+X, +Z)
//   sector 2 (angle ≈ π/2)      → FLOW_S    (+Z)
//   sector 3 (angle ≈ 3π/4)     → FLOW_SW   (-X, +Z)
//   sector 4 (angle ≈ π)        → FLOW_W    (-X)
//   sector 5 (angle ≈ 5π/4)     → FLOW_NW   (-X, -Z)
//   sector 6 (angle ≈ 3π/2)     → FLOW_N    (-Z)
//   sector 7 (angle ≈ 7π/4)     → FLOW_NE   (+X, -Z)
const SECTOR_TO_FLOW: ReadonlyArray<number> = [
  FLOW_E,
  FLOW_SE,
  FLOW_S,
  FLOW_SW,
  FLOW_W,
  FLOW_NW,
  FLOW_N,
  FLOW_NE,
];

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

### 6.4 `tickQueue.ts`

Budget temporel plutôt que nombre fixe :

```typescript
const BUDGET_MS_PER_TICK = 4;

export const tickQueue = {
  pending: [] as FluidUpdate[],
  scheduled: new Set<string>(),

  schedule(x, y, z, delay): void {
    const key = `${x},${y},${z}`;
    if (this.scheduled.has(key)) return;
    this.scheduled.add(key);
    this.pending.push({ x, y, z, ticksRemaining: delay });
  },

  drain(cm, bus, process): void {
    const deadline = performance.now() + BUDGET_MS_PER_TICK;
    // décrémenter ticksRemaining, traiter ceux à 0 tant qu'on a du budget
    // updates non traitées restent en queue pour le prochain tick
  },
};
```

### 6.5 `interactions.ts`

Reprise directe de `fluidInteractions.ts` avec les mêmes règles (water+lava → cobblestone/obsidian). API exportée :

```typescript
export function processInteractions(cm, bus, x, y, z): boolean;
```

## 7. Mesh (`src/world/fluid/mesh/`)

### 7.1 Principe

Pour chaque chunk et chaque fluide enregistré, construire un mesh dédié avec :

- 1 **top face** par cellule de fluide (sauf si saturée + cellule au-dessus du même fluide)
- 1 **bottom face** par cellule (sauf si cellule en-dessous est même fluide)
- 0–4 **faces latérales** selon comparaison aux voisins (vide / autre fluide / même fluide plus bas)

Pas de greedy merging. Les fluides bougent trop, le bénéfice est marginal.

### 7.2 `cornerHeight.ts`

La hauteur d'un coin de top face est partagée entre les 4 cellules diagonales :

```typescript
export function cornerHeight(cm, x, y, z, fluid): number {
  const cells = [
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

Effet : sur une plage, le coin extérieur (côté terre) descend ; le coin central monte → l'eau forme une pente naturelle vers le large.

### 7.3 `faceEmitter.ts`

```typescript
export function emitFluidCell(buf, cm, cx, cz, x, y, z, fluid) {
  const wx = cx * CHUNK_WIDTH + x;
  const wz = cz * CHUNK_DEPTH + z;
  const flow = chunkAt(cm, cx, cz).getFluidFlow(x, y, z);
  const flowAngle = flowToRadians(flow); // -1 si still
  const levelNorm = effectiveLevel(cm, wx, y, wz, fluid) / FLUID_LEVEL_MAX;
  const foamMask = foamMaskAt(cm, wx, y, wz); // 0..1

  // Top face avec 4 hauteurs aux coins.
  // Convention de nommage : hAB où A = offset X (0 ou 1), B = offset Z (0 ou 1).
  // localHeights est le tuple [h00, h10, h01, h11] passé aux émetteurs latéraux.
  const h00 = cornerHeight(cm, wx, y, wz, fluid);
  const h10 = cornerHeight(cm, wx + 1, y, wz, fluid);
  const h01 = cornerHeight(cm, wx, y, wz + 1, fluid);
  const h11 = cornerHeight(cm, wx + 1, y, wz + 1, fluid);
  const localHeights = [h00, h10, h01, h11] as const;

  const aboveSame = getFluidForBlock(getWorldBlock(cm, wx, y + 1, wz)) === fluid;
  if (!aboveSame && h00 + h10 + h01 + h11 > 0) {
    emitTopQuad(buf, x, y, z, h00, h10, h01, h11, levelNorm, flowAngle, foamMask);
  }

  // Faces latérales : pour chaque voisin
  for (const dir of FACES_4_HORIZONTAL) {
    const nb = getWorldBlock(cm, wx + dir.dx, y, wz + dir.dz);
    const nbFluid = getFluidForBlock(nb);
    if (nbFluid === fluid) {
      const nbHeights = computeNeighborTopHeights(cm, wx + dir.dx, y, wz + dir.dz, fluid, dir);
      if (needsLateralFace(localHeights, nbHeights)) {
        emitLateralQuad(buf, x, y, z, dir, localHeights, nbHeights, levelNorm, flowAngle, foamMask);
      }
    } else if (canRenderAgainst(nb)) {
      emitLateralQuad(buf, x, y, z, dir, localHeights, [0, 0], levelNorm, flowAngle, foamMask);
    }
  }

  // Bottom face
  const below = getWorldBlock(cm, wx, y - 1, wz);
  if (canRenderAgainst(below) && getFluidForBlock(below) !== fluid) {
    emitBottomQuad(buf, x, y, z, levelNorm, flowAngle, 0);
  }
}

function foamMaskAt(cm, wx, y, wz): number {
  for (const [dx, dz] of NEIGHBORS_8) {
    const b = getWorldBlock(cm, wx + dx, y, wz + dz);
    if (isSolid(b) && getFluidForBlock(b) === undefined) return 1.0;
  }
  return 0.0;
}
```

### 7.4 Attributs vertex

```typescript
export interface FluidMeshBuffers {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  levels: Float32Array; // 0..1, attribut "level"
  flowAngles: Float32Array; // radians ou -1, attribut "flowAngle"
  foam: Float32Array; // 0..1, attribut "foam"
  indices: Uint32Array;
}
```

Pas d'AO (foam le remplace), pas de tileIndex (un mesh = un fluide = un matériau).

### 7.5 `fluidMesher.ts`

```typescript
export function buildFluidMesh(chunk, neighbors, fluid): MeshData {
  const buf = makeBuffers();
  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (getFluidForBlock(block) !== fluid) continue;
        emitFluidCell(buf, cmAdapter(chunk, neighbors), chunk.cx, chunk.cz, x, y, z, fluid);
      }
    }
  }
  return finalize(buf);
}
```

L'adapter `cmAdapter` simule l'API `ChunkManager` mais ne renvoie que `chunk` et `neighbors` (pas d'accès à des chunks plus éloignés). Permet de tester le mesher sans `ChunkManager` réel.

### 7.6 `remeshQueue.ts`

Reprise des helpers actuels (`markChunkForRemesh`, `flushFluidRemesh`) déplacés dans le sous-dossier mesh. La différence : `flushFluidRemesh` reconstruit **un mesh par fluide** au lieu d'un mesh d'eau unique.

```typescript
const pendingRemesh = new Set<string>(); // chunkKey

export function markChunkForRemesh(_cm, wx, wz): void;

export function flushFluidRemesh(cm, bus): void {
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

### 7.7 Intégration `ChunkMeshManager`

```typescript
// src/render/chunkMeshManager.ts

export interface ChunkMeshSet {
  opaque: Mesh;
  fluids: Map<string, Mesh>; // fluidId → Mesh
}

class ChunkMeshManager {
  // À l'event 'ChunkMeshed' : opaque
  // À l'event 'FluidMeshed' : fluid mesh par id, dispose si data vide

  private uploadFluidMesh(chunkKey, fluidId, data): void {
    const existing = this.meshes.get(chunkKey)?.fluids.get(fluidId);
    if (data.indices.length === 0) {
      if (existing) {
        this.scene.remove(existing);
        disposeMesh(existing);
      }
      this.meshes.get(chunkKey)?.fluids.delete(fluidId);
      return;
    }
    const geometry = buildBufferGeometry(data);
    const material = this.fluidMaterials.get(fluidId)!; // map fluidId → ShaderMaterial
    const mesh = new Mesh(geometry, material);
    if (existing) this.scene.remove(existing);
    this.scene.add(mesh);
    /* fade-in alpha sur 0.3s */
  }
}
```

### 7.8 Performance et budget

- Worst case par chunk : 4096 cellules × (1 top + 4 sides + 1 bottom) × 4 vertices = ~98 304 vertices. En pratique : mer ouverte ~256 cellules × 1 top = ~1024 vertices.
- Draw calls : 1 opaque + N fluides présents (souvent 1, parfois 2 si lave proche).
- Mesh main thread (pas worker) : volumetric small, accessible direct au `ChunkManager`. Migration vers worker possible plus tard si profilage l'exige.

## 8. Shader générique (`src/render/shaders/fluid/`)

### 8.1 `fluidMaterial.ts`

Factory qui crée un `ShaderMaterial` par fluide, uniforms initiaux remplis depuis le `FluidDef.visual` :

```typescript
import vert from './fluid.vert.glsl';
import frag from './fluid.frag.glsl';

export function createFluidMaterial(fluid: FluidDef, atlas: Texture): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    transparent: fluid.visual.opacityDeep < 1.0,
    depthWrite: fluid.visual.opacityDeep >= 1.0,
    side: DoubleSide,
    uniforms: {
      // partagés (mis à jour chaque frame par shaderUniforms.ts)
      uAtlas: { value: atlas },
      uTime: { value: 0 },
      uDaylight: { value: 0 },
      uFogColor: { value: new Color() },
      uFogNear: { value: 60 },
      uFogFar: { value: 130 },
      uBlocksPerRow: { value: 16 },
      uBlockRows: { value: 32 },

      // spécifiques au fluide (constantes pour la durée du matériau)
      uShallowColor: { value: new Color(...fluid.visual.shallowColor) },
      uDeepColor: { value: new Color(...fluid.visual.deepColor) },
      uFoamColor: { value: new Color(...fluid.visual.foamColor) },
      uWaveAmplitude: { value: fluid.visual.waveAmplitude },
      uWaveFrequency: { value: fluid.visual.waveFrequency },
      uWaveSpeed: { value: fluid.visual.waveSpeed },
      uOpacityShallow: { value: fluid.visual.opacityShallow },
      uOpacityDeep: { value: fluid.visual.opacityDeep },
      uFresnelStrength: { value: fluid.visual.fresnelStrength },
      uEmission: { value: fluid.visual.emission },
      uFoamThreshold: { value: fluid.visual.foamThreshold },
      uRefractionStrength: { value: fluid.visual.refractionStrength },
      uVisualSpeed: { value: fluid.flow.visualSpeed },
      uTileIndex: { value: fluid.visual.tileIndex },
    },
  });
}
```

### 8.2 `fluid.vert.glsl`

```glsl
#include <common>
#include <shadowmap_pars_vertex>

uniform float uTime;
uniform float uWaveAmplitude;
uniform float uWaveFrequency;
uniform float uWaveSpeed;

attribute float level;        // 0..1
attribute float flowAngle;    // radians; -1 si still
attribute float foam;         // 0..1

varying vec2  vUv;
varying vec3  vNormal;
varying vec3  vWorldPos;
varying float vLevel;
varying float vFoam;
varying vec2  vFlowDir;       // (cos, sin) ou (0,0)
varying float vFogDepth;

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vLevel = level;
  vFoam = foam;
  vFlowDir = flowAngle >= 0.0 ? vec2(cos(flowAngle), sin(flowAngle)) : vec2(0.0);

  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  float w1 = sin(wp.x * uWaveFrequency        + uTime * uWaveSpeed)       * uWaveAmplitude;
  float w2 = cos(wp.z * uWaveFrequency * 1.3  + uTime * uWaveSpeed * 0.8) * uWaveAmplitude * 0.7;
  float w3 = sin((wp.x + wp.z) * uWaveFrequency * 0.6 + uTime * uWaveSpeed * 1.3) * uWaveAmplitude * 0.5;
  float totalWave = w1 + w2 + w3;

  vec3 transformed = position;
  if (abs(normal.y) > 0.5) transformed.y += totalWave;
  else                     transformed.y += totalWave * uv.y;

  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vFogDepth = -mvPosition.z;
  vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  gl_Position = projectionMatrix * mvPosition;

  #include <worldpos_vertex>
  #include <shadowmap_vertex>
}
```

### 8.3 `fluid.frag.glsl`

```glsl
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include "../_lighting_common.glsl"

uniform sampler2D uAtlas;
uniform float uDaylight;
uniform vec3  uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uTime;
uniform float uBlocksPerRow;
uniform float uBlockRows;

uniform vec3  uShallowColor;
uniform vec3  uDeepColor;
uniform vec3  uFoamColor;
uniform float uOpacityShallow;
uniform float uOpacityDeep;
uniform float uFresnelStrength;
uniform float uEmission;
uniform float uFoamThreshold;
uniform float uRefractionStrength;
uniform float uVisualSpeed;
uniform float uTileIndex;

varying vec2  vUv;
varying vec3  vNormal;
varying vec3  vWorldPos;
varying float vLevel;
varying float vFoam;
varying vec2  vFlowDir;
varying float vFogDepth;

void main() {
  vec2 uv = fract(vUv);
  vec2 flowScroll = vFlowDir * uTime * uVisualSpeed * 0.05;
  uv = fract(uv + flowScroll);
  float ripple = sin(vWorldPos.x * 2.0 + uTime * 1.5) * 0.012
              + cos(vWorldPos.z * 2.5 + uTime * 1.1) * 0.010;
  uv += vec2(ripple);

  float ti = floor(uTileIndex + 0.5);
  float texCol = mod(ti, uBlocksPerRow);
  float texRow = floor(ti / uBlocksPerRow);
  vec2 atlasUV = vec2((texCol + uv.x) / uBlocksPerRow, (texRow + uv.y) / uBlockRows);
  vec4 texel = texture2D(uAtlas, atlasUV);

  vec3 waterColor = mix(uShallowColor, uDeepColor, vLevel);
  waterColor = mix(waterColor, texel.rgb * waterColor, 0.25);

  if (uFresnelStrength > 0.001 && vNormal.y > 0.5) {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, vec3(0,1,0)), 0.0), 3.0);
    vec3 skyColor = mix(vec3(0.5, 0.7, 1.0), uFogColor, 0.5) * mix(0.4, 1.0, uDaylight);
    waterColor = mix(waterColor, skyColor, fresnel * uFresnelStrength);
  }

  float foamMask = smoothstep(uFoamThreshold, 1.0, vFoam);
  waterColor = mix(waterColor, uFoamColor, foamMask * 0.6);

  float shadowFactor = computeDirectionalShadowFactor(uDaylight);
  vec3  pointTint;
  float pointLight = accumulatePointLights(vWorldPos, pointTint);
  float dayNight = mix(0.55, 1.0, uDaylight);
  float lightLevel = clamp(0.3 + 0.7 * shadowFactor, 0.0, 1.0) * dayNight;
  lightLevel = max(lightLevel, pointLight);

  vec3 litColor = waterColor * lightLevel + waterColor * pointTint;
  litColor += waterColor * uEmission;

  float alpha = mix(uOpacityShallow, uOpacityDeep, vLevel);
  alpha = max(alpha, foamMask * 0.8);

  float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
  gl_FragColor = vec4(mix(litColor, uFogColor, fogFactor), alpha);
}
```

### 8.4 Choix de rendu par fluide

| Aspect                   | Water                   | Lava           |
| ------------------------ | ----------------------- | -------------- |
| Surface                  | bleu clair → bleu encre | orange → rouge |
| Foam                     | bleu-blanc              | jaune-pâle     |
| Vagues amplitude         | 0.08 m                  | 0.03 m         |
| Vagues vitesse           | 1.2                     | 0.3            |
| Fresnel                  | 0.45                    | 0              |
| Émission                 | 0                       | 1.0            |
| Opacity                  | 0.55–0.88               | 1.0            |
| Flow scroll              | activé                  | désactivé      |
| transparent / depthWrite | true / false            | false / true   |

## 9. Interactions courant ↔ entités

Extension de `src/gameplay/systems/fluidSystem.ts` :

```typescript
update(dt: number): void {
  const entities = queryEntities([transforms, velocities, colliders]);
  for (const e of entities) {
    const t = transforms.get(e)!;
    const v = velocities.get(e)!;
    const c = colliders.get(e)!;

    const cx = Math.floor(t.x);
    const cy = Math.floor(t.y + c.height * 0.5);   // milieu de l'entité
    const cz = Math.floor(t.z);
    const block = getWorldBlock(this.cm, cx, cy, cz);
    const fluid = getFluidForBlock(block);
    if (!fluid) continue;

    this.applyDrag(v, fluid, dt);
    this.applyBuoyancy(v, fluid, dt);
    if (fluid.effects.damagePerSecond > 0) this.applyDamage(e, fluid, dt);

    if (fluid.flow.enabled) this.applyFlowPush(v, cx, cy, cz, fluid, dt);
  }
}

private applyFlowPush(v, wx, wy, wz, fluid, dt): void {
  const chunk = this.cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  const flow = chunk.getFluidFlow(worldToLocal(wx), wy, worldToLocal(wz));
  if (flow === FLOW_STILL) return;
  const [dx, dz] = FLOW_VECTORS[flow];
  const levelNorm = chunk.getFluidLevel(worldToLocal(wx), wy, worldToLocal(wz)) / FLUID_LEVEL_MAX;
  const strength = fluid.flow.pushStrength * levelNorm;
  v.dx += dx * strength * dt;
  v.dz += dz * strength * dt;
}
```

Comportement :

- Rivière saturée (level 15) pousse à `pushStrength × 1.0 = 0.6 m/s²` pour l'eau.
- Cascade verticale : `computeFlowDir` retourne `FLOW_STILL` → pas de poussée horizontale (correct).
- Items drops (qui ont déjà velocity) sont emportés naturellement par le courant : effet "gratuit" non exclu.
- Lave : `flow.enabled = false` → `applyFlowPush` skip totalement (pas même appelé).

Comportements **non touchés** par ce rework :

- Drag, buoyancy, damage : déjà en place, inchangés.
- Particules / sons fluide : `fluidEffectsSystem` inchangé.
- Underwater overlay : `render/underwaterEffect.ts` inchangé.

Cas particuliers non gérés v1 (à voir plus tard) :

- Mobs aquatiques (poissons, tortues) qui devraient résister mieux au courant.
- Boats / minecarts (ont leur propre système, non concernés).

## 10. Tests

### 10.1 Nouvelle suite

```
src/tests/fluid/
├── core/
│   ├── fluidDef.test.ts          # registerFluid, getFluidDef, getFluidForBlock, allFluids
│   └── fluidState.test.ts        # encodage level/flow, masks, FLOW_VECTORS norme unitaire
├── sim/
│   ├── tickQueue.test.ts         # dedup, drain, budget temporel (mock performance.now)
│   ├── flowRules.test.ts         # tryFlowDown, spread horizontal, retract sur fixtures
│   ├── flowDirection.test.ts     # quantize8 sur 8 quadrants, gradient, fluide non-flow
│   └── interactions.test.ts      # water+lava → cobblestone/obsidian
└── mesh/
    ├── cornerHeight.test.ts      # 4 cells combinations (full, partial, mixed, submerged)
    └── fluidMesher.test.ts       # chunk fixture → meshData attendu (counts vertices/faces)
```

### 10.2 Tests render

```
src/tests/render/
└── fluidMaterial.test.ts         # uniforms set correctement depuis FluidDef (water, lava)
```

### 10.3 Tests étendus

- `src/tests/gameplay/fluidSystem.test.ts` : ajout test `applyFlowPush` (entité dans courant dérive en X frames).
- `src/tests/world/worldStorage.test.ts` : ajout test migration v4 → v5 (wipe + mark outdated).

### 10.4 Coverage cible

| Module                  | Cible                           |
| ----------------------- | ------------------------------- |
| `fluid/core/`           | > 95 %                          |
| `fluid/sim/`            | > 85 %                          |
| `fluid/mesh/`           | > 80 %                          |
| `render/shaders/fluid/` | non testé (validation visuelle) |

## 11. Plan de phases

8 phases courtes, chacune doit **builder en green** avant la suivante.

| Phase                     | Contenu                                                                                                                                                             | Risque | Critère de fin                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------- |
| **0. Prep**               | Bump `DB_VERSION = 5`, modale "incompatible worlds" dans le menu monde, wipe chunks stores au onUpgradeNeeded                                                       | bas    | tsc + tests passent, anciens mondes détectés outdated                      |
| **1. Refactor structure** | Move pur : créer `core/sim/mesh/` sous-dossiers, déplacer les fichiers existants, mettre à jour imports                                                             | bas    | tsc + tests passent, jeu identique à avant                                 |
| **2. FluidDef étendu**    | Étendre l'interface avec `spread/effects/flow/visual` sous-objets, mettre à jour enregistrements water/lava, adapter callers                                        | bas    | tsc + tests passent, sim fonctionne avec nouveau modèle                    |
| **3. State encoding**     | Renommer `chunk.light → fluidState`, passer à 16 niveaux, ajouter `getFluidFlow/setFluidFlow`, helpers `core/fluidState.ts`                                         | moyen  | tsc + tests passent, sim fonctionne avec niveaux 0–15                      |
| **4. flowDirection**      | Implémenter `computeFlowDir + quantize8`, hook dans `flowRules.applyFlowRules`, scan initial **côté main thread** post-chargement (cf. §3.3, jamais dans le worker) | moyen  | tests `flowDirection.test.ts` passent, debug screen affiche flow par cell  |
| **5. Mesh fluide**        | Créer `mesh/cornerHeight.ts`, `faceEmitter.ts`, `fluidMesher.ts`. Retirer faces water du greedy mesher. ChunkMeshManager gère `Map<fluidId, Mesh>`                  | élevé  | tests mesh passent, eau visible avec hauteur partielle (placeholder color) |
| **6. Shader générique**   | Créer `fluid.vert/frag.glsl`, factory `fluidMaterial.ts`, supprimer `water.vert/frag.glsl`, connecter au mesh manager                                               | moyen  | eau et lave visibles avec palette respective et vagues                     |
| **7. Courants**           | Étendre `fluidSystem.applyFlowPush`, tests entité dérive dans courant                                                                                               | bas    | tests passent, joueur dérive dans une rivière                              |
| **8. Cleanup + docs**     | Supprimer code legacy résiduel, update `docs/world.md` et `docs/render.md`, ajouter `docs/fluid.md`                                                                 | bas    | aucun import vers anciens chemins, docs reflètent l'architecture           |

Estimation totale : ~1500–2000 LOC modifiées, ~1000 nouvelles, ~500 supprimées. Phases 5 et 6 ≈ 30–40 % du temps total.

Stratégie de rollback : un merge commit par phase. Si la phase N+M régresse, revert propre du merge concerné sans toucher aux phases antérieures.

## 12. Risques et mitigations

| Risque                                                                                           | Probabilité | Impact | Mitigation                                                                                                          |
| ------------------------------------------------------------------------------------------------ | ----------- | ------ | ------------------------------------------------------------------------------------------------------------------- |
| Phase 5 (mesh) introduit des artefacts visuels (faces manquantes, Z-fighting)                    | moyenne     | élevé  | Tests unitaires `fluidMesher.test.ts` sur fixtures variées + validation visuelle manuelle à plusieurs distances     |
| Phase 6 (shader) cause des regressions perf (FPS chute)                                          | basse       | moyen  | Bench avant/après sur chunk de mer pure ; option `transparent: false` pour fluides opaques                          |
| Phase 3 (encoding) corrompt les chunks en cours de génération si le worker n'est pas synchronisé | basse       | élevé  | Bumper aussi le format renvoyé par le worker dans le même PR, asserts sur la taille de buffer                       |
| Suppression de tous les mondes existants mal communiquée                                         | élevée      | bas    | Modale claire au premier lancement + bouton "Garder" qui désactive Play mais conserve le world meta                 |
| `flowDirection` boucle infinie (recompute déclenche recompute)                                   | basse       | élevé  | Garde-fou : ne re-recomputer un voisin que si la valeur a effectivement changé (déjà en place dans `recomputeFlow`) |

## 13. Validation finale

Une fois implémenté, le résultat doit cocher :

- [ ] Eau visible avec hauteur partielle (rive en pente, niveau bas visuellement plus bas que niveau haut)
- [ ] Lave visible avec sa palette et ses vagues lentes
- [ ] Courants visibles à l'œil : UV scroll dans la direction du flow
- [ ] Joueur dérive dans une rivière (testé visuellement et par test unitaire)
- [ ] Ajouter un 3e fluide (test d'extensibilité) demande uniquement un `registerFluid({...})` + entrée atlas
- [ ] Aucun warning de greedy mesher sur l'eau (le mesher terrain ignore les fluides)
- [ ] Tests : `pnpm test` reste green, coverage des nouveaux modules atteint les cibles
- [ ] Anciens mondes affichent un badge "outdated" et ne sont pas jouables
- [ ] Documentation `docs/fluid.md` créée et alignée avec l'arborescence finale

## 14. Décisions de design clés (résumé)

| Décision       | Choix retenu                               | Rationale                                                             |
| -------------- | ------------------------------------------ | --------------------------------------------------------------------- |
| Esthétique     | Voxel stylisé cohérent                     | Préserve l'identité voxel du jeu, évite scope creep                   |
| Gameplay       | Courants seuls (pas splash/wake/marées)    | Sweet spot coût/bénéfice ; splash et wake déjà couverts ailleurs      |
| Architecture   | Système générique modulaire                | Eau et lave instances d'un même framework                             |
| Saves          | Casser, pas migration                      | Le format change trop ; UX gérée par modale claire                    |
| Niveaux        | 16 (était 8)                               | Hauteur partielle plus fine, tient sur 4 bits                         |
| Flow encoding  | 8 directions cardinales sur 4 bits         | Largement suffisant pour de l'eau de jeu                              |
| Mesh           | Pas de greedy merging                      | Bénéfice marginal vs coût (fluide mobile, re-mesh fréquent)           |
| Mesh           | Main thread, pas worker                    | Volumes faibles, accès direct ChunkManager. Migration future possible |
| Shader         | Un seul shader paramétré                   | Évite duplication, branching coût négligeable                         |
| Coins top face | Lissés sur 4 cellules diagonales           | Surface en pente naturelle aux rives sans casser l'esthétique voxel   |
| Foam           | Présence solide dans 8 voisins horizontaux | Simple, lisible, efficace                                             |
| Tests          | Suite séparée par module                   | Cohérent avec le découpage architectural                              |
