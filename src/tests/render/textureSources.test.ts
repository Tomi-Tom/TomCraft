/**
 * Phase 7.A — coverage for src/render/textureSources.ts.
 *
 * Pure data + small helpers — no DOM/canvas. Pins:
 *   - isCubeNet discriminator
 *   - cubeTop / cubeBot / cubeFront emit the conventional col/row pairs
 *     (1,0), (1,2), (1,1) — these are the legacy cube-net coords;
 *     drifting them silently breaks every legacy texture
 *   - PACK_ROOT round-trips via setPackRoot
 *   - FACE_SOURCES has stable shape (string keys → Source) for the
 *     blocks the renderer assumes will resolve at boot
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  isCubeNet,
  cubeTop,
  cubeBot,
  cubeFront,
  setPackRoot,
  FACE_SOURCES,
  type CubeNetSource,
  type IndividualSource,
  type Source,
} from '../../render/textureSources';
import * as ts from '../../render/textureSources';

describe('isCubeNet discriminator', () => {
  it('returns true for { file, col, row }', () => {
    const s: Source = { file: 'x.png', col: 1, row: 0 };
    expect(isCubeNet(s)).toBe(true);
  });

  it('returns false for { path }', () => {
    const s: Source = { path: 'foo.png' };
    expect(isCubeNet(s)).toBe(false);
  });

  it('narrows the type so accessing .file is safe', () => {
    const s: Source = { file: 'a.png', col: 0, row: 0 };
    if (isCubeNet(s)) {
      // type should narrow — accessing .file must compile and run
      expect(s.file).toBe('a.png');
    }
  });
});

describe('cubeTop / cubeBot / cubeFront — legacy cube-net coords', () => {
  it('cubeTop returns (col=1, row=0)', () => {
    expect(cubeTop('grass')).toEqual<CubeNetSource>({ file: 'grass', col: 1, row: 0 });
  });

  it('cubeBot returns (col=1, row=2)', () => {
    expect(cubeBot('grass')).toEqual<CubeNetSource>({ file: 'grass', col: 1, row: 2 });
  });

  it('cubeFront returns (col=1, row=1)', () => {
    expect(cubeFront('grass')).toEqual<CubeNetSource>({ file: 'grass', col: 1, row: 1 });
  });
});

describe('setPackRoot', () => {
  it('updates the live PACK_ROOT export', () => {
    const original = ts.PACK_ROOT;
    setPackRoot('/custom/textures');
    expect(ts.PACK_ROOT).toBe('/custom/textures');
    setPackRoot(original); // restore for subsequent tests
    expect(ts.PACK_ROOT).toBe(original);
  });
});

describe('FACE_SOURCES — runtime shape invariants', () => {
  it('every value is a non-empty Source (CubeNet xor Individual)', () => {
    for (const [name, src] of Object.entries(FACE_SOURCES)) {
      if ('file' in src) {
        expect(typeof src.file, name).toBe('string');
        expect(src.file.length, name).toBeGreaterThan(0);
      } else {
        const indiv = src as IndividualSource;
        expect(typeof indiv.path, name).toBe('string');
        expect(indiv.path.length, name).toBeGreaterThan(0);
      }
    }
  });

  it('exposes the core block faces the renderer assumes at boot', () => {
    for (const required of [
      'grass_top',
      'dirt',
      'stone',
      'sand',
      'water',
      'wood_top',
      'wood_side',
      'leaves',
      'cobblestone',
      'glass',
      'lava',
      'torch',
      'redstone_dust',
      'piston_top',
      'rail',
    ]) {
      expect(FACE_SOURCES[required], required).toBeDefined();
    }
  });

  it('every individual-source path ends in .png', () => {
    for (const [name, src] of Object.entries(FACE_SOURCES)) {
      if (!('path' in src)) continue;
      expect(src.path.endsWith('.png'), name).toBe(true);
    }
  });
});
