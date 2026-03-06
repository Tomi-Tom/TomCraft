#!/usr/bin/env node
/**
 * generate-textures.js — single source of truth for all 32 block textures.
 * Generates 16×16 RGBA PNGs for every atlas tile (tiles 0-31).
 * Always overwrites existing files — run after any texture change.
 *
 * Usage: node scripts/generate-textures.js
 *        or: pnpm gen-textures
 */

import zlib from 'zlib';
import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR   = path.join(__dirname, '..', 'public', 'assets', 'textures', 'blocks');
const S = 16; // tile size

// ─── PNG encoder ──────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encodePNG(pixels) {
  const raw = Buffer.alloc(S * (1 + S * 4));
  for (let y = 0; y < S; y++) {
    raw[y * (1 + S * 4)] = 0;
    for (let x = 0; x < S; x++) {
      const s = (y * S + x) * 4, d = y * (1 + S * 4) + 1 + x * 4;
      raw[d] = pixels[s]; raw[d+1] = pixels[s+1]; raw[d+2] = pixels[s+2]; raw[d+3] = pixels[s+3];
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  function chunk(type, data) {
    const t = Buffer.from(type, 'ascii');
    const d = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, d])));
    return Buffer.concat([len, t, d, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr.fill(0, 10);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ─── Pixel helpers ────────────────────────────────────────────────────────────

function newPx() { return new Uint8Array(S * S * 4); }

function px(buf, x, y, r, g, b, a = 255) {
  if (x < 0 || x >= S || y < 0 || y >= S) return;
  const i = (y * S + x) * 4;
  buf[i] = r; buf[i+1] = g; buf[i+2] = b; buf[i+3] = a;
}

function fillRect(buf, x, y, w, h, r, g, b, a = 255) {
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++)
      px(buf, x+dx, y+dy, r, g, b, a);
}

function hexToRgba(h) {
  const v = parseInt(h.slice(1), 16);
  if (h.length === 9) return [(v>>>24)&0xFF,(v>>>16)&0xFF,(v>>>8)&0xFF,v&0xFF];
  return [(v>>>16)&0xFF,(v>>>8)&0xFF,v&0xFF,255];
}

// ─── PRNG (mulberry32) ────────────────────────────────────────────────────────

function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5; s >>>= 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

function vary(v, range, rng) {
  return Math.max(0, Math.min(255, Math.round(v + (rng() - 0.5) * 2 * range)));
}

function solidNoise(buf, r, g, b, noise, seed) {
  const rng = prng(seed);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      px(buf, x, y, vary(r, noise, rng), vary(g, noise, rng), vary(b, noise, rng));
}

// ─── Grid-based sprite builder (for cross-block sprites) ─────────────────────
// Grid: 16 lines of 16 chars. '.' = transparent. Any other char → palette lookup.

function fromGrid(gridStr, palette) {
  const buf   = newPx(); // all transparent by default
  const lines = gridStr.replace(/^\n/, '').split('\n');
  for (let y = 0; y < S && y < lines.length; y++) {
    const line = lines[y];
    for (let x = 0; x < S && x < line.length; x++) {
      const ch = line[x];
      if (ch === '.') continue;
      const col = palette[ch];
      if (!col) continue;
      const [r, g, b, a] = hexToRgba(col);
      px(buf, x, y, r, g, b, a);
    }
  }
  return buf;
}

// ─── Rect-paint helper (like gen-textures.mjs) ────────────────────────────────

function rectPaint(baseHex, rects, pixels = []) {
  const buf = newPx();
  const [br, bg, bb] = hexToRgba(baseHex);
  for (let i = 0; i < S * S * 4; i += 4) {
    buf[i] = br; buf[i+1] = bg; buf[i+2] = bb; buf[i+3] = 255;
  }
  for (const { x, y, w, h, c } of rects) {
    const [r, g, b, a] = hexToRgba(c);
    fillRect(buf, x, y, w, h, r, g, b, a);
  }
  for (const { x, y, c } of pixels) {
    const [r, g, b, a] = hexToRgba(c);
    px(buf, x, y, r, g, b, a);
  }
  return buf;
}

// ─── Texture definitions ──────────────────────────────────────────────────────
// Keys must match TILE_NAMES order in textureAtlas.ts (tile index = array position).

const textures = {};

// ── 0: grass_top ─────────────────────────────────────────────────────────────
textures['grass_top'] = () => {
  const buf = newPx();
  const rng = prng(1);
  const blades = [
    [52, 112, 28],   // base green
    [68, 138, 38],   // mid green
    [84, 158, 48],   // light green
    [44,  96, 20],   // deep shadow green
    [96, 172, 56],   // highlight green
  ];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const c = blades[Math.floor(rng() * blades.length)];
      px(buf, x, y, vary(c[0], 10, rng), vary(c[1], 10, rng), vary(c[2], 7, rng));
    }
  }
  // Bright sunlit flecks
  const rng2 = prng(11);
  for (let i = 0; i < 10; i++) {
    const bx = Math.floor(rng2() * S), by = Math.floor(rng2() * S);
    px(buf, bx, by, 110, 188, 62);
  }
  // Dark shadow patches
  for (let i = 0; i < 6; i++) {
    const bx = Math.floor(rng2() * S), by = Math.floor(rng2() * S);
    px(buf, bx, by, 36, 78, 16);
  }
  return buf;
};

