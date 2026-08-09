/**
 * Phase 7.A — coverage for src/render/textureSources.ts.
 *
 * Pure data + small helpers — no DOM/canvas. Pins:
 *   - PACK_ROOT round-trips via setPackRoot
 *   - FACE_SOURCES has stable shape (string keys → Source) for the
 *     blocks the renderer assumes will resolve at boot
 *   - every FACE_SOURCES path names a PNG that really ships in the pack
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { setPackRoot, FACE_SOURCES } from '../../render/textureSources';
import * as ts from '../../render/textureSources';

/** Read before any test can call setPackRoot, so the on-disk check sees the shipped value. */
const DEFAULT_PACK_ROOT = ts.PACK_ROOT;

/** Directory the glob below scans, expressed the way Vite serves it (`public/` is the web root). */
const PACK_DIR = '/public/assets/textures/pixel-perfection';

// Eager so the keys exist at collection time. Values are unused — we only need the
// file listing, and going through Vite's glob avoids depending on node:fs (no @types/node).
const packFiles = import.meta.glob(
  '/public/assets/textures/pixel-perfection/*.png',
  { eager: true }, // pattern must stay a literal: Vite resolves it statically
);

/** Basenames actually present in the pack, e.g. 'piston_top.png'. */
const PRESENT = new Set(Object.keys(packFiles).map((key) => key.slice(PACK_DIR.length + 1)));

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

/**
 * A source naming a PNG that is not in the pack does not fail loudly at boot: the
 * atlas quietly substitutes the magenta fallback tile, so the block just looks wrong
 * in-game. `sticky_piston_top.png` shipped that way. This suite turns the whole
 * mapping into a build-time contract instead.
 */
describe('FACE_SOURCES — every declared PNG exists in the pack', () => {
  it('sees the texture pack on disk', () => {
    // Guards against the glob silently matching nothing after a move, which would
    // make the assertion below vacuously true.
    expect(PRESENT.size).toBeGreaterThan(100);
  });

  it('scans the same directory PACK_ROOT points at', () => {
    expect(`/public${DEFAULT_PACK_ROOT}`).toBe(PACK_DIR);
  });

  it('resolves every face source to a real file', () => {
    const unresolved = Object.entries(FACE_SOURCES)
      .filter(([, src]) => !PRESENT.has(src.path))
      .map(([name, src]) => `${name} → ${src.path}`)
      .sort();
    expect(unresolved).toEqual([]);
  });
});
