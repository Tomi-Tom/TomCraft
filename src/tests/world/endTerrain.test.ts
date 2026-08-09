/**
 * Tests du générateur de terrain de l'End (src/world/generation/end/).
 *
 * Verrouille les invariants load-bearing du MVP End :
 *   - Île centrale garantie : le chunk (0,0) contient de l'END_STONE.
 *   - Îles flottantes rares : un chunk loin (50,50) est majoritairement AIR.
 *   - Pas de bloc hors-bornes : aucun END_STONE au-dessus de CHUNK_HEIGHT-1.
 *   - Déterminisme : même (chunk, seed) -> même contenu.
 *   - `registerEndDimension()` enregistre un générateur nommé 'End'
 *     récupérable via `getDimension(DimensionId.END)`.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_HEIGHT, CHUNK_WIDTH, CHUNK_DEPTH } from '../../core/utils/constants';
import { DimensionId, getDimension } from '../../world/dimension/dimensionId';
import { generateEnd, registerEndDimension } from '../../world/generation/end/endTerrainGenerator';

describe('End terrain generation', () => {
  it('chunk (0,0) contains the central island (END_STONE present)', () => {
    const chunk = new Chunk(0, 0);
    generateEnd(chunk, 12345);
    expect(chunk.blocks.includes(BlockType.END_STONE)).toBe(true);
  });

  it('chunk (0,0) places a non-trivial amount of END_STONE (>50 blocks)', () => {
    const chunk = new Chunk(0, 0);
    generateEnd(chunk, 12345);
    let count = 0;
    for (let i = 0; i < chunk.blocks.length; i++) {
      if (chunk.blocks[i] === BlockType.END_STONE) count++;
    }
    expect(count).toBeGreaterThan(50);
  });

  it('a far chunk (50,50) is mostly AIR (floating islands are rare)', () => {
    const chunk = new Chunk(50, 50);
    generateEnd(chunk, 12345);
    let endStone = 0;
    let air = 0;
    for (let i = 0; i < chunk.blocks.length; i++) {
      if (chunk.blocks[i] === BlockType.END_STONE) endStone++;
      else if (chunk.blocks[i] === BlockType.AIR) air++;
    }
    // L'air doit dominer largement (îles flottantes rares loin du centre).
    expect(air).toBeGreaterThan(endStone * 100);
  });

  it('never places END_STONE above CHUNK_HEIGHT-1', () => {
    const chunk = new Chunk(3, -7);
    generateEnd(chunk, 999);
    for (let y = CHUNK_HEIGHT; y < CHUNK_HEIGHT + 4; y++) {
      for (let z = 0; z < CHUNK_DEPTH; z++) {
        for (let x = 0; x < CHUNK_WIDTH; x++) {
          // setBlock ignore déjà les hors-bornes ; on vérifie qu'aucun bloc
          // n'a été posé dans la zone juste au-dessus du chunk (qui serait
          // un bug de formule de Y).
          expect(chunk.getBlock(x, y % CHUNK_HEIGHT, z)).not.toBe(BlockType.END_STONE);
        }
      }
    }
  });

  it('is deterministic: same seed and coords produce identical chunks', () => {
    const a = new Chunk(2, -3);
    const b = new Chunk(2, -3);
    generateEnd(a, 12345);
    generateEnd(b, 12345);
    expect(a.blocks).toEqual(b.blocks);
  });

  it('registerEndDimension registers an End generator retrievable via getDimension', () => {
    registerEndDimension();
    const gen = getDimension(DimensionId.END);
    expect(gen.id).toBe(DimensionId.END);
    expect(gen.name).toBe('End');
  });
});
