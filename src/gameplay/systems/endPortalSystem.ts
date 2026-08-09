/**
 * Détection et allumage des cadres de portail End.
 *
 * Contrairement'au portail Nether (cadre vertical en OBSIDIAN, intérieur AIR
 * 2D), le portail End vanilla est un cadre *horizontal* au sol : un anneau
 * carré de blocs END_PORTAL_FRAME, dont l'intérieur (au sol) devient
 * END_PORTAL. Le joueur active le cadre en posant / cliquant (flint-and-steel
 * stand-in) sur un bloc AIR au centre.
 *
 * Portée pure : aucune dépendance runtime (pas d'accès joueur, pas de
 * téléportation). Opère uniquement sur un `ChunkManager` et des coords
 * mondiales. Robuste aux chunks non chargés : un bloc du périmètre dans un
 * chunk non chargé est traité comme non-END_PORTAL_FRAME (cadre invalide),
 * jamais un crash.
 *
 * Contrat MVP :
 *   - Anneau carré d'END_PORTAL_FRAME au sol (y constant), intérieur AIR.
 *   - Côté `size` ∈ [3,4] → intérieur `(size-2)×(size-2)`.
 *   - Le bloc cible (wx,wy,wz) doit être un AIR intérieur candidat.
 *   - wy hors [0,CHUNK_HEIGHT) → null.
 *
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { DimensionId } from '../../world/dimension/dimensionId';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';

/** Positions mondiales (x,y,z) des blocs d'AIR intérieurs à convertir en END_PORTAL. */
export interface EndPortalFrame {
  interior: Array<{ x: number; y: number; z: number }>;
  /** Côté du carré de frames (size = côté extérieur de l'anneau). */
  size: number;
}

/** Bornes des tailles de cadre (côté extérieur de l'anneau). */
const MIN_SIZE = 3;
const MAX_SIZE = 4;

function getBlock(
  cm: ChunkManager,
  x: number,
  y: number,
  z: number,
  dimension: DimensionId,
): BlockType {
  if (y < 0 || y >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(x), worldToChunk(z), dimension);
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(x), y, worldToLocal(z));
}

/** Construit la liste des positions intérieures d'un anneau carré de côté
 *  `size` : l'intérieur est `(size-2)×(size-2)` centré sur l'anneau. */
function buildInterior(
  bx: number,
  by: number,
  bz: number,
  size: number,
): Array<{ x: number; y: number; z: number }> {
  const interior: Array<{ x: number; y: number; z: number }> = [];
  const inner = size - 2;
  for (let i = 0; i < inner; i++) {
    for (let j = 0; j < inner; j++) {
      interior.push({ x: bx + 1 + i, y: by, z: bz + 1 + j });
    }
  }
  return interior;
}

function containsPosition(
  interior: Array<{ x: number; y: number; z: number }>,
  wx: number,
  wy: number,
  wz: number,
): boolean {
  return interior.some((p) => p.x === wx && p.y === wy && p.z === wz);
}

/** Vérifie l'anneau END_PORTAL_FRAME et l'intérieur AIR d'un carré de côté
 *  `size` dont le coin extérieur est (bx,by,bz). L'anneau = périmètre du
 *  carré [bx..bx+size-1] × [bz..bz+size-1] à y=by. */
function isFrameValid(
  cm: ChunkManager,
  bx: number,
  by: number,
  bz: number,
  size: number,
  dimension: DimensionId,
): boolean {
  // Intérieur tout AIR (au sol).
  const inner = size - 2;
  for (let i = 0; i < inner; i++) {
    for (let j = 0; j < inner; j++) {
      if (getBlock(cm, bx + 1 + i, by, bz + 1 + j, dimension) !== BlockType.AIR) return false;
    }
  }
  // Anneau : périmètre du carré à y=by.
  for (let k = 0; k < size; k++) {
    if (getBlock(cm, bx + k, by, bz, dimension) !== BlockType.END_PORTAL_FRAME) return false;
    if (getBlock(cm, bx + k, by, bz + size - 1, dimension) !== BlockType.END_PORTAL_FRAME)
      return false;
    if (getBlock(cm, bx, by, bz + k, dimension) !== BlockType.END_PORTAL_FRAME) return false;
    if (getBlock(cm, bx + size - 1, by, bz + k, dimension) !== BlockType.END_PORTAL_FRAME)
      return false;
  }
  return true;
}

/** Cherche un anneau valide de côté `size` autour de (wx,wy,wz). Le bloc
 *  cible doit tomber dans l'intérieur du cadre. */
function findOfSize(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  size: number,
  dimension: DimensionId,
): EndPortalFrame | null {
  const inner = size - 2;
  // Coin extérieur : le bloc cible doit rester dans l'intérieur.
  for (let dx = inner - 1; dx >= 0; dx--) {
    for (let dz = inner - 1; dz >= 0; dz--) {
      const bx = wx - 1 - dx;
      const bz = wz - 1 - dz;
      if (!isFrameValid(cm, bx, wy, bz, size, dimension)) continue;
      const interior = buildInterior(bx, wy, bz, size);
      if (!containsPosition(interior, wx, wy, wz)) continue;
      return { interior, size };
    }
  }
  return null;
}

/**
 * Cherche un cadre de portail End valide autour du bloc AIR (wx,wy,wz) au
 * sol. Priorité : petites tailles d'abord. Retourne null si aucun cadre
 * trouvé, si wy est hors bornes, ou si le bloc cible n'est pas de l'AIR.
 */
export function findEndPortalFrame(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  dimension: DimensionId,
): EndPortalFrame | null {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return null;
  if (getBlock(cm, wx, wy, wz, dimension) !== BlockType.AIR) return null;
  for (let size = MIN_SIZE; size <= MAX_SIZE; size++) {
    const frame = findOfSize(cm, wx, wy, wz, size, dimension);
    if (frame) return frame;
  }
  return null;
}

/** Convertit tous les blocs intérieurs du cadre en BlockType.END_PORTAL.
 *  Skip les positions dont le chunk n'est pas chargé (ne crash pas). */
export function igniteEndPortal(
  cm: ChunkManager,
  frame: EndPortalFrame,
  dimension: DimensionId,
): void {
  for (const p of frame.interior) {
    const chunk = cm.get(worldToChunk(p.x), worldToChunk(p.z), dimension);
    if (!chunk) continue;
    chunk.setBlock(worldToLocal(p.x), p.y, worldToLocal(p.z), BlockType.END_PORTAL);
  }
}

/** Commodité : cherche un cadre à (wx,wy,wz), l'allume si trouvé.
 *  Retourne true si un cadre a été trouvé et allumé, false sinon. */
export function tryIgniteEndPortalAt(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  dimension: DimensionId,
): boolean {
  const frame = findEndPortalFrame(cm, wx, wy, wz, dimension);
  if (!frame) return false;
  igniteEndPortal(cm, frame, dimension);
  return true;
}
