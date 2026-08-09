/**
 * Blueprints de structures de l'End (P3-2).
 *
 * Vanilla End : sur l'île centrale, 10 piliers d'obsidienne de hauteurs
 * variables, surmontés parfois de cristaux End (qui soignent le dragon —
 * ici purement décoratif, bloc `END_CRYSTAL`).
 *
 * Les piliers sont exprimés en coordonnées relatives (rx, ry, rz) où
 * (rx=0, rz=0) correspond au centre de l'île centrale (8, 8) en coords
 * mondiales, et ry=0 correspond à la base des piliers (surface île ~y=48).
 * `placeEndStructures` dans `endTerrainGenerator` translate ensuite ces
 * coordonnées relatives en coords monde, ne retient que les blocs qui
 * tombent dans le chunk courant, et les pose via `chunk.setBlock`.
 *
 * Déterminisme : hauteurs tirées d'un hash déterministe (mulberry32 local)
 * du couple (index, seed) — jamais de `Math.random()`.
 *
 * @author Tomi-Tom
 */

import { BlockType } from '../../block/blockType';
import { pillar } from '../structureBlueprints';
import type { StructureBlock } from '../structureBlueprints';

// Centre de l'île centrale en coords mondiales (cf. endTerrainGenerator).
export const END_CENTER_X = 8;
export const END_CENTER_Z = 8;
export const END_CENTER_Y = 50;
export const CENTRAL_ISLAND_RADIUS = 24;

// Base des piliers : on part juste sous la surface de l'île centrale.
const PILLAR_BASE_Y = 48;

// Bornes de hauteur des piliers (en blocs, base → sommet inclus). Le
// cristal se pose au sommet (ry = height), donc il faut que
// PILLAR_BASE_Y + height <= CHUNK_HEIGHT-1. Avec base y=48 et hauteur 64,
// on borne à 14 (cristal à y=62, sous le plafond y=63).
const PILLAR_MIN_HEIGHT = 6;
const PILLAR_MAX_HEIGHT = 14;

// Cristaux : on couronne les N piliers les plus hauts.
const CRYSTAL_TOP_PILLARS = 4;

// Rayon radial des piliers autour du centre de l'île. Vanilla place les
// piliers sur un anneau ; on les distribue à un rayon fixe < rayon île.
const PILLAR_RING_RADIUS = 10;

// Nombre de piliers (vanilla : 10).
const PILLAR_COUNT = 10;

/**
 * Structure d'un pilier : position relative (rx,rz) et hauteur (en blocs).
 * Partageée entre `buildEndPillars` et `buildEndCrystals` pour garder la
 * cohérence (les cristaux couronnent les piliers les plus hauts).
 */
export interface EndPillar {
  rx: number;
  rz: number;
  height: number;
}

/** PRNG déterministe local (mulberry32) — pas de `Math.random()`. */
function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hauteur déterministe d'un pilier via hash (index, seed). */
function pillarHeight(index: number, seed: number): number {
  const rng = mulberry32(seed ^ (index * 2654435761));
  const r = rng();
  const span = PILLAR_MAX_HEIGHT - PILLAR_MIN_HEIGHT + 1;
  return PILLAR_MIN_HEIGHT + Math.floor(r * span);
}

/** Construit la liste des 10 piliers (positions relatives + hauteurs). */
function buildPillarLayout(seed: number): EndPillar[] {
  const pillars: EndPillar[] = [];
  for (let i = 0; i < PILLAR_COUNT; i++) {
    const angle = (i / PILLAR_COUNT) * Math.PI * 2;
    const rx = Math.round(Math.cos(angle) * PILLAR_RING_RADIUS);
    const rz = Math.round(Math.sin(angle) * PILLAR_RING_RADIUS);
    pillars.push({ rx, rz, height: pillarHeight(i, seed) });
  }
  return pillars;
}

/**
 * Construit le blueprint des piliers d'obsidienne de l'île centrale.
 *
 * @param seed seed du monde (déjà dérivé vers le seed End par l'appelant).
 * @returns tableau de blocs relatifs (OBSIDIAN), base à ry=0.
 */
export function buildEndPillars(seed: number): StructureBlock[] {
  const blocks: StructureBlock[] = [];
  for (const p of buildPillarLayout(seed)) {
    pillar(blocks, p.rx, 0, p.height - 1, p.rz, BlockType.OBSIDIAN);
  }
  return blocks;
}

/**
 * Construit le blueprint des cristaux End au sommet des piliers les plus
 * hauts. Un bloc `END_CRYSTAL` au sommet (ry = hauteur) de chacun des
 * `CRYSTAL_TOP_PILLARS` piliers les plus hauts.
 *
 * @param seed seed du monde (même seed que `buildEndPillars`).
 * @returns tableau de blocs relatifs (END_CRYSTAL).
 */
export function buildEndCrystals(seed: number): StructureBlock[] {
  const layout = buildPillarLayout(seed).slice();
  layout.sort((a, b) => b.height - a.height);
  const blocks: StructureBlock[] = [];
  for (let i = 0; i < CRYSTAL_TOP_PILLARS && i < layout.length; i++) {
    const p = layout[i];
    blocks.push({ rx: p.rx, ry: p.height, rz: p.rz, type: BlockType.END_CRYSTAL });
  }
  return blocks;
}

export { PILLAR_BASE_Y };
