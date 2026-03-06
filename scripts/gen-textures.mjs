/**
 * Generates new block texture PNGs (16×16 RGBA) using a minimal PNG encoder.
 * Only generates files that don't already exist — safe to re-run.
 *
 * Usage: node scripts/gen-textures.mjs
 */

import zlib    from 'node:zlib';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path    from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR   = path.resolve(__dirname, '../public/assets/textures/blocks');
mkdirSync(OUT_DIR, { recursive: true });

// ─── Minimal PNG encoder ──────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? 0xEDB88320 ^ (c >>> 1) : (c >>> 1);
    t[i] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const t   = Buffer.from(type, 'ascii');
  const d   = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const len = Buffer.allocUnsafe(4); len.writeUInt32BE(d.length);
  const crc = Buffer.allocUnsafe(4); crc.writeUInt32BE(crc32(Buffer.concat([t, d])));
  return Buffer.concat([len, t, d, crc]);
}

function encodePNG(pixels /* Uint8Array RGBA, row-major */, w = 16, h = 16) {
  const sig  = Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  ihdr.fill(0, 10);

  // Filter byte 0 (None) + scanline data
  const raw = Buffer.allocUnsafe(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const d = y * (1 + w * 4) + 1 + x * 4;
      raw[d] = pixels[s]; raw[d+1] = pixels[s+1]; raw[d+2] = pixels[s+2]; raw[d+3] = pixels[s+3];
    }
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ─── Texture builder ──────────────────────────────────────────────────────────

/** Parse '#RRGGBB' or '#RRGGBBAA' → [r,g,b,a] */
function hex(s) {
  const v = parseInt(s.slice(1), 16);
  if (s.length === 7) return [(v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF, 0xFF];
  return [(v >> 24) & 0xFF, (v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF];
}

/**
 * Build a 16×16 RGBA texture.
 * @param {string} base - base fill color '#RRGGBB'
 * @param {Array}  rects - [{x,y,w,h,c:'#RRGGBB'}, ...]  (painted in order)
 * @param {Array}  pixels - optional individual pixels [{x,y,c:'#RRGGBB'}, ...]
 */
function tex(base, rects = [], pixels = []) {
  const buf = new Uint8Array(16 * 16 * 4);
  const [br,bg,bb,ba] = hex(base);
  for (let i = 0; i < 16*16; i++) {
    buf[i*4]=br; buf[i*4+1]=bg; buf[i*4+2]=bb; buf[i*4+3]=ba;
  }
  for (const { x, y, w, h, c } of rects) {
    const [r,g,b,a] = hex(c);
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) {
        const i = ((y+dy)*16 + (x+dx)) * 4;
        buf[i]=r; buf[i+1]=g; buf[i+2]=b; buf[i+3]=a;
      }
  }
  for (const { x, y, c } of pixels) {
    const [r,g,b,a] = hex(c);
    const i = (y*16 + x)*4;
    buf[i]=r; buf[i+1]=g; buf[i+2]=b; buf[i+3]=a;
  }
  return buf;
}

function save(name, pixels) {
  const out = path.join(OUT_DIR, `${name}.png`);
  if (existsSync(out)) { console.log(`  skip  ${name}.png (exists)`); return; }
  writeFileSync(out, encodePNG(pixels));
  console.log(`  wrote ${name}.png`);
}

// ─── New textures ─────────────────────────────────────────────────────────────

console.log('Generating new block textures...\n');

// ── Birch wood top (16) ───────────────────────────────────────────────────────
// Pale concentric rings on cream-yellow base
save('birch_top', tex('#C8B870', [
  // Outer ring strip
  { x: 0,  y: 0,  w: 16, h: 1,  c: '#B0A060' },
  { x: 0,  y: 15, w: 16, h: 1,  c: '#B0A060' },
  { x: 0,  y: 0,  w: 1,  h: 16, c: '#B0A060' },
  { x: 15, y: 0,  w: 1,  h: 16, c: '#B0A060' },
  // Bark border (dark)
  { x: 0,  y: 0,  w: 16, h: 1,  c: '#8A7845' },
  { x: 0,  y: 15, w: 16, h: 1,  c: '#8A7845' },
  { x: 0,  y: 0,  w: 1,  h: 16, c: '#8A7845' },
  { x: 15, y: 0,  w: 1,  h: 16, c: '#8A7845' },
  // Middle ring
  { x: 3,  y: 3,  w: 10, h: 1,  c: '#B0A060' },
  { x: 3,  y: 12, w: 10, h: 1,  c: '#B0A060' },
  { x: 3,  y: 3,  w: 1,  h: 10, c: '#B0A060' },
  { x: 12, y: 3,  w: 1,  h: 10, c: '#B0A060' },
  // Inner ring
  { x: 5,  y: 5,  w: 6,  h: 1,  c: '#9A8C52' },
  { x: 5,  y: 10, w: 6,  h: 1,  c: '#9A8C52' },
  { x: 5,  y: 5,  w: 1,  h: 6,  c: '#9A8C52' },
  { x: 10, y: 5,  w: 1,  h: 6,  c: '#9A8C52' },
  // Heart
  { x: 7,  y: 7,  w: 2,  h: 2,  c: '#7A6C3A' },
  // Highlights
  { x: 2,  y: 2,  w: 1,  h: 1,  c: '#DDD090' },
  { x: 6,  y: 6,  w: 1,  h: 1,  c: '#D8C880' },
]));

// ── Birch wood side (17) ──────────────────────────────────────────────────────
// Cream-white bark with distinctive horizontal black dashes
save('birch_side', tex('#D4CCBA', [
  // Subtle horizontal bands
  { x: 0, y: 4,  w: 16, h: 1, c: '#BEB8A8' },
  { x: 0, y: 9,  w: 16, h: 1, c: '#C8C2B0' },
  { x: 0, y: 13, w: 16, h: 1, c: '#BEB8A8' },
  // Dark edge columns
  { x: 0,  y: 0, w: 1, h: 16, c: '#8A8474' },
  { x: 15, y: 0, w: 1, h: 16, c: '#8A8474' },
  // Characteristic birch dashes (black horizontal marks)
  { x: 2,  y: 2,  w: 4, h: 1, c: '#1A1A10' },
  { x: 8,  y: 2,  w: 3, h: 1, c: '#1A1A10' },
  { x: 5,  y: 6,  w: 5, h: 1, c: '#1A1A10' },
  { x: 1,  y: 7,  w: 3, h: 1, c: '#1A1A10' },
  { x: 11, y: 7,  w: 3, h: 1, c: '#1A1A10' },
  { x: 3,  y: 11, w: 4, h: 1, c: '#1A1A10' },
  { x: 9,  y: 11, w: 4, h: 1, c: '#1A1A10' },
  { x: 6,  y: 14, w: 3, h: 1, c: '#1A1A10' },
  // Highlights above dashes
  { x: 2,  y: 1,  w: 4, h: 1, c: '#E4E0D0' },
  { x: 8,  y: 1,  w: 3, h: 1, c: '#E4E0D0' },
  { x: 5,  y: 5,  w: 5, h: 1, c: '#E4E0D0' },
  { x: 3,  y: 10, w: 4, h: 1, c: '#E4E0D0' },
  // Bottom edge shadow
  { x: 0, y: 15, w: 16, h: 1, c: '#8A8474' },
]));

// ── Birch leaves (18) ─────────────────────────────────────────────────────────
// Yellow-green, open like oak but lighter hue (dark voids = "gaps")
save('birch_leaves', tex('#12200A', [
  // Leaf clusters
  { x: 0,  y: 0,  w: 4,  h: 3,  c: '#4A9018' },
  { x: 5,  y: 0,  w: 2,  h: 2,  c: '#4A9018' },
  { x: 8,  y: 0,  w: 4,  h: 3,  c: '#4A9018' },
  { x: 13, y: 0,  w: 3,  h: 2,  c: '#4A9018' },
  { x: 0,  y: 3,  w: 3,  h: 3,  c: '#4A9018' },
  { x: 4,  y: 3,  w: 4,  h: 4,  c: '#4A9018' },
  { x: 9,  y: 4,  w: 3,  h: 3,  c: '#4A9018' },
  { x: 13, y: 3,  w: 3,  h: 3,  c: '#4A9018' },
  { x: 0,  y: 7,  w: 3,  h: 4,  c: '#4A9018' },
  { x: 4,  y: 8,  w: 3,  h: 3,  c: '#4A9018' },
  { x: 8,  y: 7,  w: 4,  h: 4,  c: '#4A9018' },
  { x: 13, y: 7,  w: 3,  h: 4,  c: '#4A9018' },
  { x: 0,  y: 12, w: 4,  h: 4,  c: '#4A9018' },
  { x: 5,  y: 12, w: 3,  h: 3,  c: '#4A9018' },
  { x: 9,  y: 11, w: 4,  h: 4,  c: '#4A9018' },
  { x: 14, y: 12, w: 2,  h: 4,  c: '#4A9018' },
  // Lighter surfaces
  { x: 1,  y: 0,  w: 2,  h: 1,  c: '#5CAC20' },
  { x: 9,  y: 0,  w: 3,  h: 1,  c: '#5CAC20' },
  { x: 0,  y: 4,  w: 1,  h: 1,  c: '#5CAC20' },
  { x: 5,  y: 3,  w: 2,  h: 2,  c: '#5CAC20' },
  { x: 10, y: 4,  w: 2,  h: 1,  c: '#5CAC20' },
  { x: 14, y: 3,  w: 2,  h: 2,  c: '#5CAC20' },
  { x: 1,  y: 8,  w: 2,  h: 2,  c: '#5CAC20' },
  { x: 9,  y: 8,  w: 3,  h: 1,  c: '#5CAC20' },
  { x: 1,  y: 12, w: 3,  h: 2,  c: '#5CAC20' },
  { x: 10, y: 12, w: 3,  h: 2,  c: '#5CAC20' },
  // Sunlit tips
  { x: 1,  y: 0,  w: 1,  h: 1,  c: '#72C830' },
  { x: 9,  y: 0,  w: 1,  h: 1,  c: '#72C830' },
  { x: 5,  y: 3,  w: 1,  h: 1,  c: '#72C830' },
  { x: 14, y: 3,  w: 1,  h: 1,  c: '#72C830' },
  { x: 0,  y: 7,  w: 1,  h: 1,  c: '#72C830' },
  { x: 1,  y: 12, w: 1,  h: 1,  c: '#72C830' },
  { x: 10, y: 11, w: 1,  h: 1,  c: '#72C830' },
]));

// ── Spruce wood top (19) ──────────────────────────────────────────────────────
// Dark reddish-brown, tight rings
save('spruce_top', tex('#6B4028', [
  // Dark bark border
  { x: 0,  y: 0,  w: 16, h: 1,  c: '#3C2010' },
  { x: 0,  y: 15, w: 16, h: 1,  c: '#3C2010' },
  { x: 0,  y: 0,  w: 1,  h: 16, c: '#3C2010' },
  { x: 15, y: 0,  w: 1,  h: 16, c: '#3C2010' },
  // Outer ring
  { x: 2,  y: 2,  w: 12, h: 1,  c: '#4E2C18' },
  { x: 2,  y: 13, w: 12, h: 1,  c: '#4E2C18' },
  { x: 2,  y: 2,  w: 1,  h: 12, c: '#4E2C18' },
  { x: 13, y: 2,  w: 1,  h: 12, c: '#4E2C18' },
  // Mid ring (lighter)
  { x: 4,  y: 4,  w: 8,  h: 1,  c: '#7E5030' },
  { x: 4,  y: 11, w: 8,  h: 1,  c: '#7E5030' },
  { x: 4,  y: 4,  w: 1,  h: 8,  c: '#7E5030' },
  { x: 11, y: 4,  w: 1,  h: 8,  c: '#7E5030' },
  // Inner ring (dark)
  { x: 6,  y: 6,  w: 4,  h: 1,  c: '#3C2010' },
  { x: 6,  y: 9,  w: 4,  h: 1,  c: '#3C2010' },
  { x: 6,  y: 6,  w: 1,  h: 4,  c: '#3C2010' },
  { x: 9,  y: 6,  w: 1,  h: 4,  c: '#3C2010' },
  // Pith
  { x: 7,  y: 7,  w: 2,  h: 2,  c: '#2C1608' },
  // Light grain highlights
  { x: 3,  y: 3,  w: 1,  h: 1,  c: '#8A5A38' },
  { x: 5,  y: 5,  w: 1,  h: 1,  c: '#9A6840' },
]));

// ── Spruce wood side (20) ─────────────────────────────────────────────────────
// Dark rough bark, vertical grain, no knot
save('spruce_side', tex('#5C3C1C', [
  // Very dark border columns
  { x: 0,  y: 0, w: 1, h: 16, c: '#2C1808' },
  { x: 15, y: 0, w: 1, h: 16, c: '#2C1808' },
  // Alternating dark grain columns
  { x: 1,  y: 0, w: 2, h: 16, c: '#7A5028' },
  { x: 3,  y: 0, w: 1, h: 16, c: '#3A2210' },
  { x: 4,  y: 0, w: 2, h: 16, c: '#7A5028' },
  { x: 6,  y: 0, w: 1, h: 16, c: '#3A2210' },
  { x: 7,  y: 0, w: 2, h: 16, c: '#7A5028' },
  { x: 9,  y: 0, w: 1, h: 16, c: '#3A2210' },
  { x: 10, y: 0, w: 2, h: 16, c: '#7A5028' },
  { x: 12, y: 0, w: 1, h: 16, c: '#3A2210' },
  { x: 13, y: 0, w: 2, h: 16, c: '#7A5028' },
  // Fine grain highlights
  { x: 2,  y: 1,  w: 1, h: 2, c: '#8C6030' },
  { x: 5,  y: 3,  w: 1, h: 2, c: '#8C6030' },
  { x: 8,  y: 0,  w: 1, h: 3, c: '#8C6030' },
  { x: 11, y: 2,  w: 1, h: 2, c: '#8C6030' },
  { x: 14, y: 5,  w: 1, h: 2, c: '#8C6030' },
  { x: 2,  y: 8,  w: 1, h: 2, c: '#8C6030' },
  { x: 5,  y: 6,  w: 1, h: 3, c: '#8C6030' },
  { x: 8,  y: 9,  w: 1, h: 2, c: '#8C6030' },
  { x: 11, y: 7,  w: 1, h: 2, c: '#8C6030' },
  { x: 14, y: 10, w: 1, h: 2, c: '#8C6030' },
  { x: 2,  y: 13, w: 1, h: 2, c: '#8C6030' },
  { x: 5,  y: 11, w: 1, h: 3, c: '#8C6030' },
  // Bottom shadow
  { x: 0, y: 15, w: 16, h: 1, c: '#2C1808' },
]));

// ── Spruce leaves (21) ───────────────────────────────────────────────────────
// Dark dense evergreen — nearly solid, very few gaps
save('spruce_leaves', tex('#0A1606', [
  // Near-solid dark base with sparse gaps — felt-like texture
  { x: 0,  y: 0,  w: 16, h: 16, c: '#263A14' },
  // Slightly lighter patches
  { x: 1,  y: 0,  w: 3,  h: 2,  c: '#304A1A' },
  { x: 6,  y: 1,  w: 4,  h: 2,  c: '#304A1A' },
  { x: 11, y: 0,  w: 3,  h: 3,  c: '#304A1A' },
  { x: 0,  y: 4,  w: 2,  h: 3,  c: '#304A1A' },
  { x: 4,  y: 4,  w: 4,  h: 3,  c: '#304A1A' },
  { x: 10, y: 3,  w: 3,  h: 3,  c: '#304A1A' },
  { x: 14, y: 4,  w: 2,  h: 3,  c: '#304A1A' },
  { x: 1,  y: 8,  w: 3,  h: 3,  c: '#304A1A' },
  { x: 6,  y: 7,  w: 3,  h: 4,  c: '#304A1A' },
  { x: 11, y: 8,  w: 3,  h: 3,  c: '#304A1A' },
  { x: 0,  y: 12, w: 3,  h: 3,  c: '#304A1A' },
  { x: 5,  y: 12, w: 4,  h: 3,  c: '#304A1A' },
  { x: 11, y: 12, w: 3,  h: 3,  c: '#304A1A' },
  // Small void gaps (dark)
  { x: 4,  y: 0,  w: 1,  h: 1,  c: '#0A1606' },
  { x: 10, y: 1,  w: 1,  h: 1,  c: '#0A1606' },
  { x: 3,  y: 3,  w: 1,  h: 1,  c: '#0A1606' },
  { x: 9,  y: 6,  w: 1,  h: 1,  c: '#0A1606' },
  { x: 5,  y: 10, w: 1,  h: 1,  c: '#0A1606' },
  { x: 14, y: 11, w: 1,  h: 1,  c: '#0A1606' },
  // Bright tips
  { x: 2,  y: 0,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 7,  y: 1,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 12, y: 0,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 0,  y: 4,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 5,  y: 4,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 11, y: 3,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 2,  y: 8,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 7,  y: 7,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 12, y: 8,  w: 1,  h: 1,  c: '#3E5C20' },
  { x: 1,  y: 12, w: 1,  h: 1,  c: '#3E5C20' },
  { x: 6,  y: 12, w: 1,  h: 1,  c: '#3E5C20' },
  { x: 12, y: 12, w: 1,  h: 1,  c: '#3E5C20' },
]));

// ── Podzol top (22) ───────────────────────────────────────────────────────────
// Dark humus with scattered mycelium-green patches — taiga forest floor
save('podzol_top', tex('#4A3018', [
  // Dark earth variation
  { x: 1,  y: 1,  w: 2, h: 1, c: '#382410' },
  { x: 5,  y: 0,  w: 1, h: 1, c: '#382410' },
  { x: 9,  y: 2,  w: 2, h: 1, c: '#382410' },
  { x: 13, y: 1,  w: 2, h: 1, c: '#382410' },
  { x: 0,  y: 5,  w: 2, h: 1, c: '#382410' },
  { x: 7,  y: 4,  w: 1, h: 2, c: '#382410' },
  { x: 12, y: 5,  w: 3, h: 1, c: '#382410' },
  { x: 3,  y: 8,  w: 2, h: 1, c: '#382410' },
  { x: 10, y: 9,  w: 2, h: 1, c: '#382410' },
  { x: 1,  y: 12, w: 1, h: 2, c: '#382410' },
  { x: 6,  y: 11, w: 2, h: 1, c: '#382410' },
  { x: 13, y: 13, w: 2, h: 1, c: '#382410' },
  // Lighter earth
  { x: 3,  y: 0,  w: 1, h: 1, c: '#604028' },
  { x: 7,  y: 1,  w: 2, h: 1, c: '#604028' },
  { x: 11, y: 0,  w: 1, h: 1, c: '#604028' },
  { x: 0,  y: 3,  w: 2, h: 1, c: '#604028' },
  { x: 4,  y: 6,  w: 2, h: 1, c: '#604028' },
  { x: 14, y: 3,  w: 2, h: 1, c: '#604028' },
  { x: 0,  y: 9,  w: 1, h: 2, c: '#604028' },
  { x: 8,  y: 7,  w: 1, h: 1, c: '#604028' },
  { x: 5,  y: 13, w: 2, h: 1, c: '#604028' },
  { x: 11, y: 14, w: 2, h: 1, c: '#604028' },
  // Green patches (mycelium/moss)
  { x: 2,  y: 0,  w: 1, h: 1, c: '#3A5A1A' },
  { x: 8,  y: 0,  w: 1, h: 1, c: '#3A5A1A' },
  { x: 15, y: 0,  w: 1, h: 1, c: '#3A5A1A' },
  { x: 0,  y: 2,  w: 1, h: 1, c: '#3A5A1A' },
  { x: 5,  y: 3,  w: 2, h: 1, c: '#3A5A1A' },
  { x: 11, y: 3,  w: 1, h: 1, c: '#3A5A1A' },
  { x: 3,  y: 6,  w: 1, h: 1, c: '#3A5A1A' },
  { x: 9,  y: 5,  w: 1, h: 1, c: '#3A5A1A' },
  { x: 14, y: 6,  w: 1, h: 1, c: '#3A5A1A' },
  { x: 1,  y: 9,  w: 1, h: 1, c: '#4A7020' },
  { x: 6,  y: 8,  w: 1, h: 1, c: '#4A7020' },
  { x: 12, y: 7,  w: 1, h: 1, c: '#4A7020' },
  { x: 4,  y: 11, w: 1, h: 1, c: '#4A7020' },
  { x: 9,  y: 12, w: 1, h: 1, c: '#4A7020' },
  { x: 15, y: 10, w: 1, h: 1, c: '#4A7020' },
  { x: 0,  y: 14, w: 1, h: 1, c: '#4A7020' },
  { x: 7,  y: 15, w: 1, h: 1, c: '#4A7020' },
  { x: 14, y: 15, w: 1, h: 1, c: '#3A5A1A' },
]));

// ── Podzol side (23) ─────────────────────────────────────────────────────────
// Top strip of dark earth/green, rest is brown dirt-like
save('podzol_side', tex('#7A5230', [
  // Top 2px — dark humus edge
  { x: 0, y: 0, w: 16, h: 2, c: '#4A3018' },
  // Subtle green fringe at very top
  { x: 1,  y: 0, w: 1,  h: 1, c: '#3A5A1A' },
  { x: 5,  y: 0, w: 1,  h: 1, c: '#3A5A1A' },
  { x: 10, y: 0, w: 1,  h: 1, c: '#4A7020' },
  { x: 14, y: 0, w: 1,  h: 1, c: '#3A5A1A' },
  // Dirt body variations (similar to vanilla dirt)
  { x: 2,  y: 3,  w: 2, h: 1, c: '#6A4428' },
  { x: 6,  y: 5,  w: 1, h: 1, c: '#6A4428' },
  { x: 10, y: 4,  w: 2, h: 1, c: '#6A4428' },
  { x: 0,  y: 7,  w: 1, h: 1, c: '#6A4428' },
  { x: 4,  y: 8,  w: 2, h: 1, c: '#6A4428' },
  { x: 13, y: 8,  w: 2, h: 1, c: '#6A4428' },
  { x: 1,  y: 10, w: 1, h: 1, c: '#6A4428' },
  { x: 8,  y: 11, w: 2, h: 1, c: '#6A4428' },
  { x: 3,  y: 14, w: 1, h: 1, c: '#6A4428' },
  { x: 11, y: 13, w: 2, h: 1, c: '#6A4428' },
  { x: 5,  y: 2,  w: 1, h: 1, c: '#8A6240' },
  { x: 9,  y: 3,  w: 1, h: 1, c: '#8A6240' },
  { x: 14, y: 6,  w: 1, h: 1, c: '#8A6240' },
  { x: 7,  y: 9,  w: 1, h: 1, c: '#8A6240' },
  { x: 2,  y: 12, w: 1, h: 1, c: '#8A6240' },
  { x: 12, y: 15, w: 1, h: 1, c: '#8A6240' },
  // Bottom edge shadow
  { x: 0, y: 15, w: 16, h: 1, c: '#5A3820' },
]));

// ── Cactus top (24) ───────────────────────────────────────────────────────────
// Green with ring and central dot
save('cactus_top', tex('#3A7020', [
  // Outer rim (dark)
  { x: 0,  y: 0,  w: 16, h: 1,  c: '#284E14' },
  { x: 0,  y: 15, w: 16, h: 1,  c: '#284E14' },
  { x: 0,  y: 0,  w: 1,  h: 16, c: '#284E14' },
  { x: 15, y: 0,  w: 1,  h: 16, c: '#284E14' },
  // Inner lighter band
  { x: 2,  y: 2,  w: 12, h: 12, c: '#4A8828' },
  // Inner ring dark
  { x: 4,  y: 4,  w: 8,  h: 1,  c: '#305A18' },
  { x: 4,  y: 11, w: 8,  h: 1,  c: '#305A18' },
  { x: 4,  y: 4,  w: 1,  h: 8,  c: '#305A18' },
  { x: 11, y: 4,  w: 1,  h: 8,  c: '#305A18' },
  // Center fill
  { x: 5,  y: 5,  w: 6,  h: 6,  c: '#3A7020' },
  // Central dot
  { x: 7,  y: 7,  w: 2,  h: 2,  c: '#1E3C0C' },
  // Highlights
  { x: 3,  y: 2,  w: 2,  h: 1,  c: '#5A9E30' },
  { x: 6,  y: 5,  w: 1,  h: 1,  c: '#5A9E30' },
]));

// ── Cactus side (25) ──────────────────────────────────────────────────────────
// Green with vertical dark stripes and spine nubs
save('cactus_side', tex('#3A7020', [
  // Dark edges (cactus sides have a thick border)
  { x: 0,  y: 0, w: 2, h: 16, c: '#284E14' },
  { x: 14, y: 0, w: 2, h: 16, c: '#284E14' },
  // Vertical lighter stripe in centre
  { x: 4,  y: 0, w: 3, h: 16, c: '#4A8828' },
  { x: 9,  y: 0, w: 3, h: 16, c: '#4A8828' },
  // Spine nubs (tiny dark bumps at regular intervals on the edges)
  { x: 0,  y: 3,  w: 1, h: 1, c: '#1A3008' },
  { x: 15, y: 3,  w: 1, h: 1, c: '#1A3008' },
  { x: 0,  y: 7,  w: 1, h: 1, c: '#1A3008' },
  { x: 15, y: 7,  w: 1, h: 1, c: '#1A3008' },
  { x: 0,  y: 11, w: 1, h: 1, c: '#1A3008' },
  { x: 15, y: 11, w: 1, h: 1, c: '#1A3008' },
  // Highlight sheen on lighter stripes
  { x: 5,  y: 1,  w: 1, h: 2, c: '#5AAC30' },
  { x: 10, y: 4,  w: 1, h: 2, c: '#5AAC30' },
  { x: 5,  y: 8,  w: 1, h: 2, c: '#5AAC30' },
  { x: 10, y: 11, w: 1, h: 2, c: '#5AAC30' },
  // Bottom edge shadow
  { x: 0, y: 15, w: 16, h: 1, c: '#1A3008' },
]));

// ── Red sand (26) ─────────────────────────────────────────────────────────────
// Mesa biome — reddish-orange sand, same noise pattern as vanilla sand
save('red_sand', tex('#B05C28', [
  // Light highlights
  { x: 1,  y: 0,  w: 2, h: 1, c: '#C86C30' },
  { x: 6,  y: 0,  w: 1, h: 1, c: '#C86C30' },
  { x: 10, y: 1,  w: 2, h: 1, c: '#C86C30' },
  { x: 14, y: 0,  w: 1, h: 1, c: '#C86C30' },
  { x: 0,  y: 3,  w: 1, h: 1, c: '#C86C30' },
  { x: 4,  y: 2,  w: 1, h: 1, c: '#C86C30' },
  { x: 8,  y: 4,  w: 2, h: 1, c: '#C86C30' },
  { x: 13, y: 3,  w: 2, h: 1, c: '#C86C30' },
  { x: 2,  y: 6,  w: 1, h: 1, c: '#C86C30' },
  { x: 7,  y: 5,  w: 1, h: 1, c: '#C86C30' },
  { x: 11, y: 6,  w: 1, h: 1, c: '#C86C30' },
  { x: 15, y: 5,  w: 1, h: 1, c: '#C86C30' },
  { x: 0,  y: 8,  w: 2, h: 1, c: '#C86C30' },
  { x: 5,  y: 7,  w: 1, h: 1, c: '#C86C30' },
  { x: 9,  y: 8,  w: 1, h: 1, c: '#C86C30' },
  { x: 14, y: 8,  w: 1, h: 1, c: '#C86C30' },
  { x: 3,  y: 10, w: 2, h: 1, c: '#C86C30' },
  { x: 8,  y: 10, w: 1, h: 1, c: '#C86C30' },
  { x: 12, y: 11, w: 1, h: 1, c: '#C86C30' },
  { x: 1,  y: 12, w: 1, h: 1, c: '#C86C30' },
  { x: 6,  y: 12, w: 2, h: 1, c: '#C86C30' },
  { x: 11, y: 13, w: 1, h: 1, c: '#C86C30' },
  { x: 0,  y: 14, w: 1, h: 1, c: '#C86C30' },
  { x: 4,  y: 14, w: 1, h: 1, c: '#C86C30' },
  { x: 9,  y: 15, w: 2, h: 1, c: '#C86C30' },
  { x: 14, y: 14, w: 1, h: 1, c: '#C86C30' },
  // Bright highlights
  { x: 2,  y: 0,  w: 1, h: 1, c: '#DC8040' },
  { x: 11, y: 1,  w: 1, h: 1, c: '#DC8040' },
  { x: 4,  y: 3,  w: 1, h: 1, c: '#DC8040' },
  { x: 9,  y: 4,  w: 1, h: 1, c: '#DC8040' },
  { x: 15, y: 6,  w: 1, h: 1, c: '#DC8040' },
  { x: 6,  y: 8,  w: 1, h: 1, c: '#DC8040' },
  { x: 0,  y: 11, w: 1, h: 1, c: '#DC8040' },
  { x: 13, y: 12, w: 1, h: 1, c: '#DC8040' },
  { x: 5,  y: 15, w: 1, h: 1, c: '#DC8040' },
  // Dark pits
  { x: 0,  y: 1,  w: 1, h: 1, c: '#883C18' },
  { x: 5,  y: 0,  w: 1, h: 1, c: '#883C18' },
  { x: 12, y: 2,  w: 1, h: 1, c: '#883C18' },
  { x: 3,  y: 5,  w: 1, h: 1, c: '#883C18' },
  { x: 15, y: 4,  w: 1, h: 1, c: '#883C18' },
  { x: 6,  y: 7,  w: 1, h: 1, c: '#883C18' },
  { x: 1,  y: 9,  w: 1, h: 1, c: '#883C18' },
  { x: 10, y: 9,  w: 1, h: 1, c: '#883C18' },
  { x: 4,  y: 12, w: 1, h: 1, c: '#883C18' },
  { x: 15, y: 11, w: 1, h: 1, c: '#883C18' },
  { x: 7,  y: 14, w: 1, h: 1, c: '#883C18' },
  { x: 2,  y: 15, w: 1, h: 1, c: '#883C18' },
]));

// ── Oak planks (32) ───────────────────────────────────────────────────────────
// Horizontal plank boards with subtle grain and edge shadows
save('oak_planks', tex('#C89A56', [
  // Plank dividers (dark horizontal lines)
  { x: 0, y: 3,  w: 16, h: 1, c: '#8A6030' },
  { x: 0, y: 7,  w: 16, h: 1, c: '#8A6030' },
  { x: 0, y: 11, w: 16, h: 1, c: '#8A6030' },
  // Subtle vertical grain within each plank
  { x: 2,  y: 0,  w: 1, h: 3,  c: '#B88840' },
  { x: 6,  y: 0,  w: 1, h: 3,  c: '#D4A85E' },
  { x: 11, y: 0,  w: 1, h: 3,  c: '#B88840' },
  { x: 4,  y: 4,  w: 1, h: 3,  c: '#D4A85E' },
  { x: 9,  y: 4,  w: 1, h: 3,  c: '#B88840' },
  { x: 14, y: 4,  w: 1, h: 3,  c: '#D4A85E' },
  { x: 1,  y: 8,  w: 1, h: 3,  c: '#B88840' },
  { x: 7,  y: 8,  w: 1, h: 3,  c: '#D4A85E' },
  { x: 12, y: 8,  w: 1, h: 3,  c: '#B88840' },
  { x: 3,  y: 12, w: 1, h: 4,  c: '#D4A85E' },
  { x: 8,  y: 12, w: 1, h: 4,  c: '#B88840' },
  { x: 13, y: 12, w: 1, h: 4,  c: '#D4A85E' },
  // Highlight above each divider
  { x: 0, y: 4,  w: 16, h: 1, c: '#DEB870' },
  { x: 0, y: 8,  w: 16, h: 1, c: '#DEB870' },
  { x: 0, y: 12, w: 16, h: 1, c: '#DEB870' },
  // Edge shadow
  { x: 0,  y: 0, w: 1, h: 16, c: '#8A6030' },
  { x: 15, y: 0, w: 1, h: 16, c: '#8A6030' },
  { x: 0,  y: 15, w: 16, h: 1, c: '#8A6030' },
]));

// ── Glass (33) ────────────────────────────────────────────────────────────────
// Light cyan-blue with only the border opaque; centre is nearly transparent
save('glass', tex('#00000000', [
  // Outer frame (fully opaque)
  { x: 0,  y: 0,  w: 16, h: 1,  c: '#B0D8E0FF' },
  { x: 0,  y: 15, w: 16, h: 1,  c: '#88B8C8FF' },
  { x: 0,  y: 1,  w: 1,  h: 14, c: '#B0D8E0FF' },
  { x: 15, y: 1,  w: 1,  h: 14, c: '#88B8C8FF' },
  // Inner frame (slightly transparent)
  { x: 1,  y: 1,  w: 14, h: 1,  c: '#A0C8D880' },
  { x: 1,  y: 14, w: 14, h: 1,  c: '#80B0C080' },
  { x: 1,  y: 2,  w: 1,  h: 12, c: '#A0C8D880' },
  { x: 14, y: 2,  w: 1,  h: 12, c: '#80B0C080' },
  // Corner glints
  { x: 1,  y: 1,  w: 2, h: 2, c: '#D8F0F8FF' },
  { x: 13, y: 1,  w: 2, h: 2, c: '#C0E0ECFF' },
  // Faint diagonal highlight across the pane
  { x: 4,  y: 3,  w: 1, h: 1, c: '#C0E8F040' },
  { x: 6,  y: 5,  w: 1, h: 1, c: '#C0E8F040' },
  { x: 8,  y: 7,  w: 1, h: 1, c: '#C0E8F040' },
  { x: 10, y: 9,  w: 1, h: 1, c: '#C0E8F040' },
]));

// ── Sandstone (34) ────────────────────────────────────────────────────────────
// Tan / sandy beige with subtle horizontal banding
save('sandstone', tex('#D6C46A', [
  // Top/bottom edge shadow
  { x: 0, y: 0,  w: 16, h: 1, c: '#A89840' },
  { x: 0, y: 15, w: 16, h: 1, c: '#A89840' },
  // Subtle horizontal bands
  { x: 0, y: 4,  w: 16, h: 1, c: '#C8B85E' },
  { x: 0, y: 8,  w: 16, h: 1, c: '#BCA85A' },
  { x: 0, y: 12, w: 16, h: 1, c: '#C8B85E' },
  // Noisy highlights
  { x: 2,  y: 1,  w: 2, h: 1, c: '#E8D880' },
  { x: 7,  y: 2,  w: 1, h: 1, c: '#E8D880' },
  { x: 12, y: 1,  w: 2, h: 1, c: '#E8D880' },
  { x: 4,  y: 5,  w: 1, h: 1, c: '#E8D880' },
  { x: 10, y: 6,  w: 2, h: 1, c: '#E8D880' },
  { x: 1,  y: 9,  w: 2, h: 1, c: '#E8D880' },
  { x: 8,  y: 10, w: 1, h: 1, c: '#E8D880' },
  { x: 13, y: 9,  w: 2, h: 1, c: '#E8D880' },
  { x: 3,  y: 13, w: 2, h: 1, c: '#E8D880' },
  { x: 9,  y: 14, w: 1, h: 1, c: '#E8D880' },
  // Dark pits
  { x: 5,  y: 1,  w: 1, h: 1, c: '#A89840' },
  { x: 14, y: 3,  w: 1, h: 1, c: '#A89840' },
  { x: 2,  y: 7,  w: 1, h: 1, c: '#A89840' },
  { x: 11, y: 5,  w: 1, h: 1, c: '#A89840' },
  { x: 6,  y: 11, w: 1, h: 1, c: '#A89840' },
  { x: 15, y: 13, w: 1, h: 1, c: '#A89840' },
  // Side edges
  { x: 0,  y: 0, w: 1, h: 16, c: '#BCA85A' },
  { x: 15, y: 0, w: 1, h: 16, c: '#A89840' },
]));

// ── Stone bricks (35) ────────────────────────────────────────────────────────
// Classic Minecraft stone brick pattern: offset rows of 8×4 bricks
save('stone_bricks', tex('#848484', [
  // Mortar lines (horizontal, full width)
  { x: 0, y: 0,  w: 16, h: 1, c: '#585858' },
  { x: 0, y: 5,  w: 16, h: 1, c: '#585858' },
  { x: 0, y: 10, w: 16, h: 1, c: '#585858' },
  { x: 0, y: 15, w: 16, h: 1, c: '#585858' },
  // Vertical mortar lines — row 1 (bricks at x=0..7, 8..15)
  { x: 8,  y: 1, w: 1, h: 4, c: '#585858' },
  // Vertical mortar lines — row 2 (offset: bricks at x=-4..3, 4..11, 12..15)
  { x: 4,  y: 6, w: 1, h: 4, c: '#585858' },
  { x: 12, y: 6, w: 1, h: 4, c: '#585858' },
  // Vertical mortar lines — row 3 (same as row 1)
  { x: 8,  y: 11, w: 1, h: 4, c: '#585858' },
  // Brick surface noise — row 1 left brick
  { x: 2,  y: 2, w: 2, h: 1, c: '#909090' },
  { x: 5,  y: 3, w: 1, h: 1, c: '#707070' },
  // row 1 right brick
  { x: 10, y: 2, w: 2, h: 1, c: '#909090' },
  { x: 14, y: 3, w: 1, h: 1, c: '#707070' },
  // row 2 bricks
  { x: 1,  y: 7, w: 1, h: 1, c: '#909090' },
  { x: 6,  y: 8, w: 2, h: 1, c: '#707070' },
  { x: 9,  y: 7, w: 1, h: 1, c: '#909090' },
  { x: 14, y: 8, w: 1, h: 1, c: '#909090' },
  // row 3 bricks
  { x: 3,  y: 12, w: 2, h: 1, c: '#909090' },
  { x: 6,  y: 13, w: 1, h: 1, c: '#707070' },
  { x: 11, y: 12, w: 2, h: 1, c: '#909090' },
]));

// ── Crafting table top (36) ──────────────────────────────────────────────────
save('crafting_table_top', tex('#C89A56', [
  // Plank background (same as oak_planks)
  { x: 0, y: 5,  w: 16, h: 1, c: '#8A6030' },
  { x: 0, y: 10, w: 16, h: 1, c: '#8A6030' },
  // Crafting grid lines (dark)
  { x: 3,  y: 1, w: 1, h: 14, c: '#5A3A18' },
  { x: 8,  y: 1, w: 1, h: 14, c: '#5A3A18' },
  { x: 13, y: 1, w: 1, h: 14, c: '#5A3A18' },
  { x: 1,  y: 3, w: 14, h: 1, c: '#5A3A18' },
  { x: 1,  y: 8, w: 14, h: 1, c: '#5A3A18' },
  { x: 1,  y: 13, w: 14, h: 1, c: '#5A3A18' },
  // Cell fills
  { x: 4,  y: 4,  w: 4, h: 4, c: '#D4AA68' },
  { x: 9,  y: 4,  w: 4, h: 4, c: '#D4AA68' },
  { x: 4,  y: 9,  w: 4, h: 4, c: '#D4AA68' },
  { x: 9,  y: 9,  w: 4, h: 4, c: '#D4AA68' },
]));

// ── Crafting table side (37) ──────────────────────────────────────────────────
save('crafting_table_side', tex('#C89A56', [
  // Plank lines
  { x: 0, y: 4,  w: 16, h: 1, c: '#8A6030' },
  { x: 0, y: 9,  w: 16, h: 1, c: '#8A6030' },
  { x: 0, y: 14, w: 16, h: 1, c: '#8A6030' },
  // Vertical grain
  { x: 3,  y: 0, w: 1, h: 16, c: '#B88840' },
  { x: 8,  y: 0, w: 1, h: 16, c: '#B88840' },
  { x: 13, y: 0, w: 1, h: 16, c: '#B88840' },
  // Highlight strips
  { x: 0, y: 5,  w: 16, h: 1, c: '#DEB870' },
  { x: 0, y: 10, w: 16, h: 1, c: '#DEB870' },
  { x: 0, y: 15, w: 16, h: 1, c: '#DEB870' },
  // Edge shadows
  { x: 0,  y: 0, w: 1, h: 16, c: '#8A6030' },
  { x: 15, y: 0, w: 1, h: 16, c: '#6A4820' },
]));

// ── Stick (item icon) ─────────────────────────────────────────────────────────
save('stick', tex('#00000000', [
  { x: 7,  y: 0,  w: 3, h: 16, c: '#8B5A2B' },
  { x: 7,  y: 0,  w: 1, h: 16, c: '#C8903A' },
  { x: 9,  y: 2,  w: 1, h: 12, c: '#5A3018' },
]));

// ── Wooden pickaxe ────────────────────────────────────────────────────────────
save('wooden_pickaxe', tex('#00000000', [
  // Handle
  { x: 8, y: 7,  w: 2, h: 9, c: '#8B5A2B' },
  { x: 8, y: 7,  w: 1, h: 8, c: '#C8903A' },
  // Head (horizontal)
  { x: 2, y: 3,  w: 12, h: 3, c: '#C89A56' },
  { x: 2, y: 3,  w: 12, h: 1, c: '#E0B870' },
  { x: 2, y: 5,  w: 12, h: 1, c: '#8A6030' },
  // Tip left
  { x: 1, y: 2,  w: 2,  h: 2, c: '#C89A56' },
  // Tip right
  { x: 13, y: 2, w: 2,  h: 2, c: '#C89A56' },
]));

// ── Wooden axe ────────────────────────────────────────────────────────────────
save('wooden_axe', tex('#00000000', [
  { x: 8, y: 8,  w: 2, h: 8,  c: '#8B5A2B' },
  { x: 8, y: 8,  w: 1, h: 8,  c: '#C8903A' },
  // Axe head
  { x: 4, y: 1,  w: 8, h: 8,  c: '#C89A56' },
  { x: 4, y: 1,  w: 8, h: 1,  c: '#E0B870' },
  { x: 4, y: 8,  w: 8, h: 1,  c: '#8A6030' },
  { x: 4, y: 1,  w: 1, h: 8,  c: '#8A6030' },
  { x: 11, y: 1, w: 1, h: 8,  c: '#8A6030' },
]));

// ── Wooden sword ─────────────────────────────────────────────────────────────
save('wooden_sword', tex('#00000000', [
  // Handle
  { x: 7, y: 11, w: 2, h: 5, c: '#8B5A2B' },
  // Guard
  { x: 5, y: 9,  w: 6, h: 2, c: '#C89A56' },
  // Blade
  { x: 7, y: 1,  w: 2, h: 8, c: '#C89A56' },
  { x: 7, y: 1,  w: 1, h: 8, c: '#E0B870' },
  // Tip
  { x: 8, y: 0,  w: 1, h: 1, c: '#C89A56' },
]));

// ── Stone pickaxe ─────────────────────────────────────────────────────────────
save('stone_pickaxe', tex('#00000000', [
  { x: 8, y: 7,  w: 2, h: 9, c: '#8B5A2B' },
  { x: 8, y: 7,  w: 1, h: 8, c: '#C8903A' },
  { x: 2, y: 3,  w: 12, h: 3, c: '#888888' },
  { x: 2, y: 3,  w: 12, h: 1, c: '#AAAAAA' },
  { x: 2, y: 5,  w: 12, h: 1, c: '#606060' },
  { x: 1, y: 2,  w: 2,  h: 2, c: '#888888' },
  { x: 13, y: 2, w: 2,  h: 2, c: '#888888' },
]));

// ── Stone axe ─────────────────────────────────────────────────────────────────
save('stone_axe', tex('#00000000', [
  { x: 8, y: 8,  w: 2, h: 8,  c: '#8B5A2B' },
  { x: 8, y: 8,  w: 1, h: 8,  c: '#C8903A' },
  { x: 4, y: 1,  w: 8, h: 8,  c: '#888888' },
  { x: 4, y: 1,  w: 8, h: 1,  c: '#AAAAAA' },
  { x: 4, y: 8,  w: 8, h: 1,  c: '#606060' },
  { x: 4, y: 1,  w: 1, h: 8,  c: '#606060' },
  { x: 11, y: 1, w: 1, h: 8,  c: '#606060' },
]));

// ── Stone sword ───────────────────────────────────────────────────────────────
save('stone_sword', tex('#00000000', [
  { x: 7, y: 11, w: 2, h: 5, c: '#8B5A2B' },
  { x: 5, y: 9,  w: 6, h: 2, c: '#888888' },
  { x: 7, y: 1,  w: 2, h: 8, c: '#888888' },
  { x: 7, y: 1,  w: 1, h: 8, c: '#BBBBBB' },
  { x: 8, y: 0,  w: 1, h: 1, c: '#888888' },
]));

console.log('\nDone.');
