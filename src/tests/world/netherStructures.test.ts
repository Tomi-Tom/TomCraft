/**
 * Tests du blueprint de salle de forteresse Nether.
 *
 * Verrouille les invariants MVP :
 *   - `buildNetherFortressRoom` retourne un tableau non vide.
 *   - Aucun bloc AIR émis (la pièce vide est implicite).
 *   - Exactement 4 blocs OBSIDIAN (les 4 coins intérieurs).
 *   - Présence de NETHERRACK (murs/sol/plafond).
 *   - Déterminisme : même hash → même blueprint (longueur + types dans l'ordre).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { BlockType } from '../../world/block/blockType';
import { buildNetherFortressRoom } from '../../world/generation/nether/netherStructures';

describe('buildNetherFortressRoom', () => {
  it('returns a non-empty array containing netherrack and obsidian', () => {
    const blocks = buildNetherFortressRoom(1);
    expect(blocks.length).toBeGreaterThan(0);
    const types = blocks.map((b) => b.type);
    expect(types).toContain(BlockType.NETHERRACK);
    expect(types).toContain(BlockType.OBSIDIAN);
  });

  it('never emits AIR blocks (the empty room is implicit)', () => {
    const blocks = buildNetherFortressRoom(1);
    for (const b of blocks) {
      expect(b.type).not.toBe(BlockType.AIR);
    }
  });

  it('emits exactly 4 obsidian blocks (the 4 inner corners)', () => {
    const blocks = buildNetherFortressRoom(1);
    const obsidian = blocks.filter((b) => b.type === BlockType.OBSIDIAN);
    expect(obsidian.length).toBe(4);
  });

  it('is deterministic: same hash produces identical blueprints', () => {
    const a = buildNetherFortressRoom(42);
    const b = buildNetherFortressRoom(42);
    expect(a.length).toBe(b.length);
    for (let i = 0; i < a.length; i++) {
      expect(a[i].type).toBe(b[i].type);
      expect(a[i].rx).toBe(b[i].rx);
      expect(a[i].ry).toBe(b[i].ry);
      expect(a[i].rz).toBe(b[i].rz);
    }
  });
});
