/**
 * Générateur de terrain du Nether pour TomCraft.
 *
 * Le Nether est une grande caverne enfermée entre un sol de bedrock/netherrack
 * et un plafond de netherrack (pas de ciel ouvert). La hauteur utile est
 * compressée à 64 (CHUNK_HEIGHT) par rapport au Nether vanilla (128) pour
 * rester compatible avec l'indexage `localToIndex` commun à toutes les
 * dimensions.
 *
 * Pipeline :
 *   1. Sol (bedrock + netherrack) et plafond (netherrack) posés en premier.
 *   2. Sculpture 3D de la caverne via fbm3D : density > threshold → netherrack,
 *      sinon air. On force y=4 en netherrack pour garantir un sol marchable.
 *   3. Lacs de lave au fond : fbm2D faible dans les creux → remplace l'air
 *      de y=2..6 par LAVA.
 *   4. Filons de quartz : fbm3D rare sur blocs de netherrack → QUARTZ_BLOCK.
 *   5. Patches de soul sand sur le sol (y=4) dans les zones de fbm2D élevé.
 *
 * Le `TerrainResult` retourné est vide : pas de coffres/spawners/villageois dans
 * ce MVP (les structures Nether arriveront dans une autre tâche).
 *
 * Déterminisme : un seul `NoiseGenerator(seed)` est créé par appel et réutilisé
 * sur toutes les colonnes ; aucune allocation n'est faite dans la boucle
 * interne. Les coordonnées mondiales (wx, wz) garantissent la cohérence
 * inter-chunks.
 *
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH } from '../../../core/utils/constants';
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
import { buildNetherFortressRoom } from './netherStructures';

// Seuils et fréquences du bruit. Constantes plutôt que magic numbers pour
// faciliter le tuning.
const CARVE_THRESHOLD = 0.15;
const CARVE_FREQ_XZ = 0.05;
const CARVE_FREQ_Y = 0.08;
const CARVE_OCTAVES = 4;
const CARVE_PERSISTENCE = 0.5;

const LAVA_FREQ = 0.03;
const LAVA_OCTAVES = 3;
const LAVA_PERSISTENCE = 0.5;
const LAVA_THRESHOLD = -0.2;

const QUARTZ_FREQ = 0.1;
const QUARTZ_OCTAVES = 2;
const QUARTZ_PERSISTENCE = 0.5;
const QUARTZ_THRESHOLD = 0.55;

const SOUL_SAND_FREQ = 0.04;
const SOUL_SAND_OCTAVES = 2;
const SOUL_SAND_PERSISTENCE = 0.5;
const SOUL_SAND_THRESHOLD = 0.4;

// Structures Nether : forteresse. ~1 chunk sur 16 (bruit raw2D > seuil) à
// l'altitude Y=30. Coords de bruit multipliées par ~9.7 pour décorréler d'un
// chunk à l'autre. Note : raw2D (simplex) a une distribution pincée autour de
// 0, donc un seuil à 0.75 donne environ 3-6% de chunks avec structure, soit
// ~1/16 à 1/32 — conforme à la rareté visée (la spec initiale mentionnait
// 0.85 mais ce seuil ne produisait quasiment aucun hit en pratique).
const FORTRESS_THRESHOLD = 0.75;
const FORTRESS_NOISE_SCALE = 9.7;
const FORTRESS_BASE_Y = 30;
const FORTRESS_CHUNK_OFFSET = 4; // 16/2 - 7/2, recentrage de la salle 7x7

// Bornes verticales du Nether compressé.
const FLOOR_BEDROCK_Y = 0;
const FLOOR_NETHERRACK_MIN_Y = 1;
const FLOOR_NETHERRACK_MAX_Y = 4;
const CARVE_MIN_Y = 5;
const CARVE_MAX_Y = 59;
const CEILING_MIN_Y = 60;
const CEILING_MAX_Y = 63;
const WALKABLE_FLOOR_Y = 4;
const LAVA_FILL_MIN_Y = 2;
const LAVA_FILL_MAX_Y = 6;

/** Pose le socle en bedrock, le remplissage bas et le plafond de netherrack. */
function placeFloorAndCeiling(chunk: Chunk, x: number, z: number): void {
  chunk.setBlock(x, FLOOR_BEDROCK_Y, z, BlockType.BEDROCK);
  for (let y = FLOOR_NETHERRACK_MIN_Y; y <= FLOOR_NETHERRACK_MAX_Y; y++) {
    chunk.setBlock(x, y, z, BlockType.NETHERRACK);
  }
  for (let y = CEILING_MIN_Y; y <= CEILING_MAX_Y; y++) {
    chunk.setBlock(x, y, z, BlockType.NETHERRACK);
  }
}

/** Sculpte la caverne 3D entre y=5 et y=59 puis force un sol marchable en y=4. */
function carveCavern(
  chunk: Chunk,
  noise: NoiseGenerator,
  x: number,
  z: number,
  wx: number,
  wz: number,
): void {
  for (let y = CARVE_MIN_Y; y <= CARVE_MAX_Y; y++) {
    const density = noise.fbm3D(
      wx * CARVE_FREQ_XZ,
      y * CARVE_FREQ_Y,
      wz * CARVE_FREQ_XZ,
      CARVE_OCTAVES,
      CARVE_PERSISTENCE,
    );
    chunk.setBlock(x, y, z, density > CARVE_THRESHOLD ? BlockType.NETHERRACK : BlockType.AIR);
  }
  // Garantit un sol marchable plat sous la caverne sculptée.
  chunk.setBlock(x, WALKABLE_FLOOR_Y, z, BlockType.NETHERRACK);
}

