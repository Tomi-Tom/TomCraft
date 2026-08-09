/**
 * Détection et allumage des cadres de portail Nether.
 *
 * Portée pure : aucune dépendance au runtime/jeu (pas d'accès joueur, pas de
 * téléportation). Opère uniquement sur un `ChunkManager` et des coordonnées
 * mondiales. Robuste aux chunks non chargés : un bloc de périmètre dans un
 * chunk non chargé est traité comme NON-OBSIDIAN (cadre invalide), jamais un
 * crash.
 *
 * Contrat MVP :
 *   - Cadre rectangulaire vertical en OBSIDIAN, intérieur AIR.
 *   - Hauteur intérieure ∈ [2,4], largeur intérieure ∈ [2,4] (permissif).
 *   - Axe 'x' (x et y varient, z fixe) ou axe 'z' (z et y varient, x fixe).
 *   - Priorité : axe 'x' d'abord, puis 'z' ; petites tailles d'abord.
 *   - `wy` hors [0,CHUNK_HEIGHT) → retourne null (borne).
 *
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { DimensionId } from '../../world/dimension/dimensionId';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';

/** Positions mondiales (x,y,z) des blocs d'AIR intérieurs à convertir en PORTAL. */
export interface PortalFrame {
  interior: Array<{ x: number; y: number; z: number }>;
  /** Orientation du cadre : 'x' (côtés varient en X) ou 'z' (varient en Z). */
  axis: 'x' | 'z';
}

/** Bornes de scan des tailles intérieures (MVP permissif). */
const MIN_INTERIOR = 2;
const MAX_INTERIOR = 4;

/**
 * Lit un bloc mondial via le ChunkManager. Retourne AIR si le chunk n'est pas
 * chargé (permet de traiter un périmètre à cheval sur un chunk manquant comme
 * NON-OBSIDIAN sans crasher). Helper local prenant la dimension en paramètre
 * (les helpers de blockEvents.ts ne la prennent pas, donc non réutilisables).
 */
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

/** Construit la liste des positions intérieures d'un rectangle [bx..bx+w-1] × [by..by+h-1]. */
function buildInterior(
  bx: number,
  by: number,
  bz: number,
  w: number,
  h: number,
  axis: 'x' | 'z',
): Array<{ x: number; y: number; z: number }> {
  const interior: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) {
      if (axis === 'x') interior.push({ x: bx + i, y: by + j, z: bz });
      else interior.push({ x: bx, y: by + j, z: bz + i });
    }
  }
  return interior;
}

/** Vrai si la position (wx,wy,wz) est dans la liste intérieure. */
function containsPosition(
  interior: Array<{ x: number; y: number; z: number }>,
  wx: number,
  wy: number,
  wz: number,
): boolean {
  return interior.some((p) => p.x === wx && p.y === wy && p.z === wz);
}

/**
 * Vérifie le périmètre OBSIDIAN et l'intérieur AIR d'un rectangle d'intérieur
 * w×h dont le coin bas-gauche intérieur est (bx,by,bz). Le périmètre englobe
 * le grand rectangle [bx-1..bx+w] × [by-1..by+h] (sur l'axe fixe = bz ou bx).
 */
