/**
 * Coverage for src/gameplay/systems/portalSystem.ts.
 *
 * Pin the gameplay-load-bearing rules:
 *   - findPortalFrame détecte un cadre rectangulaire OBSIDIAN avec intérieur
 *     AIR autour d'un bloc AIR cible, sur l'axe 'x' (x,y varient, z fixe) ou
 *     'z' (z,y varient, x fixe).
 *   - tryIgniteAt convertit l'intérieur en BlockType.PORTAL.
 *   - Un cadre incomplet (un OBSIDIAN manquant au périmètre) → null.
 *   - Un bloc d'air seul sans cadre → null.
 *   - Un bloc cible qui n'est pas de l'AIR (déjà PORTAL ou OBSIDIAN) → null
 *     (décision : on exige que le bloc cible soit AIR candidat à l'allumage).
 *
 * Construit un vrai ChunkManager + Chunk(0,0). Les coordonnées mondiales
 * utilisées sont dans [0,16) donc égales aux coordonnées locales du chunk 0,0.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { DimensionId } from '../../world/dimension/dimensionId';
import {
  findPortalFrame,
  tryIgniteAt,
  ignitePortal,
  PortalFrame,
} from '../../gameplay/systems/portalSystem';

let cm: ChunkManager;
let bus: EventBus;

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));
});

/** Récupère le chunk (0,0) casté en Chunk (le beforeEach le garantit présent). */
function chunk(): Chunk {
  return cm.get(0, 0) as Chunk;
}

/**
 * Construit un cadre de portail d'intérieur w×h à l'offset (ox,oy,oz) dans le
 * chunk (0,0). Périmètre OBSIDIAN, intérieur AIR.
 *   - axis 'x' : x ∈ [ox..ox+w-1], y ∈ [oy..oy+h-1], z = oz fixe.
 *   - axis 'z' : z ∈ [oz..oz+w-1], y ∈ [oy..oy+h-1], x = ox fixe.
 * Les coordonnées sont locales (chunk 0,0 → monde 0..15).
 */
function buildFrame(
  ox: number,
  oy: number,
  oz: number,
  w: number,
  h: number,
  axis: 'x' | 'z',
): void {
  const c = chunk();
  // Intérieur AIR (chunk déjà AIR par défaut, mais on le garantit).
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) {
      if (axis === 'x') c.setBlock(ox + i, oy + j, oz, BlockType.AIR);
      else c.setBlock(ox, oy + j, oz + i, BlockType.AIR);
    }
  }
  // Périmètre OBSIDIAN.
  // Côtés horizontaux (sol + plafond).
  for (let i = -1; i <= w; i++) {
    if (axis === 'x') {
      c.setBlock(ox + i, oy - 1, oz, BlockType.OBSIDIAN);
      c.setBlock(ox + i, oy + h, oz, BlockType.OBSIDIAN);
    } else {
      c.setBlock(ox, oy - 1, oz + i, BlockType.OBSIDIAN);
      c.setBlock(ox, oy + h, oz + i, BlockType.OBSIDIAN);
    }
  }
  // Montants verticaux.
  for (let j = -1; j <= h; j++) {
    if (axis === 'x') {
      c.setBlock(ox - 1, oy + j, oz, BlockType.OBSIDIAN);
      c.setBlock(ox + w, oy + j, oz, BlockType.OBSIDIAN);
    } else {
      c.setBlock(ox, oy + j, oz - 1, BlockType.OBSIDIAN);
      c.setBlock(ox, oy + j, oz + w, BlockType.OBSIDIAN);
    }
  }
}

/** Assert qu'un frame est non-null et le retourne typé (évite les !). */
function requireFrame(f: PortalFrame | null): PortalFrame {
  if (f === null) throw new Error('expected non-null frame');
  return f;
}

describe('findPortalFrame — cadre valide axe x', () => {
  it('détecte un cadre 2×3 intérieur axe x et retourne interior.length=6, axis="x"', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    const frame = requireFrame(findPortalFrame(cm, 2, 2, 4, DimensionId.OVERWORLD));
    expect(frame.axis).toBe('x');
    expect(frame.interior.length).toBe(6);
  });

  it("contient le bloc cible dans l'intérieur", () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    const frame = requireFrame(findPortalFrame(cm, 3, 3, 4, DimensionId.OVERWORLD));
    expect(frame.interior).toContainEqual({ x: 3, y: 3, z: 4 });
  });
});

describe('findPortalFrame — cadre valide axe z', () => {
  it('détecte un cadre 2×3 intérieur axe z et retourne axis="z"', () => {
    buildFrame(4, 1, 2, 2, 3, 'z');
    const frame = requireFrame(findPortalFrame(cm, 4, 2, 2, DimensionId.OVERWORLD));
    expect(frame.axis).toBe('z');
    expect(frame.interior.length).toBe(6);
  });
});

