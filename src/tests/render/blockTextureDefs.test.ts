/**
 * Phase 7.A — coverage for src/render/blockTextureDefs.ts.
 *
 * The module exposes a single side-effect function:
 *   registerAllBlockTextures(r: TexRegistrar): void
 *
 * It walks ~80 BlockTypes and dispatches them through the registrar's
 * helpers (allFaces / topSides / topBottomSides / defBlock / defCross).
 * We pin invariants by feeding it a recording fake registrar — no DOM,
 * no canvas, no THREE.
 *
 * Pins:
 *   - registers exactly one face-set per BlockType visited (no duplicates)
 *   - GRASS = topBottomSides('grass_top','dirt','grass_side')
 *   - DIRT  = allFaces('dirt')  → all 6 indices identical
 *   - WOOD_OAK = topSides('wood_top','wood_side') → top===bot, 4 sides equal
 *   - CRAFTING_TABLE front-unique layout: top===bot, front differs from sides
 *   - FURNACE / FURNACE_LIT share the furnace_top texture on 5 faces
 *   - cross-rendered blocks (TALL_GRASS, RAIL, etc.) use defCross, all 6
 *     faces identical
 *   - tex() de-duplicates names → stable, monotonically increasing indices
 *   - core natural blocks (GRASS/DIRT/STONE/SAND/WATER) all get registered
 *   - face arrays are always length 6
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { registerAllBlockTextures } from '../../render/blockTextureDefs';
import type { FaceTex, TexRegistrar } from '../../render/textureAtlas';
import { BlockType } from '../../world/block/blockType';

interface Recorder {
  registrar: TexRegistrar;
  blocks: Map<BlockType, FaceTex>;
  /** call log for each helper, oldest-first */
  calls: Array<
    | { kind: 'tex'; name: string; index: number }
    | { kind: 'allFaces'; name: string }
    | { kind: 'topSides'; top: string; side: string }
    | { kind: 'topBottomSides'; top: string; bot: string; side: string }
    | { kind: 'defBlock'; bt: BlockType; faces: FaceTex }
    | { kind: 'defCross'; bt: BlockType; name: string }
  >;
  nameToIndex: Map<string, number>;
}

function makeRecorder(): Recorder {
  const nameToIndex = new Map<string, number>();
  const blocks = new Map<BlockType, FaceTex>();
  const calls: Recorder['calls'] = [];

  const tex = (name: string): number => {
    const existing = nameToIndex.get(name);
    if (existing !== undefined) {
      calls.push({ kind: 'tex', name, index: existing });
      return existing;
    }
    const idx = nameToIndex.size;
    nameToIndex.set(name, idx);
    calls.push({ kind: 'tex', name, index: idx });
    return idx;
  };
  const allFaces = (name: string): FaceTex => {
    calls.push({ kind: 'allFaces', name });
    const i = tex(name);
    return [i, i, i, i, i, i];
  };
  const topBottomSides = (top: string, bot: string, side: string): FaceTex => {
    calls.push({ kind: 'topBottomSides', top, bot, side });
    const t = tex(top);
    const b = tex(bot);
    const s = tex(side);
    return [t, b, s, s, s, s];
  };
  const topSides = (top: string, side: string): FaceTex => {
    calls.push({ kind: 'topSides', top, side });
    return topBottomSides(top, top, side);
  };
  const defBlock = (bt: BlockType, faces: FaceTex): void => {
    calls.push({ kind: 'defBlock', bt, faces });
    blocks.set(bt, faces);
  };
  const defCross = (bt: BlockType, name: string): void => {
    calls.push({ kind: 'defCross', bt, name });
    const i = tex(name);
    blocks.set(bt, [i, i, i, i, i, i]);
  };

  return {
    registrar: { tex, allFaces, topSides, topBottomSides, defBlock, defCross },
    blocks,
    calls,
    nameToIndex,
  };
}

/** Run the registration once and return the resulting recorder. */
function runRegistration(): Recorder {
  const rec = makeRecorder();
  registerAllBlockTextures(rec.registrar);
  return rec;
}

describe('registerAllBlockTextures — call dispatch', () => {
  it('returns void without throwing on a fresh recorder', () => {
    const rec = makeRecorder();
    expect(() => registerAllBlockTextures(rec.registrar)).not.toThrow();
  });

  it('registers each BlockType at most once (no double-defines)', () => {
    const rec = runRegistration();
    const seen = new Set<BlockType>();
    for (const c of rec.calls) {
      if (c.kind === 'defBlock' || c.kind === 'defCross') {
        expect(seen.has(c.bt), `BlockType ${c.bt} double-registered`).toBe(false);
        seen.add(c.bt);
      }
    }
    // sanity: a respectable number of blocks were registered
    expect(seen.size).toBeGreaterThanOrEqual(50);
  });

  it('registers all core natural blocks', () => {
    const rec = runRegistration();
    for (const bt of [
      BlockType.GRASS,
      BlockType.DIRT,
      BlockType.STONE,
      BlockType.SAND,
      BlockType.WATER,
      BlockType.WOOD_OAK,
      BlockType.LEAVES_OAK,
      BlockType.BEDROCK,
    ]) {
      expect(rec.blocks.has(bt), BlockType[bt]).toBe(true);
    }
  });
});