/** Remplit les creux (fbm2D faible) de lave entre y=2 et y=6. */
function placeLavaLakes(
  chunk: Chunk,
  noise: NoiseGenerator,
  x: number,
  z: number,
  wx: number,
  wz: number,
): void {
  const lavaNoise = noise.fbm2D(wx * LAVA_FREQ, wz * LAVA_FREQ, LAVA_OCTAVES, LAVA_PERSISTENCE);
  if (lavaNoise >= LAVA_THRESHOLD) return;
  for (let y = LAVA_FILL_MIN_Y; y <= LAVA_FILL_MAX_Y; y++) {
    if (chunk.getBlock(x, y, z) === BlockType.AIR) {
      chunk.setBlock(x, y, z, BlockType.LAVA);
    }
  }
}

/** Remplace rarement des blocs de netherrack par du quartz (filons minières). */
function placeQuartzVeins(
  chunk: Chunk,
  noise: NoiseGenerator,
  x: number,
  z: number,
  wx: number,
  wz: number,
): void {
  for (let y = FLOOR_NETHERRACK_MIN_Y; y <= CEILING_MAX_Y; y++) {
    if (chunk.getBlock(x, y, z) !== BlockType.NETHERRACK) continue;
    const quartzNoise = noise.fbm3D(
      wx * QUARTZ_FREQ,
      y * QUARTZ_FREQ,
      wz * QUARTZ_FREQ,
      QUARTZ_OCTAVES,
      QUARTZ_PERSISTENCE,
    );
    if (quartzNoise > QUARTZ_THRESHOLD) {
      chunk.setBlock(x, y, z, BlockType.QUARTZ_BLOCK);
    }
  }
}

/** Place des patches de soul sand sur le sol (y=4) dans les zones de bruit élevé. */
function placeSoulSand(
  chunk: Chunk,
  noise: NoiseGenerator,
  x: number,
  z: number,
  wx: number,
  wz: number,
): void {
  if (chunk.getBlock(x, WALKABLE_FLOOR_Y, z) !== BlockType.NETHERRACK) return;
  const sandNoise = noise.fbm2D(
    wx * SOUL_SAND_FREQ,
    wz * SOUL_SAND_FREQ,
    SOUL_SAND_OCTAVES,
    SOUL_SAND_PERSISTENCE,
  );
  if (sandNoise > SOUL_SAND_THRESHOLD) {
    chunk.setBlock(x, WALKABLE_FLOOR_Y, z, BlockType.SOUL_SAND);
  }
}

/**
 * Pose une salle de forteresse Nether (~1 chunk sur 16) centrée sur le chunk,
 * base à Y=30. N'émet que les blocs solides (NETHERRACK/OBSIDIAN) ; l'air de la
 * pièce est laissé tel quel (carving déjà fait).
 */
function placeNetherStructures(chunk: Chunk, noise: NoiseGenerator): void {
  if (
    noise.raw2D(chunk.cx * FORTRESS_NOISE_SCALE, chunk.cz * FORTRESS_NOISE_SCALE) <=
    FORTRESS_THRESHOLD
  ) {
    return;
  }
  const ox = FORTRESS_CHUNK_OFFSET;
  const oz = FORTRESS_CHUNK_OFFSET;
  const blocks = buildNetherFortressRoom(0);
  for (const s of blocks) {
    if (s.type === BlockType.AIR) continue;
    const x = ox + s.rx + 3;
    const z = oz + s.rz + 3;
    const y = FORTRESS_BASE_Y + s.ry;
    if (x < 0 || x >= CHUNK_WIDTH || z < 0 || z >= CHUNK_DEPTH) continue;
    if (y < 0 || y >= 64) continue;
    chunk.setBlock(x, y, z, s.type);
  }
}

/**
 * Remplit un chunk Nether. Déterministe : même (chunk, seed) → même résultat.
 *
 * @param chunk chunk vide à remplir (coords locales x,z ∈ [0,16), y ∈ [0,64)).
 * @param seed  seed global du monde. On dérive un seed Nether distinct via
 *              `dimensionSeed` pour décorréler le Nether de l'Overworld.
 * @returns un `TerrainResult` vide (pas de coffres/spawners dans ce MVP ;
 *          les structures forteresse sont posées mais ne génèrent pas de loots).
 */
export function generateNether(chunk: Chunk, seed: number): TerrainResult {
  const nSeed = dimensionSeed(seed, DimensionId.NETHER);
  const noise = new NoiseGenerator(nSeed);
  const { cx, cz } = chunk;
  const baseX = cx * CHUNK_WIDTH;
  const baseZ = cz * CHUNK_DEPTH;

  for (let z = 0; z < CHUNK_DEPTH; z++) {
    const wz = baseZ + z;
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const wx = baseX + x;
      placeFloorAndCeiling(chunk, x, z);
      carveCavern(chunk, noise, x, z, wx, wz);
      placeLavaLakes(chunk, noise, x, z, wx, wz);
      placeQuartzVeins(chunk, noise, x, z, wx, wz);
      placeSoulSand(chunk, noise, x, z, wx, wz);
    }
  }

  placeNetherStructures(chunk, noise);

  return { chests: [], spawners: [], villagerSpawns: [] };
}

/**
 * Générateur de dimension Nether conforme à l'interface `DimensionGenerator`.
 * Délègue purement à `generateNether`.
 */
const netherDimension: DimensionGenerator = {
  id: DimensionId.NETHER,
  name: 'Nether',
  fogColor: 0x3b1d1d,
  generateTerrain(chunk: Chunk, seed: number): TerrainResult {
    return generateNether(chunk, seed);
  },
};

/** Enregistre le Nether dans le registry des dimensions. Idempotent. */
export function registerNetherDimension(): void {
  registerDimension(netherDimension);
}
