#!/usr/bin/env node
/**
 * generate-textures.js
 *
 * Generates 16×16 pixel-art PNG block textures for TomCraft.
 * Zero external dependencies — uses only Node built-ins (zlib, fs, path).
 *
 * Output: public/assets/textures/blocks/<name>.png
 *
 * PNG format used: RGBA 8-bit (colour type 6), no interlacing.
 * Each row is filtered with filter byte 0x00 (None) for simplicity.
 */

import zlib from 'zlib';
import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const OUT_DIR = path.join(__dirname, '..', 'public', 'assets', 'textures', 'blocks');
const SIZE    = 16; // tile size in pixels

// ─── CRC32 ────────────────────────────────────────────────────────────────────

const crcTable = (() => {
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
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ─── PNG encoder ──────────────────────────────────────────────────────────────

/**
 * @param {Uint8Array} pixels  RGBA pixels, row-major, SIZE×SIZE
 * @returns {Buffer} PNG file bytes
 */
function encodePNG(pixels) {
  const W = SIZE, H = SIZE;

  // Filter byte 0 (None) prepended to every scanline.
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0; // filter byte
    for (let x = 0; x < W; x++) {
      const src = (y * W + x) * 4;
      const dst = y * (1 + W * 4) + 1 + x * 4;
      raw[dst]     = pixels[src];
      raw[dst + 1] = pixels[src + 1];
      raw[dst + 2] = pixels[src + 2];
      raw[dst + 3] = pixels[src + 3];
    }
  }

  const idat = zlib.deflateSync(raw, { level: 9 });

  function chunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const len     = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crcBuf  = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8]  = 8;  // bit depth
  ihdr[9]  = 6;  // colour type: RGBA
  ihdr[10] = 0;  // compression
  ihdr[11] = 0;  // filter
  ihdr[12] = 0;  // interlace

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), // PNG signature
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ─── Seeded PRNG (mulberry32) ─────────────────────────────────────────────────

function makePRNG(seed) {
  let s = seed >>> 0;
  return () => {
    s  += 0x6d2b79f5;
    let t = s;
    t   = Math.imul(t ^ (t >>> 15), t | 1);
    t  ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Pixel helpers ────────────────────────────────────────────────────────────

/** Create an RGBA Uint8Array SIZE×SIZE initialised to transparent black. */
function newPixels() { return new Uint8Array(SIZE * SIZE * 4); }

/** Set pixel (x, y) to [r, g, b, a] each 0–255. */
function setPixel(px, x, y, r, g, b, a = 255) {
  const i = (y * SIZE + x) * 4;
  px[i] = r; px[i+1] = g; px[i+2] = b; px[i+3] = a;
}

/** Vary a colour channel by ±range using rng. */
function vary(v, range, rng) {
  return Math.max(0, Math.min(255, Math.round(v + (rng() - 0.5) * 2 * range)));
}

/**
 * Fill all pixels with a solid colour, then add per-pixel noise.
 * @param {number[]} base  [r, g, b]
 * @param {number}   noise  ± variation per channel
 */
function solidNoise(px, base, noise, seed) {
  const rng = makePRNG(seed);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      setPixel(px, x, y, vary(base[0], noise, rng), vary(base[1], noise, rng), vary(base[2], noise, rng));
}

// ─── Texture definitions ──────────────────────────────────────────────────────

const textures = {};

// ── grass_top ─────────────────────────────────────────────────────────────────
textures['grass_top'] = () => {
  const px = newPixels();
  const rng = makePRNG(1);
  const blades = [
    [59, 120, 30],   // dark green
    [74, 145, 42],   // mid green
    [90, 160, 50],   // light green
    [55, 105, 25],   // deep green
  ];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const c = blades[Math.floor(rng() * blades.length)];
      setPixel(px, x, y, vary(c[0], 12, rng), vary(c[1], 12, rng), vary(c[2], 8, rng));
    }
  }
  // Sparse lighter flecks
  for (let i = 0; i < 12; i++) {
    const x = Math.floor(rng() * SIZE), y = Math.floor(rng() * SIZE);
    setPixel(px, x, y, 120, 185, 70);
  }
  return px;
};

// ── grass_side ────────────────────────────────────────────────────────────────
textures['grass_side'] = () => {
  const px = newPixels();
  const rng = makePRNG(2);
  // Bottom ~11 rows: dirt
  for (let y = 4; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      setPixel(px, x, y, vary(120, 18, rng), vary(76, 18, rng), vary(42, 10, rng));
  // Top 4 rows: grass strip
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < SIZE; x++)
      setPixel(px, x, y, vary(70, 14, rng), vary(140, 14, rng), vary(40, 10, rng));
  // Random grass tendrils dipping into dirt zone
  for (let x = 0; x < SIZE; x++) {
    const depth = Math.floor(rng() * 3);
    for (let d = 0; d <= depth; d++)
      setPixel(px, x, 4 + d, vary(65, 12, rng), vary(130, 12, rng), vary(38, 8, rng));
  }
  return px;
};

