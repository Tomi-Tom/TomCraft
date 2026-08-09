/**
 * Blueprints de structures du Nether (MVP).
 *
 * Pour l'instant : une salle de forteresse Nether (boîte creuse en netherrack
 * 7×4×7) avec une porte et 4 piliers d'obsidienne aux coins intérieurs. Les
 * blocs sont exprimés en coordonnées relatives (rx, rz centrés sur 0, ry=0
 * = base de la salle) puis transformés en coordonnées de chunk par
 * `placeNetherStructures` dans `netherTerrainGenerator`.
 *
 * La pièce vide (intérieur 5×3×5) n'est PAS émise sous forme de blocs AIR : on
 * laisse le carving Nether produire l'air, et on n'émet que les blocs solides
 * (NETHERRACK des murs/plafond/sol, OBSIDIAN des piliers). Cela évite d'écraser
 * du netherrack sculpté inutilement et garde la structure légère.
 *
 * Déterminisme : `buildNetherFortressRoom(hash)` est purement fonctionnelle ;
 * le paramètre `hash` est réservé à de futures variations (orientation,
 * extension, loots) et n'est pas encore consommé.
 *
 * @author Tomi-Tom
 */

import { BlockType } from '../../block/blockType';

/**
 * Bloc d'une structure, en coordonnées relatives au point d'ancrage.
 * Importé depuis structureBlueprints pour rester cohérent avec le reste du
 * code de génération.
 */
import type { StructureBlock } from '../structureBlueprints';

// Coordonnées du périmètre extérieur, centrées sur (0, 0). La salle fait
// 7×4×7 (extérieur), donc rx ∈ [-3, 3], ry ∈ [0, 3].
const ROOM_MIN_XZ = -3;
const ROOM_MAX_XZ = 3;
const ROOM_MIN_Y = 0; // base de la salle
const ROOM_MAX_Y = 3; // ROOM_H - 1 (salle de hauteur 4)

// Position de la porte (face z = ROOM_MIN_XZ, au niveau du sol).
const DOOR_X = 0;
const DOOR_Z = ROOM_MIN_XZ;
const DOOR_Y_MIN = 0;
const DOOR_Y_MAX = 1;

// Piliers d'obsidienne : 1 bloc décoratif à chacun des 4 coins intérieurs
// (soit 4 blocs OBSIDIAN au total). Les piliers sont posés au niveau du sol
// (ry = 0) pour rester discrets et ne pas obstruer la pièce.
const PILLAR_OFFSET = 2; // coin intérieur à ±2 du centre
const PILLAR_Y = 0;

/**
 * Construit le périmètre (murs + sol + plafond) d'une boîte creuse 7×4×7 en
 * netherrack, puis retire les 2 blocs de la porte (AIR = non émis, on ne les
 * push simplement pas, mais comme `hollowBox` les pousse il faut les filtrer).
 * Plus simple : on push le périmètre puis on retire la porte après coup.
 */
function pushRoomShell(blocks: StructureBlock[]): void {
  for (let y = ROOM_MIN_Y; y <= ROOM_MAX_Y; y++) {
    for (let z = ROOM_MIN_XZ; z <= ROOM_MAX_XZ; z++) {
      for (let x = ROOM_MIN_XZ; x <= ROOM_MAX_XZ; x++) {
        const onShell =
          x === ROOM_MIN_XZ ||
          x === ROOM_MAX_XZ ||
          z === ROOM_MIN_XZ ||
          z === ROOM_MAX_XZ ||
          y === ROOM_MIN_Y ||
          y === ROOM_MAX_Y;
        if (!onShell) continue;
        // Porte : on n'émet pas ces blocs (laisse l'entrée ouverte).
        if (x === DOOR_X && z === DOOR_Z && y >= DOOR_Y_MIN && y <= DOOR_Y_MAX) continue;
        blocks.push({ rx: x, ry: y, rz: z, type: BlockType.NETHERRACK });
      }
    }
  }
}

/** Ajoute les 4 piliers décoratifs en obsidienne aux coins intérieurs. */
function pushPillars(blocks: StructureBlock[]): void {
  const corners: ReadonlyArray<[number, number]> = [
    [PILLAR_OFFSET, PILLAR_OFFSET],
    [PILLAR_OFFSET, -PILLAR_OFFSET],
    [-PILLAR_OFFSET, PILLAR_OFFSET],
    [-PILLAR_OFFSET, -PILLAR_OFFSET],
  ];
  for (const [px, pz] of corners) {
    blocks.push({ rx: px, ry: PILLAR_Y, rz: pz, type: BlockType.OBSIDIAN });
  }
}

/**
 * Construit le blueprint d'une salle de forteresse Nether.
 *
 * @param hash réservé à de futures variations (orientation, loots). Ignoré
 *              pour l'instant mais conservé pour stabilité d'API.
 * @returns tableau de blocs relatifs (murs netherrack + 4 piliers obsidienne).
 *          Ne contient jamais de blocs AIR (la pièce vide est implicite).
 */
export function buildNetherFortressRoom(_hash: number): StructureBlock[] {
  const blocks: StructureBlock[] = [];
  pushRoomShell(blocks);
  pushPillars(blocks);
  return blocks;
}