// ── 1: grass_side ────────────────────────────────────────────────────────────
textures['grass_side'] = () => {
  const buf = newPx();
  const rng = prng(2);
  // Dirt body (rows 4-15)
  for (let y = 4; y < S; y++)
    for (let x = 0; x < S; x++)
      px(buf, x, y, vary(124, 18, rng), vary(80, 18, rng), vary(44, 12, rng));
  // Grass strip (rows 0-3)
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < S; x++)
      px(buf, x, y, vary(64, 14, rng), vary(132, 14, rng), vary(36, 10, rng));
  // Grass tendrils dipping into dirt
  const rng2 = prng(21);
  for (let x = 0; x < S; x++) {
    const depth = Math.floor(rng2() * 3);
    for (let d = 0; d <= depth; d++)
      px(buf, x, 4 + d, vary(58, 12, rng2), vary(120, 12, rng2), vary(30, 8, rng2));
  }
  // Bright grass edge highlight on row 1
  for (let x = 0; x < S; x++) {
    if (rng2() > 0.5) px(buf, x, 0, 100, 170, 52);
  }
  return buf;
};

// ── 2: dirt ──────────────────────────────────────────────────────────────────
textures['dirt'] = () => {
  const buf = newPx();
  solidNoise(buf, 124, 80, 44, 20, 3);
  const rng = prng(31);
  // Pebble clusters
  for (let i = 0; i < 10; i++) {
    const bx = Math.floor(rng() * (S - 1)), by = Math.floor(rng() * (S - 1));
    const dark = rng() > 0.5;
    const c = dark ? [88, 52, 24] : [150, 100, 58];
    px(buf, bx, by, c[0], c[1], c[2]);
    if (rng() > 0.5) px(buf, bx + 1, by, c[0], c[1], c[2]);
    if (rng() > 0.5) px(buf, bx, by + 1, c[0], c[1], c[2]);
  }
  return buf;
};

// ── 3: stone ─────────────────────────────────────────────────────────────────
textures['stone'] = () => {
  const buf = newPx();
  solidNoise(buf, 136, 136, 136, 22, 4);
  const rng = prng(41);
  // Crack network
  for (let i = 0; i < 4; i++) {
    let cx = Math.floor(rng() * S), cy = Math.floor(rng() * S);
    for (let s = 0; s < 6; s++) {
      px(buf, Math.max(0, Math.min(15, cx)), Math.max(0, Math.min(15, cy)), 86, 86, 86);
      cx += Math.floor(rng() * 3) - 1;
      cy += Math.floor(rng() * 3) - 1;
    }
  }
  // Light highlight patches
  for (let i = 0; i < 8; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    px(buf, bx, by, 162, 162, 162);
  }
  return buf;
};