// ── dirt ──────────────────────────────────────────────────────────────────────
textures['dirt'] = () => {
  const px = newPixels();
  solidNoise(px, [122, 78, 44], 20, 3);
  // Pebble-like darker patches
  const rng = makePRNG(31);
  for (let i = 0; i < 8; i++) {
    const x = Math.floor(rng() * (SIZE-1)), y = Math.floor(rng() * (SIZE-1));
    setPixel(px, x, y, 90, 55, 28);
    setPixel(px, x+1, y, 90, 55, 28);
  }
  return px;
};

// ── stone ─────────────────────────────────────────────────────────────────────
textures['stone'] = () => {
  const px = newPixels();
  const rng = makePRNG(4);
  solidNoise(px, [135, 135, 135], 22, 4);
  // Crack lines
  for (let i = 0; i < 3; i++) {
    let x = Math.floor(rng() * SIZE), y = Math.floor(rng() * SIZE);
    for (let s = 0; s < 5; s++) {
      setPixel(px, Math.min(15, Math.max(0, x)), Math.min(15, Math.max(0, y)), 88, 88, 88);
      x += Math.floor(rng() * 3) - 1;
      y += Math.floor(rng() * 3) - 1;
    }
  }
  return px;
};

// ── sand ──────────────────────────────────────────────────────────────────────
textures['sand'] = () => {
  const px = newPixels();
  solidNoise(px, [212, 192, 105], 18, 5);
  // Ripple lines
  const rng = makePRNG(51);
  for (let y = 2; y < SIZE; y += 4) {
    for (let x = 0; x < SIZE; x++) {
      if (rng() > 0.4) setPixel(px, x, y, 190, 170, 85);
    }
  }
  return px;
};

// ── water ─────────────────────────────────────────────────────────────────────
textures['water'] = () => {
  const px = newPixels();
  const rng = makePRNG(6);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const wave = Math.sin((x + y * 0.7) * 0.9) * 18;
      setPixel(px, x, y,
        vary(48 + wave, 10, rng),
        vary(96 + wave, 10, rng),
        vary(192 + wave * 0.5, 10, rng),
        210);
    }
  return px;
};

// ── wood_top ──────────────────────────────────────────────────────────────────
textures['wood_top'] = () => {
  const px = newPixels();
  const rng = makePRNG(7);
  const cx = SIZE / 2 - 0.5, cy = SIZE / 2 - 0.5;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const r = Math.sqrt((x-cx)**2 + (y-cy)**2);
      // Rings: dark at ring boundaries
      const ring = (Math.floor(r * 1.2) % 2 === 0) ? 0 : 1;
      const base = ring ? [140, 93, 44] : [110, 70, 30];
      setPixel(px, x, y, vary(base[0], 12, rng), vary(base[1], 12, rng), vary(base[2], 8, rng));
    }
  }
  return px;
};

// ── wood_side ─────────────────────────────────────────────────────────────────
textures['wood_side'] = () => {
  const px = newPixels();
  const rng = makePRNG(8);
  // Vertical grain stripes
  for (let x = 0; x < SIZE; x++) {
    const col = (x % 4 < 2) ? [138, 90, 40] : [115, 72, 30];
    for (let y = 0; y < SIZE; y++)
      setPixel(px, x, y, vary(col[0], 14, rng), vary(col[1], 12, rng), vary(col[2], 8, rng));
  }
  // Knot
  setPixel(px, 4, 7, 80, 50, 20);
  setPixel(px, 5, 7, 80, 50, 20);
  setPixel(px, 4, 8, 80, 50, 20);
  return px;
};

// ── leaves ────────────────────────────────────────────────────────────────────
textures['leaves'] = () => {
  const px = newPixels();
  const rng = makePRNG(9);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      if (rng() < 0.12) {
        setPixel(px, x, y, 0, 0, 0, 0); // transparent hole
      } else {
        const shade = rng() > 0.7 ? [50, 100, 20] : [62, 128, 28];
        setPixel(px, x, y, vary(shade[0], 10, rng), vary(shade[1], 15, rng), vary(shade[2], 8, rng));
      }
    }
  return px;
};

// ── bedrock ───────────────────────────────────────────────────────────────────
textures['bedrock'] = () => {
  const px = newPixels();
  const rng = makePRNG(10);
  solidNoise(px, [60, 60, 60], 15, 10);
  // Angular patches
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(rng() * SIZE), y = Math.floor(rng() * SIZE);
    const w = 1 + Math.floor(rng() * 3), h = 1 + Math.floor(rng() * 3);
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++)
        if (x+dx < SIZE && y+dy < SIZE)
          setPixel(px, x+dx, y+dy, vary(38, 8, rng), vary(38, 8, rng), vary(38, 8, rng));
  }
  return px;
};