function isFrameValid(
  cm: ChunkManager,
  bx: number,
  by: number,
  bz: number,
  w: number,
  h: number,
  axis: 'x' | 'z',
  dimension: DimensionId,
): boolean {
  // Vérifie l'intérieur tout AIR.
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) {
      const x = axis === 'x' ? bx + i : bx;
      const z = axis === 'x' ? bz : bz + i;
      if (getBlock(cm, x, by + j, z, dimension) !== BlockType.AIR) return false;
    }
  }
  // Vérifie le périmètre tout OBSIDIAN.
  // Côtés horizontaux (sol et plafond) : varient sur l'axe mobile, y fixe.
  for (let i = -1; i <= w; i++) {
    const x = axis === 'x' ? bx + i : bx;
    const z = axis === 'x' ? bz : bz + i;
    if (getBlock(cm, x, by - 1, z, dimension) !== BlockType.OBSIDIAN) return false;
    if (getBlock(cm, x, by + h, z, dimension) !== BlockType.OBSIDIAN) return false;
  }
  // Montants verticaux (varient en y, axe mobile fixe aux extrémités).
  for (let j = -1; j <= h; j++) {
    if (axis === 'x') {
      if (getBlock(cm, bx - 1, by + j, bz, dimension) !== BlockType.OBSIDIAN) return false;
      if (getBlock(cm, bx + w, by + j, bz, dimension) !== BlockType.OBSIDIAN) return false;
    } else {
      if (getBlock(cm, bx, by + j, bz - 1, dimension) !== BlockType.OBSIDIAN) return false;
      if (getBlock(cm, bx, by + j, bz + w, dimension) !== BlockType.OBSIDIAN) return false;
    }
  }
  return true;
}

/**
 * Cherche un cadre valide sur un axe donné. Itère sur les tailles (petites
 * d'abord) et les coins bas-gauche possibles autour de (wx,wy,wz). Retourne le
 * premier cadre valide dont l'intérieur contient (wx,wy,wz).
 */
function findOnAxis(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  axis: 'x' | 'z',
  dimension: DimensionId,
): PortalFrame | null {
  for (let w = MIN_INTERIOR; w <= MAX_INTERIOR; w++) {
    for (let h = MIN_INTERIOR; h <= MAX_INTERIOR; h++) {
      // Coin bas-gauche intérieur : le bloc cible doit rester à l'intérieur.
      for (let dx = w - 1; dx >= 0; dx--) {
        for (let dy = h - 1; dy >= 0; dy--) {
          const bx = axis === 'x' ? wx - dx : wx;
          const bz = axis === 'x' ? wz : wz - dx;
          const by = wy - dy;
          if (by < 1 || by + h > CHUNK_HEIGHT - 1) continue;
          if (!isFrameValid(cm, bx, by, bz, w, h, axis, dimension)) continue;
          const interior = buildInterior(bx, by, bz, w, h, axis);
          if (!containsPosition(interior, wx, wy, wz)) continue;
          return { interior, axis };
        }
      }
    }
  }
  return null;
}

/**
 * Cherche un cadre de portail Nether valide autour du bloc AIR (wx,wy,wz).
 * Priorité : axe 'x' d'abord, puis 'z'. Retourne null si aucun cadre trouvé
 * ou si wy est hors bornes. Le bloc cible doit être dans l'intérieur du cadre.
 */
export function findPortalFrame(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  dimension: DimensionId,
): PortalFrame | null {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return null;
  // Le bloc cible doit être de l'AIR pour être candidat à l'allumage.
  if (getBlock(cm, wx, wy, wz, dimension) !== BlockType.AIR) return null;
  const xFrame = findOnAxis(cm, wx, wy, wz, 'x', dimension);
  if (xFrame) return xFrame;
  return findOnAxis(cm, wx, wy, wz, 'z', dimension);
}

/**
 * Convertit tous les blocs intérieurs du cadre en BlockType.PORTAL. Skip les
 * positions dont le chunk n'est pas chargé (ne crash pas).
 */
export function ignitePortal(cm: ChunkManager, frame: PortalFrame, dimension: DimensionId): void {
  for (const p of frame.interior) {
    const chunk = cm.get(worldToChunk(p.x), worldToChunk(p.z), dimension);
    if (!chunk) continue;
    chunk.setBlock(worldToLocal(p.x), p.y, worldToLocal(p.z), BlockType.PORTAL);
  }
}

/**
 * Commodité : cherche un cadre à (wx,wy,wz), l'allume si trouvé.
 * Retourne true si un cadre a été trouvé et allumé, false sinon.
 */
export function tryIgniteAt(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  dimension: DimensionId,
): boolean {
  const frame = findPortalFrame(cm, wx, wy, wz, dimension);
  if (!frame) return false;
  ignitePortal(cm, frame, dimension);
  return true;
}