// ── 4: sand ──────────────────────────────────────────────────────────────────
textures['sand'] = () => {
  const buf = newPx();
  solidNoise(buf, 214, 194, 108, 16, 5);
  const rng = prng(51);
  // Dune ripple lines
  for (let y = 1; y < S; y += 3) {
    for (let x = 0; x < S; x++) {
      if (rng() > 0.35) px(buf, x, y, 192, 172, 88);
    }
  }
  // Grain sparkles
  for (let i = 0; i < 8; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    px(buf, bx, by, 238, 218, 140);
  }
  return buf;
};

// ── 5: water ─────────────────────────────────────────────────────────────────
textures['water'] = () => {
  const buf = newPx();
  const rng = prng(6);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const wave  = Math.sin((x * 0.7 + y * 0.4) * 0.8) * 16;
      const wave2 = Math.cos((x * 0.3 - y * 0.6) * 1.1) * 10;
      const w = wave + wave2;
      px(buf, x, y,
        vary(42 + w * 0.6, 8, rng),
        vary(92 + w, 8, rng),
        vary(196 + w * 0.4, 8, rng),
        200);
    }
  }
  // Light glint
  const rng2 = prng(61);
  for (let i = 0; i < 6; i++) {
    const bx = Math.floor(rng2() * S), by = Math.floor(rng2() * S);
    const [r, g, b] = [buf[(by*S+bx)*4], buf[(by*S+bx)*4+1], buf[(by*S+bx)*4+2]];
    px(buf, bx, by, Math.min(255, r+40), Math.min(255, g+40), Math.min(255, b+20), 220);
  }
  return buf;
};

// ── 6: wood_top ──────────────────────────────────────────────────────────────
textures['wood_top'] = () => {
  const buf = newPx();
  const rng = prng(7);
  const cx = S / 2 - 0.5, cy = S / 2 - 0.5;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      const ring = Math.floor(r * 1.3) % 2;
      const base = ring ? [146, 98, 48] : [112, 72, 32];
      px(buf, x, y, vary(base[0], 12, rng), vary(base[1], 12, rng), vary(base[2], 8, rng));
    }
  }
  // Dark outer bark
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const r = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      if (r > 7.2) {
        const i = (y * S + x) * 4;
        buf[i] = Math.max(0, buf[i] - 30);
        buf[i+1] = Math.max(0, buf[i+1] - 20);
        buf[i+2] = Math.max(0, buf[i+2] - 10);
      }
    }
  return buf;
};

// ── 7: wood_side ─────────────────────────────────────────────────────────────
textures['wood_side'] = () => {
  const buf = newPx();
  const rng = prng(8);
  // Vertical bark stripes
  for (let x = 0; x < S; x++) {
    const stripe = Math.floor(x / 2) % 3;
    const base = stripe === 0 ? [144, 94, 44] : stripe === 1 ? [118, 74, 32] : [130, 82, 38];
    for (let y = 0; y < S; y++)
      px(buf, x, y, vary(base[0], 14, rng), vary(base[1], 12, rng), vary(base[2], 8, rng));
  }
  // Knot
  px(buf, 4, 6, 76, 46, 18); px(buf, 5, 6, 76, 46, 18);
  px(buf, 4, 7, 82, 52, 22); px(buf, 5, 7, 68, 40, 14);
  // Top/bottom bark edge (darker)
  for (let x = 0; x < S; x++) {
    px(buf, x, 0, 88, 56, 24); px(buf, x, S - 1, 88, 56, 24);
  }
  return buf;
};

// ── 8: leaves ────────────────────────────────────────────────────────────────
textures['leaves'] = () => {
  const buf = newPx(); // transparent base
  const rng = prng(9);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (rng() < 0.14) continue; // transparent hole
      const bright = rng() > 0.65;
      const base = bright ? [72, 140, 34] : [52, 108, 22];
      px(buf, x, y, vary(base[0], 12, rng), vary(base[1], 16, rng), vary(base[2], 8, rng));
    }
  }
  // Sunlit tips
  const rng2 = prng(91);
  for (let i = 0; i < 12; i++) {
    const bx = Math.floor(rng2() * S), by = Math.floor(rng2() * S);
    px(buf, bx, by, 102, 176, 46);
  }
  return buf;
};

