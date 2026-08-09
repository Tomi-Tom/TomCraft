/**
 * @file overworldDimension.ts
 * @description Overworld DimensionGenerator adapter delegating to the existing terrain generator
 * @author Tomi-Tom
 */

import { DimensionId, registerDimension, type DimensionGenerator } from './dimensionId';
import { generateTerrain, type TerrainResult } from '../generation/terrainGenerator';
import type { Chunk } from '../chunk/chunk';

/**
 * Adaptateur de la génération Overworld existante (`generateTerrain`) vers
 * l'interface `DimensionGenerator`. Aucune logique de génération n'est
 * dupliquée ici : on délègue purement à l'implémentation historique, ce qui
 * garantit que l'Overworld reste inchangé après l'introduction du système
 * multi-dimensions.
 *
 * Enregistré une fois au bootstrap du monde via `registerOverworldDimension()`.
 */
const overworldDimension: DimensionGenerator = {
  id: DimensionId.OVERWORLD,
  name: 'Overworld',
  fogColor: 0xc0e0ff,
  generateTerrain(chunk: Chunk, seed: number): TerrainResult {
    return generateTerrain(chunk, seed);
  },
};

/** Enregistre l'Overworld dans le registry des dimensions. Idempotent. */
export function registerOverworldDimension(): void {
  registerDimension(overworldDimension);
}
