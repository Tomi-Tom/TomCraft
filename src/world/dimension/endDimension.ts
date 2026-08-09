/**
 * Point d'entrée de la dimension End pour le système multi-dimensions.
 *
 * Le générateur complet (terrain + registerDimension) vit dans
 * `src/world/generation/end/endTerrainGenerator.ts` (modèle Nether). Ce
 * fichier re-exporte `registerEndDimension` pour offrir la même surface
 * d'API que `overworldDimension.ts` et centraliser les imports dimension.
 *
 * @author Tomi-Tom
 */
export { registerEndDimension } from '../generation/end/endTerrainGenerator';