// ── 9: bedrock ────────────────────────────────────────────────────────────────
textures['bedrock'] = () => {
  const buf = newPx();
  solidNoise(buf, 58, 58, 58, 14, 10);
  const rng = prng(101);
  for (let i = 0; i < 12; i++) {
    const bx = Math.floor(rng() * (S - 2)), by = Math.floor(rng() * (S - 2));
    const w = 1 + Math.floor(rng() * 3), h = 1 + Math.floor(rng() * 2);
    const dark = rng() > 0.5;
    fillRect(buf, bx, by, w, h, dark ? 32 : 82, dark ? 32 : 82, dark ? 32 : 82);
  }
  return buf;
};

// ── 10: cobblestone ──────────────────────────────────────────────────────────
textures['cobblestone'] = () => {
  const buf = newPx();
  solidNoise(buf, 110, 110, 110, 18, 11);
  // Mortar grid — staggered bricks
  for (let y = 0; y < S; y += 4) {
    for (let x = 0; x < S; x++) px(buf, x, y, 64, 64, 64);
  }
  for (let band = 0; band < 4; band++) {
    const offset = (band % 2) * 4;
    for (let x = offset; x < S; x += 8) {
      for (let dy = 1; dy < 4; dy++) {
        const y = band * 4 + dy;
        if (y < S) px(buf, x, y, 64, 64, 64);
      }
    }
  }
  // Stone block highlights
  const rng = prng(111);
  for (let i = 0; i < 10; i++) {
    const bx = 1 + Math.floor(rng() * (S - 2));
    const by = 1 + Math.floor(rng() * (S - 2));
    // skip mortar
    if (by % 4 !== 0) px(buf, bx, by, vary(138, 14, rng), vary(138, 14, rng), vary(138, 14, rng));
  }
  return buf;
};

// ── 11: gravel ────────────────────────────────────────────────────────────────
textures['gravel'] = () => {
  const buf = newPx();
  solidNoise(buf, 118, 110, 96, 20, 12);
  const rng = prng(121);
  for (let i = 0; i < 18; i++) {
    const bx = Math.floor(rng() * (S - 1)), by = Math.floor(rng() * (S - 1));
    const shade = 60 + Math.floor(rng() * 50);
    px(buf, bx,   by,   shade,     shade - 4,  shade - 8);
    px(buf, bx+1, by,   shade+14,  shade + 10, shade + 6);
    if (rng() > 0.5) px(buf, bx, by+1, shade - 10, shade - 14, shade - 16);
  }
  return buf;
};

// ── 12: coal_ore ─────────────────────────────────────────────────────────────
textures['coal_ore'] = () => {
  const buf = newPx();
  solidNoise(buf, 136, 136, 136, 22, 13);
  const rng = prng(131);
  const veins = [[2,3],[6,2],[11,5],[3,9],[9,11],[13,7],[7,13],[1,13],[5,6],[14,4]];
  for (const [sx, sy] of veins) {
    const r = 1 + Math.floor(rng() * 2);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (sx+dx >= 0 && sx+dx < S && sy+dy >= 0 && sy+dy < S && rng() > 0.3)
          px(buf, sx+dx, sy+dy, vary(24, 8, rng), vary(24, 8, rng), vary(24, 8, rng));
      }
    }
  }
  return buf;
};

// ── 13: iron_ore ─────────────────────────────────────────────────────────────
textures['iron_ore'] = () => {
  const buf = newPx();
  solidNoise(buf, 136, 136, 136, 22, 14);
  const rng = prng(141);
  const veins = [[3,2],[10,4],[5,10],[12,9],[7,6],[1,12],[8,2],[14,11]];
  for (const [sx, sy] of veins) {
    const r = 1 + Math.floor(rng() * 2);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (sx+dx >= 0 && sx+dx < S && sy+dy >= 0 && sy+dy < S && rng() > 0.25)
          px(buf, sx+dx, sy+dy, vary(200, 14, rng), vary(152, 14, rng), vary(102, 14, rng));
      }
    }
  }
  return buf;
};

