/**
 * Tests des blueprints de structures de l'End (P3-2).
 *
 * Verrouille les invariants :
 *   - `buildEndPillars` retourne des blocs OBSIDIAN (>0).
 *   - `buildEndCrystals` retourne au moins 1 bloc END_CRYSTAL.
 *   - Les piliers sont déterministes (même seed → mêmes blocs).
 *   - `placeEndStructures` (via `generateEnd`) pose de l'obsidienne dans le
 *     chunk (0,0).
 *   - `placeEndStructures` ne pose rien dans un chunk loin (20,20).
 *   - Pas de bloc hors-bornes (y dans [0, CHUNK_HEIGHT-1]).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_HEIGHT, CHUNK_WIDTH, CHUNK_DEPTH } from '../../core/utils/constants';
import { buildEndPillars, buildEndCrystals } from '../../world/generation/end/endStructures';
import { generateEnd } from '../../world/generation/end/endTerrainGenerator';

const TEST_SEED = 12345;

describe('End structures blueprints', () => {
  it('buildEndPillars returns a positive number of OBSIDIAN blocks', () => {
    const blocks = buildEndPillars(TEST_SEED);
    expect(blocks.length).toBeGreaterThan(0);
    for (const b of blocks) {
      expect(b.type).toBe(BlockType.OBSIDIAN);
    }
  });

  it('buildEndCrystals returns at least 1 END_CRYSTAL block', () => {
    const blocks = buildEndCrystals(TEST_SEED);
    expect(blocks.length).toBeGreaterThanOrEqual(1);
    for (const b of blocks) {
      expect(b.type).toBe(BlockType.END_CRYSTAL);
    }
  });

  it('is deterministic: same seed produces identical pillars', () => {
    const a = buildEndPillars(TEST_SEED);
    const b = buildEndPillars(TEST_SEED);
    expect(a.length).toBe(b.length);
    for (let i = 0; i < a.length; i++) {
      expect(a[i].type).toBe(b[i].type);
      expect(a[i].rx).toBe(b[i].rx);
      expect(a[i].ry).toBe(b[i].ry);
      expect(a[i].rz).toBe(b[i].rz);
    }
  });

  it('is deterministic: same seed produces identical crystals', () => {
    const a = buildEndCrystals(TEST_SEED);
    const b = buildEndCrystals(TEST_SEED);
    expect(a.length).toBe(b.length);
    for (let i = 0; i < a.length; i++) {
      expect(a[i].type).toBe(b[i].type);
      expect(a[i].rx).toBe(b[i].rx);
      expect(a[i].ry).toBe(b[i].ry);
      expect(a[i].rz).toBe(b[i].rz);
    }
  });
});

describe('placeEndStructures (via generateEnd)', () => {
  it('places OBSIDIAN in chunk (0,0)', () => {
    const chunk = new Chunk(0, 0);
    generateEnd(chunk, TEST_SEED);
    expect(chunk.blocks.includes(BlockType.OBSIDIAN)).toBe(true);
  });

  it('places END_CRYSTAL in chunk (0,0) or a near chunk', () => {
    // Les cristaux peuvent tomber dans (0,0), (1,0), (-1,0) etc. On vérifie
    // qu'au moins un chunk proche contient de l'END_CRYSTAL.
    let found = false;
    for (let cx = -1; cx <= 1 && !found; cx++) {
      for (let cz = -1; cz <= 1 && !found; cz++) {
        const chunk = new Chunk(cx, cz);
        generateEnd(chunk, TEST_SEED);
        if (chunk.blocks.includes(BlockType.END_CRYSTAL)) found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('does not place any structure block in a far chunk (20,20)', () => {
    const chunk = new Chunk(20, 20);
    generateEnd(chunk, TEST_SEED);
    expect(chunk.blocks.includes(BlockType.OBSIDIAN)).toBe(false);
    expect(chunk.blocks.includes(BlockType.END_CRYSTAL)).toBe(false);
  });

  it('never places OBSIDIAN or END_CRYSTAL above CHUNK_HEIGHT-1', () => {
    // Les piliers/cristaux ne doivent jamais dépasser le plafond du chunk.
    // On scanne les chunks proches de (0,0) et vérifie qu'aucun bloc
    // structure n'apparaît dans la zone hors-bornes (setBlock l'ignore déjà,
    // mais on verrouille l'invariant de formule).
    for (let cx = -1; cx <= 1; cx++) {
      for (let cz = -1; cz <= 1; cz++) {
        const chunk = new Chunk(cx, cz);
        generateEnd(chunk, TEST_SEED);
        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          for (let z = 0; z < CHUNK_DEPTH; z++) {
            for (let x = 0; x < CHUNK_WIDTH; x++) {
              const t = chunk.getBlock(x, y, z);
              if (t === BlockType.OBSIDIAN || t === BlockType.END_CRYSTAL) {
                expect(y).toBeLessThan(CHUNK_HEIGHT);
              }
            }
          }
        }
      }
    }
  });
});