describe('registerAllBlockTextures — face-array shape invariants', () => {
  it('every registered face array has length 6', () => {
    const rec = runRegistration();
    for (const [bt, faces] of rec.blocks) {
      expect(faces.length, BlockType[bt]).toBe(6);
    }
  });

  it('every face index is a non-negative integer', () => {
    const rec = runRegistration();
    for (const [bt, faces] of rec.blocks) {
      for (const f of faces) {
        expect(Number.isInteger(f), BlockType[bt]).toBe(true);
        expect(f, BlockType[bt]).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('registerAllBlockTextures — per-block texture layout', () => {
  it('GRASS uses topBottomSides(grass_top, dirt, grass_side)', () => {
    const rec = runRegistration();
    const call = rec.calls.find(
      (c): c is Extract<Recorder['calls'][number], { kind: 'topBottomSides' }> =>
        c.kind === 'topBottomSides' && c.top === 'grass_top',
    );
    expect(call).toBeDefined();
    if (!call) return;
    expect(call.bot).toBe('dirt');
    expect(call.side).toBe('grass_side');
    const faces = rec.blocks.get(BlockType.GRASS);
    expect(faces).toBeDefined();
    if (!faces) return;
    // [top, bot, s, s, s, s]
    expect(faces[2]).toBe(faces[3]);
    expect(faces[3]).toBe(faces[4]);
    expect(faces[4]).toBe(faces[5]);
    expect(faces[0]).not.toBe(faces[1]); // grass_top != dirt
  });

  it('DIRT uses allFaces — all 6 indices identical', () => {
    const rec = runRegistration();
    const faces = rec.blocks.get(BlockType.DIRT);
    expect(faces).toBeDefined();
    if (!faces) return;
    for (let i = 1; i < 6; i++) expect(faces[i]).toBe(faces[0]);
  });

  it('WOOD_OAK uses topSides — top===bot and the 4 sides match', () => {
    const rec = runRegistration();
    const faces = rec.blocks.get(BlockType.WOOD_OAK);
    expect(faces).toBeDefined();
    if (!faces) return;
    expect(faces[0]).toBe(faces[1]); // top === bot
    expect(faces[2]).toBe(faces[3]);
    expect(faces[3]).toBe(faces[4]);
    expect(faces[4]).toBe(faces[5]);
    expect(faces[0]).not.toBe(faces[2]); // top != side
  });

  it('CRAFTING_TABLE has front-unique layout: top===bot, front!=sides', () => {
    const rec = runRegistration();
    const faces = rec.blocks.get(BlockType.CRAFTING_TABLE);
    expect(faces).toBeDefined();
    if (!faces) return;
    // frontUnique: [tb, tb, f, s, s, s]
    expect(faces[0]).toBe(faces[1]); // top === bot
    expect(faces[3]).toBe(faces[4]);
    expect(faces[4]).toBe(faces[5]);
    expect(faces[2]).not.toBe(faces[3]); // front differs from sides
  });

  it('FURNACE and FURNACE_LIT share furnace_top on 5 faces with unique front', () => {
    const rec = runRegistration();
    const fu = rec.blocks.get(BlockType.FURNACE);
    const fl = rec.blocks.get(BlockType.FURNACE_LIT);
    expect(fu).toBeDefined();
    expect(fl).toBeDefined();
    if (!fu || !fl) return;
    // layout: [fs, fs, front, fs, fs, fs]
    for (const i of [0, 1, 3, 4, 5]) {
      expect(fu[i]).toBe(fu[0]);
      expect(fl[i]).toBe(fl[0]);
    }
    expect(fu[0]).toBe(fl[0]); // both share furnace_top
    expect(fu[2]).not.toBe(fl[2]); // furnace_front != furnace_lit_front
  });

  it('cross blocks (TALL_GRASS, RAIL, REDSTONE_DUST) use defCross — all 6 faces equal', () => {
    const rec = runRegistration();
    for (const bt of [BlockType.TALL_GRASS, BlockType.RAIL, BlockType.REDSTONE_DUST]) {
      const faces = rec.blocks.get(bt);
      expect(faces, BlockType[bt]).toBeDefined();
      if (!faces) continue;
      for (let i = 1; i < 6; i++) {
        expect(faces[i], BlockType[bt]).toBe(faces[0]);
      }
    }
    // and they came through defCross, not defBlock
    const crossNames = new Set(
      rec.calls.filter((c) => c.kind === 'defCross').map((c) => (c as { bt: BlockType }).bt),
    );
    expect(crossNames.has(BlockType.TALL_GRASS)).toBe(true);
    expect(crossNames.has(BlockType.RAIL)).toBe(true);
    expect(crossNames.has(BlockType.REDSTONE_DUST)).toBe(true);
  });
});

describe('registerAllBlockTextures — texture name de-dup', () => {
  it('tex() returns the same index for repeated names (dirt is shared)', () => {
    const rec = runRegistration();
    const dirtCalls = rec.calls.filter(
      (c): c is Extract<Recorder['calls'][number], { kind: 'tex' }> =>
        c.kind === 'tex' && c.name === 'dirt',
    );
    expect(dirtCalls.length).toBeGreaterThan(1); // dirt is reused (GRASS, FARMLAND, PODZOL...)
    const first = dirtCalls[0];
    expect(first).toBeDefined();
    if (!first) return;
    for (const c of dirtCalls) expect(c.index).toBe(first.index);
  });

  it('texture indices are dense [0..N) with no gaps', () => {
    const rec = runRegistration();
    const indices = Array.from(rec.nameToIndex.values()).sort((a, b) => a - b);
    expect(indices[0]).toBe(0);
    for (let i = 0; i < indices.length; i++) expect(indices[i]).toBe(i);
  });
});