// ── 14: snow_top ─────────────────────────────────────────────────────────────
textures['snow_top'] = () => {
  const buf = newPx();
  solidNoise(buf, 225, 232, 248, 12, 15);
  const rng = prng(151);
  for (let i = 0; i < 14; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    px(buf, bx, by, 255, 255, 255);
  }
  for (let i = 0; i < 5; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    px(buf, bx, by, 190, 200, 225);
  }
  return buf;
};

// ── 15: snow_side ────────────────────────────────────────────────────────────
textures['snow_side'] = () => {
  const buf = newPx();
  const rng = prng(16);
  // Grass body (rows 3-15 — narrow green strip under snow)
  for (let y = 3; y < S; y++)
    for (let x = 0; x < S; x++)
      px(buf, x, y, vary(66, 14, rng), vary(128, 14, rng), vary(36, 10, rng));
  // Snow cap (rows 0-2)
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < S; x++)
      px(buf, x, y, vary(225, 12, rng), vary(232, 12, rng), vary(248, 10, rng));
  // Snow drips
  const rng2 = prng(161);
  for (let x = 0; x < S; x++) {
    if (rng2() > 0.6) px(buf, x, 3, vary(220, 12, rng2), vary(228, 12, rng2), vary(244, 10, rng2));
  }
  return buf;
};

// ── 16: birch_top ────────────────────────────────────────────────────────────
textures['birch_top'] = () => rectPaint('#C8B870', [
  { x:0,  y:0,  w:16, h:1,  c:'#8A7845' }, { x:0,  y:15, w:16, h:1,  c:'#8A7845' },
  { x:0,  y:0,  w:1,  h:16, c:'#8A7845' }, { x:15, y:0,  w:1,  h:16, c:'#8A7845' },
  { x:3,  y:3,  w:10, h:1,  c:'#B0A060' }, { x:3,  y:12, w:10, h:1,  c:'#B0A060' },
  { x:3,  y:3,  w:1,  h:10, c:'#B0A060' }, { x:12, y:3,  w:1,  h:10, c:'#B0A060' },
  { x:5,  y:5,  w:6,  h:1,  c:'#9A8C52' }, { x:5,  y:10, w:6,  h:1,  c:'#9A8C52' },
  { x:5,  y:5,  w:1,  h:6,  c:'#9A8C52' }, { x:10, y:5,  w:1,  h:6,  c:'#9A8C52' },
  { x:7,  y:7,  w:2,  h:2,  c:'#7A6C3A' },
  { x:2,  y:2,  w:1,  h:1,  c:'#DDD090' }, { x:6,  y:6,  w:1,  h:1,  c:'#D8C880' },
]);

// ── 17: birch_side ───────────────────────────────────────────────────────────
textures['birch_side'] = () => rectPaint('#D4CCBA', [
  { x:0,  y:0,  w:1,  h:16, c:'#8A8474' }, { x:15, y:0, w:1, h:16, c:'#8A8474' },
  { x:0,  y:4,  w:16, h:1,  c:'#BEB8A8' }, { x:0,  y:9,  w:16, h:1, c:'#C8C2B0' },
  { x:0,  y:13, w:16, h:1,  c:'#BEB8A8' },
  // Birch marks
  { x:2,  y:2,  w:4, h:1, c:'#1A1A10' }, { x:8,  y:2,  w:3, h:1, c:'#1A1A10' },
  { x:5,  y:6,  w:5, h:1, c:'#1A1A10' }, { x:1,  y:7,  w:3, h:1, c:'#1A1A10' },
  { x:11, y:7,  w:3, h:1, c:'#1A1A10' }, { x:3,  y:11, w:4, h:1, c:'#1A1A10' },
  { x:9,  y:11, w:4, h:1, c:'#1A1A10' }, { x:6,  y:14, w:3, h:1, c:'#1A1A10' },
  // Highlights above marks
  { x:2,  y:1,  w:4, h:1, c:'#E4E0D0' }, { x:8,  y:1,  w:3, h:1, c:'#E4E0D0' },
  { x:5,  y:5,  w:5, h:1, c:'#E4E0D0' }, { x:3,  y:10, w:4, h:1, c:'#E4E0D0' },
  { x:0,  y:15, w:16, h:1, c:'#8A8474' },
]);

