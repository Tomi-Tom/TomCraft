/**
 * Phase 7.A — coverage for src/render/textureSources.ts.
 *
 * Pure data + small helpers — no DOM/canvas. Pins:
 *   - PACK_ROOT round-trips via setPackRoot
 *   - FACE_SOURCES has stable shape (string keys → Source) for the
 *     blocks the renderer assumes will resolve at boot
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { setPackRoot, FACE_SOURCES } from '../../render/textureSources';
import * as ts from '../../render/textureSources';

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
  it('every value is a non-empty Source', () => {
    for (const [name, src] of Object.entries(FACE_SOURCES)) {
      expect(typeof src.path, name).toBe('string');
      expect(src.path.length, name).toBeGreaterThan(0);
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

  it('every source path ends in .png', () => {
    for (const [name, src] of Object.entries(FACE_SOURCES)) {
      expect(src.path.endsWith('.png'), name).toBe(true);
    }
  });
});
