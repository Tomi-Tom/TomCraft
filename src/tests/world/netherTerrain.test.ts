/**
 * Tests du générateur de terrain du Nether (src/world/generation/nether/).
 *
 * Verrouille les invariants load-bearing du MVP Nether :
 *   - Bedrock au socle (y=0).
 *   - Présence de netherrack (sol/plafond + sculpture).
 *   - Présence d'air (la caverne n'est pas pleine).
 *   - Déterminisme : même (chunk, seed) → même contenu.
 *   - `registerNetherDimension()` enregistre un générateur nommé 'Nether'
 *     récupérable via `getDimension(DimensionId.NETHER)`.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { DimensionId, getDimension } from '../../world/dimension/dimensionId';
import {
  generateNether,
  registerNetherDimension,
} from '../../world/generation/nether/netherTerrainGenerator';

describe('Nether terrain generation', () => {
  it('places bedrock at y=0 across the whole chunk', () => {
    const chunk = new Chunk(0, 0);
    generateNether(chunk, 12345);
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        expect(chunk.getBlock(x, 0, z)).toBe(BlockType.BEDROCK);
      }
    }
  });

  it('contains at least one netherrack block', () => {
    const chunk = new Chunk(0, 0);
    generateNether(chunk, 12345);
    let found = false;
    for (let i = 0; i < chunk.blocks.length; i++) {
      if (chunk.blocks[i] === BlockType.NETHERRACK) {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('contains air somewhere (the cavern is not solid)', () => {
    const chunk = new Chunk(0, 0);
    generateNether(chunk, 12345);
    let found = false;
    for (let i = 0; i < chunk.blocks.length; i++) {
      if (chunk.blocks[i] === BlockType.AIR) {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('is deterministic: same seed and coords produce identical chunks', () => {
    const a = new Chunk(2, -3);
    const b = new Chunk(2, -3);
    generateNether(a, 12345);
    generateNether(b, 12345);
    expect(a.blocks).toEqual(b.blocks);
  });

  it('registerNetherDimension registers a Nether generator retrievable via getDimension', () => {
    registerNetherDimension();
    const gen = getDimension(DimensionId.NETHER);
    expect(gen.id).toBe(DimensionId.NETHER);
    expect(gen.name).toBe('Nether');
  });

  it('places a fortress (obsidian) in at least one of 16 chunks', () => {
    let foundObsidian = false;
    for (let i = 0; i < 16; i++) {
      const chunk = new Chunk(i, 0);
      generateNether(chunk, i * 1000 + 1);
      if (chunk.blocks.includes(BlockType.OBSIDIAN)) {
        foundObsidian = true;
        break;
      }
    }
    expect(foundObsidian).toBe(true);
  });
});