// ── 18: birch_leaves ─────────────────────────────────────────────────────────
textures['birch_leaves'] = () => {
  const buf = newPx();
  const rng = prng(18);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (rng() < 0.16) continue; // transparent gap
      const bright = rng() > 0.6;
      const base = bright ? [88, 168, 38] : [60, 126, 22];
      px(buf, x, y, vary(base[0], 12, rng), vary(base[1], 16, rng), vary(base[2], 8, rng));
    }
  }
  const rng2 = prng(181);
  for (let i = 0; i < 14; i++) {
    const bx = Math.floor(rng2() * S), by = Math.floor(rng2() * S);
    px(buf, bx, by, 116, 202, 50);
  }
  return buf;
};

// ── 19: spruce_top ───────────────────────────────────────────────────────────
textures['spruce_top'] = () => rectPaint('#6B4028', [
  { x:0,  y:0,  w:16, h:1,  c:'#3C2010' }, { x:0,  y:15, w:16, h:1, c:'#3C2010' },
  { x:0,  y:0,  w:1,  h:16, c:'#3C2010' }, { x:15, y:0,  w:1,  h:16, c:'#3C2010' },
  { x:2,  y:2,  w:12, h:1,  c:'#4E2C18' }, { x:2,  y:13, w:12, h:1,  c:'#4E2C18' },
  { x:2,  y:2,  w:1,  h:12, c:'#4E2C18' }, { x:13, y:2,  w:1,  h:12, c:'#4E2C18' },
  { x:4,  y:4,  w:8,  h:1,  c:'#7E5030' }, { x:4,  y:11, w:8,  h:1,  c:'#7E5030' },
  { x:4,  y:4,  w:1,  h:8,  c:'#7E5030' }, { x:11, y:4,  w:1,  h:8,  c:'#7E5030' },
  { x:6,  y:6,  w:4,  h:1,  c:'#3C2010' }, { x:6,  y:9,  w:4,  h:1,  c:'#3C2010' },
  { x:6,  y:6,  w:1,  h:4,  c:'#3C2010' }, { x:9,  y:6,  w:1,  h:4,  c:'#3C2010' },
  { x:7,  y:7,  w:2,  h:2,  c:'#2C1608' },
  { x:3,  y:3,  w:1,  h:1,  c:'#8A5A38' }, { x:5, y:5, w:1, h:1, c:'#9A6840' },
]);

// ── 20: spruce_side ──────────────────────────────────────────────────────────
textures['spruce_side'] = () => rectPaint('#5C3C1C', [
  { x:0,  y:0,  w:1,  h:16, c:'#2C1808' }, { x:15, y:0, w:1, h:16, c:'#2C1808' },
  { x:0,  y:15, w:16, h:1,  c:'#2C1808' },
  { x:1,  y:0,  w:2,  h:16, c:'#7A5028' }, { x:3,  y:0, w:1, h:16, c:'#3A2210' },
  { x:4,  y:0,  w:2,  h:16, c:'#7A5028' }, { x:6,  y:0, w:1, h:16, c:'#3A2210' },
  { x:7,  y:0,  w:2,  h:16, c:'#7A5028' }, { x:9,  y:0, w:1, h:16, c:'#3A2210' },
  { x:10, y:0,  w:2,  h:16, c:'#7A5028' }, { x:12, y:0, w:1, h:16, c:'#3A2210' },
  { x:13, y:0,  w:2,  h:16, c:'#7A5028' },
  { x:2,  y:1,  w:1,  h:2,  c:'#8C6030' }, { x:5,  y:3, w:1, h:2, c:'#8C6030' },
  { x:8,  y:5,  w:1,  h:2,  c:'#8C6030' }, { x:11, y:7, w:1, h:2, c:'#8C6030' },
  { x:2,  y:9,  w:1,  h:2,  c:'#8C6030' }, { x:5,  y:11,w:1, h:2, c:'#8C6030' },
  { x:8,  y:13, w:1,  h:2,  c:'#8C6030' },
]);

