/**
 * Générateur de terrain de l'End pour TomCraft.
 *
 * L'End vanilla est un vide noir parsemé d'îles flottantes en end stone.
 * Ici : îles entre y=40 et y=56 sélectionnées par un bruit cellulaire
 * (Worley -> `island2D`) qui produit des cellules disjointes séparées par
 * du vide. Aucun sol, aucun plafond, pas de lave, pas de minerais. L'île
 * centrale est forcée : disque de rayon ~24 centré sur (8, ~50, 8) en
 * coordonnées mondiales (donc débordant sur les chunks voisins de (0,0))
 * avec des collines douces — c'est là que le dragon spawnera (hors scope).
 * Quelques îles secondaires haute-altitude (y=58..62) via Worley brut.
 *
 * Déterminisme : un seul `NoiseGenerator(seed)` par appel, réutilisé sur
 * toutes les colonnes ; coordonnées mondiales (wx, wz) pour la cohérence
 * inter-chunks.
 *
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../../core/utils/constants';
import { NoiseGenerator } from '../../../core/math/noise';
import { BlockType } from '../../block/blockType';
import type { Chunk } from '../../chunk/chunk';
import type { TerrainResult } from '../terrainGenerator';
import {
  DimensionId,
  registerDimension,
  dimensionSeed,
  type DimensionGenerator,
} from '../../dimension/dimensionId';
import {
  buildEndPillars,
  buildEndCrystals,
  END_CENTER_X,
  END_CENTER_Z,
  PILLAR_BASE_Y,
} from './endStructures';
import type { StructureBlock } from '../structureBlueprints';

// Bornes verticales des îles End (compressé à CHUNK_HEIGHT=64).
const ISLAND_MIN_Y = 40;
const ISLAND_MAX_Y = 56;
const ISLAND_BASE_Y = 48; // surface médiane des îles principales
const SECONDARY_MIN_Y = 58;
const SECONDARY_MAX_Y = 62;

// Masque d'île : `island2D` >= ce seuil pose de l'end stone.
const ISLAND_MASK_THRESHOLD = 0.35;

// Collines douces sur l'île centrale et les îles principales.
const HILL_FREQ = 0.05;
const HILL_OCTAVES = 2;
const HILL_PERSISTENCE = 0.5;
const HILL_AMP = 4; // amplitude verticale (blocs)

// Île centrale forcée. Disque de rayon 24 centré sur (8, 50, 8) en coords
// mondiales — déborde donc sur les chunks voisins de (0,0) de façon cohérente.
const CENTRAL_CENTER_X = 8;
const CENTRAL_CENTER_Z = 8;
const CENTRAL_CENTER_Y = 50;
const CENTRAL_RADIUS = 24;
const CENTRAL_RADIUS_SQ = CENTRAL_RADIUS * CENTRAL_RADIUS;

// Îles secondaires haute-altitude : Worley brut sous ce seuil -> end stone.
const SECONDARY_WORLEY_THRESHOLD = 0.05;

const EMPTY_RESULT: TerrainResult = { chests: [], spawners: [], villagerSpawns: [] };

/** True si (wx,wz) tombe dans l'île centrale forcée (disque rayon 24). */
function inCentralIsland(wx: number, wz: number): boolean {
  const dx = wx - CENTRAL_CENTER_X;
  const dz = wz - CENTRAL_CENTER_Z;
  return dx * dx + dz * dz <= CENTRAL_RADIUS_SQ;
}

/** Retourne le Y de surface d'une île (base + collines fbm). */
function islandSurfaceY(noise: NoiseGenerator, wx: number, wz: number): number {
  const hill = noise.fbm2D(wx * HILL_FREQ, wz * HILL_FREQ, HILL_OCTAVES, HILL_PERSISTENCE);
  return ISLAND_BASE_Y + Math.round(hill * HILL_AMP);
}

/** Pose l'île principale (Worley/island2D) à la colonne (x,z). */
function placeMainIsland(
  chunk: Chunk,
  noise: NoiseGenerator,
  x: number,
  z: number,
  wx: number,
  wz: number,
): void {
  const mask = noise.island2D(wx, wz);
  if (mask < ISLAND_MASK_THRESHOLD) return;
  const surfaceY = islandSurfaceY(noise, wx, wz);
  for (let y = ISLAND_MIN_Y; y <= ISLAND_MAX_Y; y++) {
    if (y <= surfaceY) chunk.setBlock(x, y, z, BlockType.END_STONE);
  }
}