describe('findPortalFrame — tailles différentes', () => {
  it('détecte un cadre 3×2 (largeur 3, hauteur 2)', () => {
    buildFrame(2, 1, 8, 3, 2, 'x');
    const frame = requireFrame(findPortalFrame(cm, 3, 1, 8, DimensionId.OVERWORLD));
    expect(frame.interior.length).toBe(6);
  });

  it('détecte un cadre 4×4 (max MVP)', () => {
    buildFrame(2, 1, 10, 4, 4, 'x');
    const frame = requireFrame(findPortalFrame(cm, 4, 3, 10, DimensionId.OVERWORLD));
    expect(frame.interior.length).toBe(16);
  });
});

describe('findPortalFrame — cas invalides', () => {
  it('cadre incomplet (un OBSIDIAN manquant) → null', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    // Enlève un bloc du périmètre.
    chunk().setBlock(2, 0, 4, BlockType.AIR);
    const frame = findPortalFrame(cm, 2, 2, 4, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });

  it("bloc d'air seul sans cadre → null", () => {
    const frame = findPortalFrame(cm, 8, 10, 8, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });

  it('bloc cible OBSIDIAN → null (exige AIR candidat)', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    // Vise un bloc du périmètre (OBSIDIAN).
    const frame = findPortalFrame(cm, 2, 0, 4, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });

  it('bloc cible déjà PORTAL → null', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    chunk().setBlock(2, 2, 4, BlockType.PORTAL);
    const frame = findPortalFrame(cm, 2, 2, 4, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });

  it('wy hors bornes (< 0) → null', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    expect(findPortalFrame(cm, 2, -1, 4, DimensionId.OVERWORLD)).toBeNull();
  });

  it('wy hors bornes (>= CHUNK_HEIGHT) → null', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    expect(findPortalFrame(cm, 2, 64, 4, DimensionId.OVERWORLD)).toBeNull();
  });

  it('intérieur non-AIR (un bloc STONE dedans) → null', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    chunk().setBlock(3, 2, 4, BlockType.STONE);
    const frame = findPortalFrame(cm, 2, 2, 4, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });
});

describe('tryIgniteAt — allumage', () => {
  it('met les 6 blocs intérieurs à PORTAL et retourne true', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    const ok = tryIgniteAt(cm, 2, 2, 4, DimensionId.OVERWORLD);
    expect(ok).toBe(true);
    const c = chunk();
    // Les 6 blocs intérieurs doivent être PORTAL.
    expect(c.getBlock(2, 1, 4)).toBe(BlockType.PORTAL);
    expect(c.getBlock(3, 1, 4)).toBe(BlockType.PORTAL);
    expect(c.getBlock(2, 2, 4)).toBe(BlockType.PORTAL);
    expect(c.getBlock(3, 2, 4)).toBe(BlockType.PORTAL);
    expect(c.getBlock(2, 3, 4)).toBe(BlockType.PORTAL);
    expect(c.getBlock(3, 3, 4)).toBe(BlockType.PORTAL);
    // Le périmètre reste OBSIDIAN.
    expect(c.getBlock(2, 0, 4)).toBe(BlockType.OBSIDIAN);
    expect(c.getBlock(1, 1, 4)).toBe(BlockType.OBSIDIAN);
  });

  it('retourne false sans cadre valide', () => {
    expect(tryIgniteAt(cm, 8, 10, 8, DimensionId.OVERWORLD)).toBe(false);
  });

  it('sur bloc déjà PORTAL → false (pas AIR)', () => {
    buildFrame(2, 1, 4, 2, 3, 'x');
    chunk().setBlock(2, 2, 4, BlockType.PORTAL);
    expect(tryIgniteAt(cm, 2, 2, 4, DimensionId.OVERWORLD)).toBe(false);
  });
});

describe('ignitePortal — robustesse chunks non chargés', () => {
  it("ne crash pas si le chunk d'une position intérieure est manquant", () => {
    // Construit un frame valide dans le chunk 0,0, puis retire le chunk avant ignition.
    buildFrame(2, 1, 4, 2, 3, 'x');
    const frame = requireFrame(findPortalFrame(cm, 2, 2, 4, DimensionId.OVERWORLD));
    cm.remove(0, 0);
    expect(() => ignitePortal(cm, frame, DimensionId.OVERWORLD)).not.toThrow();
  });
});

describe('priorité axe x sur axe z', () => {
  it('chaque cadre disjoint est détecté sur son axe propre', () => {
    // Cadre axe x en (2,1,6) et cadre axe z en (10,1,2), disjoints.
    buildFrame(2, 1, 6, 2, 3, 'x');
    buildFrame(10, 1, 2, 2, 3, 'z');
    const fx = requireFrame(findPortalFrame(cm, 2, 2, 6, DimensionId.OVERWORLD));
    expect(fx.axis).toBe('x');
    const fz = requireFrame(findPortalFrame(cm, 10, 2, 2, DimensionId.OVERWORLD));
    expect(fz.axis).toBe('z');
  });
});