// ── 21: spruce_leaves ────────────────────────────────────────────────────────
textures['spruce_leaves'] = () => {
  const buf = newPx();
  const rng = prng(21);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (rng() < 0.06) continue; // sparse gaps
      const shade = rng() > 0.65 ? [44, 68, 24] : [28, 48, 14];
      px(buf, x, y, vary(shade[0], 8, rng), vary(shade[1], 10, rng), vary(shade[2], 6, rng));
    }
  }
  const rng2 = prng(211);
  for (let i = 0; i < 16; i++) {
    const bx = Math.floor(rng2() * S), by = Math.floor(rng2() * S);
    px(buf, bx, by, 62, 94, 32);
  }
  return buf;
};

// ── 22: podzol_top ───────────────────────────────────────────────────────────
textures['podzol_top'] = () => {
  const buf = newPx();
  solidNoise(buf, 74, 48, 24, 18, 22);
  const rng = prng(221);
  // Green moss/mycelium patches
  for (let i = 0; i < 20; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    const bright = rng() > 0.5;
    px(buf, bx, by, bright ? 74 : 56, bright ? 110 : 88, bright ? 30 : 20);
  }
  // Dark pits
  for (let i = 0; i < 8; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    px(buf, bx, by, 48, 28, 10);
  }
  return buf;
};

// ── 23: podzol_side ──────────────────────────────────────────────────────────
textures['podzol_side'] = () => {
  const buf = newPx();
  const rng = prng(23);
  // Dirt body
  for (let y = 2; y < S; y++)
    for (let x = 0; x < S; x++)
      px(buf, x, y, vary(122, 18, rng), vary(78, 18, rng), vary(40, 12, rng));
  // Dark podzol top strip
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < S; x++)
      px(buf, x, y, vary(72, 12, rng), vary(46, 12, rng), vary(22, 8, rng));
  // Green fringe on top row
  const rng2 = prng(231);
  for (let x = 0; x < S; x++) {
    if (rng2() > 0.6) px(buf, x, 0, vary(62, 12, rng2), vary(96, 12, rng2), vary(26, 8, rng2));
  }
  return buf;
};

// ── 24: cactus_top ───────────────────────────────────────────────────────────
textures['cactus_top'] = () => rectPaint('#3A7020', [
  { x:0,  y:0,  w:16, h:1,  c:'#284E14' }, { x:0,  y:15, w:16, h:1, c:'#284E14' },
  { x:0,  y:0,  w:1,  h:16, c:'#284E14' }, { x:15, y:0,  w:1,  h:16, c:'#284E14' },
  { x:2,  y:2,  w:12, h:12, c:'#4A8828' },
  { x:4,  y:4,  w:8,  h:1,  c:'#305A18' }, { x:4,  y:11, w:8, h:1, c:'#305A18' },
  { x:4,  y:4,  w:1,  h:8,  c:'#305A18' }, { x:11, y:4, w:1, h:8, c:'#305A18' },
  { x:5,  y:5,  w:6,  h:6,  c:'#3A7020' },
  { x:7,  y:7,  w:2,  h:2,  c:'#1E3C0C' },
  { x:3,  y:2,  w:2,  h:1,  c:'#5A9E30' },
]);