// ── cobblestone ───────────────────────────────────────────────────────────────
textures['cobblestone'] = () => {
  const px = newPixels();
  solidNoise(px, [108, 108, 108], 18, 11);
  // Mortar grid
  const rng = makePRNG(111);
  // Horizontal mortar lines (staggered by row)
  for (let y = 0; y < SIZE; y += 4) {
    for (let x = 0; x < SIZE; x++) setPixel(px, x, y, 70, 70, 70);
  }
  // Vertical mortar (alternating column offsets per row-band)
  for (let band = 0; band < 4; band++) {
    const offset = (band % 2) * 4;
    for (let x = offset; x < SIZE; x += 8) {
      for (let dy = 1; dy < 4; dy++) {
        const y = band * 4 + dy;
        if (y < SIZE) setPixel(px, x, y, 70, 70, 70);
      }
    }
  }
  return px;
};

// ── gravel ────────────────────────────────────────────────────────────────────
textures['gravel'] = () => {
  const px = newPixels();
  const rng = makePRNG(12);
  solidNoise(px, [120, 112, 98], 20, 12);
  // Random pebble shapes
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(rng() * (SIZE-1)), y = Math.floor(rng() * (SIZE-1));
    const shade = Math.floor(rng() * 40) + 70;
    setPixel(px, x, y, shade, shade-4, shade-8);
    setPixel(px, x+1, y, shade+10, shade+6, shade+2);
  }
  return px;
};

// ── coal_ore ──────────────────────────────────────────────────────────────────
textures['coal_ore'] = () => {
  const px = newPixels();
  solidNoise(px, [135, 135, 135], 22, 13); // stone base
  const rng = makePRNG(131);
  // Coal veins
  const veinSeeds = [
    [2, 3], [6, 2], [11, 5], [3, 9], [9, 11], [13, 7], [7, 13], [1, 13],
  ];
  for (const [sx, sy] of veinSeeds) {
    const size = 1 + Math.floor(rng() * 2);
    for (let dy = -size; dy <= size; dy++)
      for (let dx = -size; dx <= size; dx++) {
        const nx = sx+dx, ny = sy+dy;
        if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && rng() > 0.3)
          setPixel(px, nx, ny, vary(26, 8, rng), vary(26, 8, rng), vary(26, 8, rng));
      }
  }
  return px;
};

// ── iron_ore ──────────────────────────────────────────────────────────────────
textures['iron_ore'] = () => {
  const px = newPixels();
  solidNoise(px, [135, 135, 135], 22, 14); // stone base
  const rng = makePRNG(141);
  const veins = [[3,2],[10,4],[5,10],[12,9],[7,6],[1,12]];
  for (const [sx, sy] of veins) {
    const size = 1 + Math.floor(rng() * 2);
    for (let dy = -size; dy <= size; dy++)
      for (let dx = -size; dx <= size; dx++) {
        const nx = sx+dx, ny = sy+dy;
        if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && rng() > 0.25)
          setPixel(px, nx, ny, vary(197, 14, rng), vary(150, 14, rng), vary(100, 14, rng));
      }
  }
  return px;
};

// ── snow_top ──────────────────────────────────────────────────────────────────
textures['snow_top'] = () => {
  const px = newPixels();
  solidNoise(px, [224, 230, 245], 14, 15);
  // Subtle sparkle
  const rng = makePRNG(151);
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(rng() * SIZE), y = Math.floor(rng() * SIZE);
    setPixel(px, x, y, 255, 255, 255);
  }
  return px;
};

// ── snow_side ─────────────────────────────────────────────────────────────────
textures['snow_side'] = () => {
  const px = newPixels();
  const rng = makePRNG(16);
  // Bottom: dirt/grass
  for (let y = 3; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      setPixel(px, x, y, vary(70, 14, rng), vary(140, 14, rng), vary(40, 10, rng));
  // Top: snow cap
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < SIZE; x++)
      setPixel(px, x, y, vary(224, 12, rng), vary(230, 12, rng), vary(245, 10, rng));
  return px;
};

// ─── Generate all textures ────────────────────────────────────────────────────

fs.mkdirSync(OUT_DIR, { recursive: true });

let count = 0;
for (const [name, generate] of Object.entries(textures)) {
  const pixels = generate();
  const png    = encodePNG(pixels);
  fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), png);
  console.log(`  ✓  ${name}.png`);
  count++;
}

console.log(`\nGenerated ${count} textures → ${OUT_DIR}`);