/** Force l'île centrale (disque + collines), indépendant du bruit cellulaire. */
function placeCentralIsland(
  chunk: Chunk,
  noise: NoiseGenerator,
  x: number,
  z: number,
  wx: number,
  wz: number,
): void {
  if (!inCentralIsland(wx, wz)) return;
  const surfaceY =
    CENTRAL_CENTER_Y +
    Math.round(
      noise.fbm2D(wx * HILL_FREQ, wz * HILL_FREQ, HILL_OCTAVES, HILL_PERSISTENCE) * HILL_AMP,
    );
  const top = Math.min(ISLAND_MAX_Y, surfaceY);
  for (let y = ISLAND_MIN_Y; y <= top; y++) {
    chunk.setBlock(x, y, z, BlockType.END_STONE);
  }
}

/** Pose d'îlots secondaires haute-altitude via Worley brut (rare). */
function placeSecondaryIslands(
  chunk: Chunk,
  noise: NoiseGenerator,
  x: number,
  z: number,
  wx: number,
  wz: number,
): void {
  const dist = noise.worley2D(wx, wz);
  if (dist > SECONDARY_WORLEY_THRESHOLD) return;
  const surfaceY =
    SECONDARY_MIN_Y +
    Math.floor(noise.fbm2D(wx * HILL_FREQ, wz * HILL_FREQ, HILL_OCTAVES, HILL_PERSISTENCE) * 2);
  const top = Math.min(SECONDARY_MAX_Y, surfaceY);
  for (let y = SECONDARY_MIN_Y; y <= top; y++) {
    chunk.setBlock(x, y, z, BlockType.END_STONE);
  }
}

// Les structures (piliers + cristaux) ne se placent que sur l'île centrale,
// donc uniquement sur les chunks proches de (0,0). Au-delà, rien (sinon les
// piliers flotteraient dans le vide autour des îles flottantes aléatoires).
const STRUCTURES_CHUNK_RANGE = 1;

/**
 * Pose les piliers d'obsidienne et cristaux End sur l'île centrale.
 *
 * Ne s'active que pour les chunks proches de (0,0) (|cx|, |cz| <=
 * `STRUCTURES_CHUNK_RANGE`). Les piliers sont générés en coords relatives
 * (rx,rz centrés sur le centre de l'île, ry=0 = base ~y=48), puis traduits
 * en coords monde ; seuls les blocs tombant dans le chunk courant sont posés.
 * Les blocs hors-bornes (y >= CHUNK_HEIGHT) sont ignorés.
 */
function placeEndStructures(chunk: Chunk, seed: number): void {
  const { cx, cz } = chunk;
  if (Math.abs(cx) > STRUCTURES_CHUNK_RANGE || Math.abs(cz) > STRUCTURES_CHUNK_RANGE) return;

  const baseX = cx * CHUNK_WIDTH;
  const baseZ = cz * CHUNK_DEPTH;
  const allBlocks: StructureBlock[] = [...buildEndPillars(seed), ...buildEndCrystals(seed)];

  for (const s of allBlocks) {
    const wx = END_CENTER_X + s.rx;
    const wz = END_CENTER_Z + s.rz;
    const wy = PILLAR_BASE_Y + s.ry;
    const x = wx - baseX;
    const z = wz - baseZ;
    if (x < 0 || x >= CHUNK_WIDTH || z < 0 || z >= CHUNK_DEPTH) continue;
    if (wy < 0 || wy >= CHUNK_HEIGHT) continue;
    chunk.setBlock(x, wy, z, s.type);
  }
}

/**
 * Remplit un chunk End. Déterministe : même (chunk, seed) -> même résultat.
 *
 * @param chunk chunk vide à remplir (x,z ∈ [0,16), y ∈ [0,64)).
 * @param seed  seed global du monde ; dérivé via `dimensionSeed(END)`.
 * @returns `TerrainResult` vide (pas de coffres/spawners/villageois).
 */
export function generateEnd(chunk: Chunk, seed: number): TerrainResult {
  const eSeed = dimensionSeed(seed, DimensionId.END);
  const noise = new NoiseGenerator(eSeed);
  const { cx, cz } = chunk;
  const baseX = cx * CHUNK_WIDTH;
  const baseZ = cz * CHUNK_DEPTH;

  for (let z = 0; z < CHUNK_DEPTH; z++) {
    const wz = baseZ + z;
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = baseX + x;
      placeCentralIsland(chunk, noise, x, z, wx, wz);
      placeMainIsland(chunk, noise, x, z, wx, wz);
      placeSecondaryIslands(chunk, noise, x, z, wx, wz);
    }
  }

  placeEndStructures(chunk, eSeed);
  return EMPTY_RESULT;
}

/** Générateur de dimension End conforme à l'interface `DimensionGenerator`. */
const endDimension: DimensionGenerator = {
  id: DimensionId.END,
  name: 'End',
  fogColor: 0x000000,
  generateTerrain(chunk: Chunk, seed: number): TerrainResult {
    return generateEnd(chunk, seed);
  },
};

/** Enregistre l'End dans le registry des dimensions. Idempotent. */
export function registerEndDimension(): void {
  registerDimension(endDimension);
}