// ── 25: cactus_side ──────────────────────────────────────────────────────────
textures['cactus_side'] = () => rectPaint('#3A7020', [
  { x:0,  y:0, w:2,  h:16, c:'#284E14' }, { x:14, y:0, w:2, h:16, c:'#284E14' },
  { x:0,  y:15,w:16, h:1,  c:'#1A3008' },
  { x:4,  y:0, w:3,  h:16, c:'#4A8828' }, { x:9, y:0, w:3, h:16, c:'#4A8828' },
  { x:0,  y:3, w:1,  h:1,  c:'#1A3008' }, { x:15,y:3, w:1, h:1, c:'#1A3008' },
  { x:0,  y:8, w:1,  h:1,  c:'#1A3008' }, { x:15,y:8, w:1, h:1, c:'#1A3008' },
  { x:0,  y:12,w:1,  h:1,  c:'#1A3008' }, { x:15,y:12,w:1, h:1, c:'#1A3008' },
  { x:5,  y:2, w:1,  h:2,  c:'#5AAC30' }, { x:10,y:5, w:1, h:2, c:'#5AAC30' },
  { x:5,  y:9, w:1,  h:2,  c:'#5AAC30' }, { x:10,y:12,w:1, h:2, c:'#5AAC30' },
]);

// ── 26: red_sand ─────────────────────────────────────────────────────────────
textures['red_sand'] = () => {
  const buf = newPx();
  solidNoise(buf, 176, 92, 40, 16, 26);
  const rng = prng(261);
  for (let y = 2; y < S; y += 3) {
    for (let x = 0; x < S; x++) {
      if (rng() > 0.4) px(buf, x, y, 152, 72, 24);
    }
  }
  for (let i = 0; i < 10; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    px(buf, bx, by, 220, 122, 64);
  }
  return buf;
};

// ── 27: tall_grass (cross sprite) ────────────────────────────────────────────
textures['tall_grass'] = () => fromGrid(
`................
..M..........M..
..M.........MM..
...M........M...
...M.......M....
...MM......M....
....M.....M.....
....M....M......
....MM..MM......
.....MMMM.......
.....MM.M.......
......M.M.......
......M.M.......
......D.D.......
......D.D.......
......D.D.......`,
  { M: '#3CAA1E', D: '#267010', L: '#50C030' });

// ── 28: rose (cross sprite) ───────────────────────────────────────────────────
textures['rose'] = () => fromGrid(
`................
................
......rrr.......
.....rrrrr......
....rrr.rrr.....
....rr.Y.rr.....
....rrr.rrr.....
.....rrrrr......
......rrr.......
.......G........
.......G........
......GgG.......
.......G........
.......G........
.......G........
.......G........`,
  { r: '#CC2020', Y: '#FFDD30', G: '#2A8010', g: '#3CA018' });

// ── 29: dandelion (cross sprite) ──────────────────────────────────────────────
textures['dandelion'] = () => fromGrid(
`................
.......Y........
......YYY.......
.....YYYYY......
....YYYoYYY.....
....YYoooYY.....
....YYYoYYY.....
.....YYYYY......
......YYY.......
.......G........
.......G........
......GgG.......
.......G........
.......G........
.......G........
.......G........`,
  { Y: '#F0D020', o: '#D4A010', G: '#2A8010', g: '#3CA018' });

// ── 30: fern (cross sprite) ───────────────────────────────────────────────────
textures['fern'] = () => fromGrid(
`................
.......G........
......GGG.......
.....G.G.G......
....G..G..G.....
...G...G...G....
..G....G....G...
...G...G...G....
....G..G..G.....
.....G.G.G......
......G.G.......
.......G........
.......D........
.......D........
.......D........
.......D........`,
  { G: '#3EAA1A', D: '#267010' });

// ── 31: poppy (cross sprite) ──────────────────────────────────────────────────
textures['poppy'] = () => fromGrid(
`................
.......P........
......PPP.......
.....PPPPP......
....PPP.PPP.....
....PP.YY.PP....
....PPP.PPP.....
.....PPPPP......
......PPP.......
.......G........
.......G........
......GgG.......
.......G........
.......G........
.......G........
.......G........`,
  { P: '#CC1010', Y: '#FFD030', G: '#2A8010', g: '#3CA018' });

// ─── Write all textures ───────────────────────────────────────────────────────

fs.mkdirSync(OUT_DIR, { recursive: true });

let count = 0;
for (const [name, generate] of Object.entries(textures)) {
  const pixels = generate();
  fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), encodePNG(pixels));
  console.log(`  ✓  ${name}.png`);
  count++;
}

console.log(`\nGenerated ${count} textures → ${OUT_DIR}`);
