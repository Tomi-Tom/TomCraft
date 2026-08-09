/**
 * @file dimensionId.ts
 * @description DimensionId enum, generator interface, registry and per-dimension seed derivation
 * @author Tomi-Tom
 */

import type { Chunk } from '../chunk/chunk';
import type { TerrainResult } from '../generation/terrainGenerator';

/**
 * Identifiant d'une dimension. Utilisé pour partitionner la génération,
 * le stockage IndexedDB, le pool de chunks et les listes de mobs.
 *
 * Le partitionnement de stockage se fait via le préfixe de la clé IndexedDB
 * (`${worldId}:${dimensionId}:${cx},${cz}`), sans toucher à `worldId` qui
 * désigne la sauvegarde. Voir `src/world/storage/worldStorage.ts`.
 */
export enum DimensionId {
  OVERWORLD = 0,
  NETHER = 1,
  END = 2,
}

/**
 * Un générateur de dimension est responsable du remplissage complet d'un
 * chunk (blocs, lacs, cavernes, structures). Il reçoit le chunk vide et le
 * seed global du monde ; il peut dériver un seed par dimension en combinant
 * les deux (ex. `seed ^ (dimensionId * 0x9e3779b1)`).
 *
 * Les dimensions partagent toutes la même `CHUNK_HEIGHT` (64) pour rester
 * compatibles avec l'indexage `localToIndex` commun. Le Nether et l'End
 * sont donc compressés verticalement par rapport à Minecraft vanilla (128),
 * ce qui évite une refonte de `chunkCoord.ts` / `chunk.ts`.
 */
export interface DimensionGenerator {
  /** Identifiant stable de la dimension. */
  readonly id: DimensionId;
  /** Nom lisible (debug, UI). */
  readonly name: string;
  /** Couleur de brouillard / ciel pour le rendu. */
  readonly fogColor: number;
  /**
   * Remplit `chunk` avec le terrain de cette dimension. Ne doit pas toucher
   * aux chunks voisins (la cohérence inter-chunks se fait via les noises
   * déterministes à partir des coordonnées mondiales).
   */
  generateTerrain(chunk: Chunk, seed: number): TerrainResult;
}

/** Registry des dimensions actives. Alimenté par `registerDimension`. */
const DIMENSIONS = new Map<DimensionId, DimensionGenerator>();

/** Enregistre (ou remplace) un générateur de dimension. */
export function registerDimension(gen: DimensionGenerator): void {
  DIMENSIONS.set(gen.id, gen);
}

/** Récupère le générateur d'une dimension. Lance si non enregistrée. */
export function getDimension(id: DimensionId): DimensionGenerator {
  const gen = DIMENSIONS.get(id);
  if (!gen) throw new Error(`Dimension ${id} not registered`);
  return gen;
}

/** Liste les ids de toutes les dimensions enregistrées. */
export function listDimensions(): DimensionId[] {
  return [...DIMENSIONS.keys()];
}

/**
 * Combine le seed du monde et l'id de dimension pour produire un seed
 * déterministe distinct par dimension, sans collision avec l'Overworld.
 * Utilisé par les générateurs Nether/End pour leurs noises.
 */
export function dimensionSeed(seed: number, dimension: DimensionId): number {
  // Constante de hachage de Knuth multiplicatif.
  return (seed ^ (dimension * 0x9e3779b1)) >>> 0;
}
