/**
 * Coverage for src/gameplay/systems/endPortalSystem.ts.
 *
 * Pin the gameplay-load-bearing rules:
 *   - findEndPortalFrame détecte un anneau carré d'END_PORTAL_FRAME au sol
 *     avec intérieur AIR autour d'un bloc AIR cible.
 *   - tryIgniteEndPortalAt convertit l'intérieur en BlockType.END_PORTAL.
 *   - Un anneau incomplet (un END_PORTAL_FRAME manquant) → null.
 *   - Un bloc d'air seul sans anneau → null.
 *   - Un bloc cible qui n'est pas de l'AIR → null.
 *
 * Construit un vrai ChunkManager + Chunk(0,0). Coordonnées mondiales [0,16)
 * = coordonnées locales du chunk 0,0.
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
  findEndPortalFrame,
  tryIgniteEndPortalAt,
  igniteEndPortal,
} from '../../gameplay/systems/endPortalSystem';

let cm: ChunkManager;
let bus: EventBus;

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));
});

function chunk(): Chunk {
  return cm.get(0, 0) as Chunk;
}

/**
 * Construit un anneau carré d'END_PORTAL_FRAME de côté `size` au sol à
 * l'offset (ox, oz), y = oy. L'intérieur (size-2)×(size-2) reste AIR.
 * Coordonnées locales (chunk 0,0 → monde 0..15).
 */
function buildFrame(ox: number, oy: number, oz: number, size: number): void {
  const c = chunk();
  // Intérieur AIR (au sol).
  const inner = size - 2;
  for (let i = 0; i < inner; i++) {
    for (let j = 0; j < inner; j++) {
      c.setBlock(ox + 1 + i, oy, oz + 1 + j, BlockType.AIR);
    }
  }
  // Anneau (périmètre du carré).
  for (let k = 0; k < size; k++) {
    c.setBlock(ox + k, oy, oz, BlockType.END_PORTAL_FRAME);
    c.setBlock(ox + k, oy, oz + size - 1, BlockType.END_PORTAL_FRAME);
    c.setBlock(ox, oy, oz + k, BlockType.END_PORTAL_FRAME);
    c.setBlock(ox + size - 1, oy, oz + k, BlockType.END_PORTAL_FRAME);
  }
}

describe('endPortalSystem — findEndPortalFrame', () => {
  it('detects a 3×3 frame with AIR center and ignites the center', () => {
    // Anneau 3×3 à (2, 50, 2) → intérieur = bloc (3, 50, 3).
    buildFrame(2, 50, 2, 3);
    const frame = findEndPortalFrame(cm, 3, 50, 3, DimensionId.OVERWORLD);
    expect(frame).not.toBeNull();
    expect(frame?.size).toBe(3);
    expect(frame?.interior).toEqual([{ x: 3, y: 50, z: 3 }]);
  });

  it('tryIgniteEndPortalAt converts the interior to END_PORTAL', () => {
    buildFrame(2, 50, 2, 3);
    const ok = tryIgniteEndPortalAt(cm, 3, 50, 3, DimensionId.OVERWORLD);
    expect(ok).toBe(true);
    expect(chunk().getBlock(3, 50, 3)).toBe(BlockType.END_PORTAL);
  });

  it('returns null when a frame block is missing (incomplete ring)', () => {
    buildFrame(2, 50, 2, 3);
    // Retire un bloc de l'anneau.
    chunk().setBlock(2, 50, 2, BlockType.AIR);
    const frame = findEndPortalFrame(cm, 3, 50, 3, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });

  it('returns null for a lone AIR block with no frame', () => {
    const frame = findEndPortalFrame(cm, 5, 50, 5, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });

  it('returns null when the target is not AIR (already END_PORTAL)', () => {
    buildFrame(2, 50, 2, 3);
    chunk().setBlock(3, 50, 3, BlockType.END_PORTAL);
    const frame = findEndPortalFrame(cm, 3, 50, 3, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });

  it('detects a 4×4 frame with a 2×2 interior', () => {
    // Anneau 4×4 à (2, 50, 2) → intérieur 2×2 = blocs (3..4, 50, 3..4).
    buildFrame(2, 50, 2, 4);
    const frame = findEndPortalFrame(cm, 3, 50, 3, DimensionId.OVERWORLD);
    expect(frame).not.toBeNull();
    expect(frame?.size).toBe(4);
    expect(frame?.interior.length).toBe(4);
  });

  it('ignites all interior blocks of a 4×4 frame', () => {
    buildFrame(2, 50, 2, 4);
    igniteEndPortal(
      cm,
      findEndPortalFrame(cm, 3, 50, 3, DimensionId.OVERWORLD) as never,
      DimensionId.OVERWORLD,
    );
    const c = chunk();
    expect(c.getBlock(3, 50, 3)).toBe(BlockType.END_PORTAL);
    expect(c.getBlock(4, 50, 3)).toBe(BlockType.END_PORTAL);
    expect(c.getBlock(3, 50, 4)).toBe(BlockType.END_PORTAL);
    expect(c.getBlock(4, 50, 4)).toBe(BlockType.END_PORTAL);
  });

  it('returns null when wy is out of bounds', () => {
    buildFrame(2, 50, 2, 3);
    const frame = findEndPortalFrame(cm, 3, -1, 3, DimensionId.OVERWORLD);
    expect(frame).toBeNull();
  });
});
