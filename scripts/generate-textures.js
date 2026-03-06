#!/usr/bin/env node
/**
 * generate-textures.js — single source of truth for all 32 block textures.
 * Generates 16×16 RGBA PNGs. Always overwrites existing files.
 * Usage: node scripts/generate-textures.js  /  pnpm gen-textures
 */

import zlib from 'zlib';
import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR   = path.join(__dirname, '..', 'public', 'assets', 'textures', 'blocks');
const S = 16;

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

function spx(buf, x, y, r, g, b, a = 255) {
  if (x < 0 || x >= S || y < 0 || y >= S) return;
  const i = (y * S + x) * 4;
  buf[i] = clamp(r); buf[i+1] = clamp(g); buf[i+2] = clamp(b); buf[i+3] = clamp(a);
}

function gpx(buf, x, y) {
  const i = (y * S + x) * 4;
  return [buf[i], buf[i+1], buf[i+2], buf[i+3]];
}

function clamp(v) { return Math.max(0, Math.min(255, Math.round(v))); }

// Lerp two colors, returns [r,g,b]
function lerp(r0,g0,b0, r1,g1,b1, t) {
  return [r0+(r1-r0)*t, g0+(g1-g0)*t, b0+(b1-b0)*t];
}

// Multi-stop gradient: stops = [[t, r, g, b], ...]
function gradient(t, stops) {
  t = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0,r0,g0,b0] = stops[i];
    const [t1,r1,g1,b1] = stops[i+1];
    if (t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return lerp(r0,g0,b0, r1,g1,b1, f);
    }
  }
  return stops[stops.length-1].slice(1);
}

// Blend src onto dst with alpha
function blend(buf, x, y, r, g, b, a) {
  const [dr, dg, db, da] = gpx(buf, x, y);
  const af = a / 255, df = 1 - af;
  spx(buf, x, y, r*af + dr*df, g*af + dg*df, b*af + db*df, Math.max(da, a));
}

// ─── PRNG ─────────────────────────────────────────────────────────────────────

function makePRNG(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5; s >>>= 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

// ─── Smooth value noise ───────────────────────────────────────────────────────
// Bilinear-interpolated random grid — gives coherent smooth variation.
// scale controls how many noise "waves" span the 16-pixel canvas.

function makeValueNoise(seed, scale = 3) {
  const rng = makePRNG(seed);
  const N = 32;
  const grid = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) grid[i] = rng();

  return (nx, ny) => {
    const gx = nx * scale, gy = ny * scale;
    const x0 = Math.floor(gx) & (N - 1), x1 = (x0 + 1) & (N - 1);
    const y0 = Math.floor(gy) & (N - 1), y1 = (y0 + 1) & (N - 1);
    const fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
    // Smoothstep
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const n00 = grid[y0*N+x0], n10 = grid[y0*N+x1];
    const n01 = grid[y1*N+x0], n11 = grid[y1*N+x1];
    return n00*(1-u)*(1-v) + n10*u*(1-v) + n01*(1-u)*v + n11*u*v;
  };
}

// Fractional-Brownian-Motion on top of value noise (octaves > 1 → more detail)
function makeFBM(seed, scale = 3, octaves = 2) {
  const noises = Array.from({ length: octaves }, (_, i) =>
    makeValueNoise(seed + i * 1000, scale * Math.pow(2, i)));
  return (nx, ny) => {
    let v = 0, amp = 1, total = 0;
    for (const n of noises) { v += n(nx, ny) * amp; total += amp; amp *= 0.5; }
    return v / total;
  };
}

// Mild blur pass: softens hard edges. strength ∈ [0,1].
// Only blurs opaque pixels; transparent pixels are untouched.
function softBlur(buf, strength = 0.3) {
  const out = new Uint8Array(buf);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const ai = (y * S + x) * 4 + 3;
      if (buf[ai] < 128) continue; // skip transparent
      let r = 0, g = 0, b = 0, cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x+dx, ny = y+dy;
          if (nx < 0 || nx >= S || ny < 0 || ny >= S) continue;
          const ni = (ny * S + nx) * 4;
          if (buf[ni+3] < 128) continue; // only blend with opaque neighbors
          r += buf[ni]; g += buf[ni+1]; b += buf[ni+2]; cnt++;
        }
      }
      if (cnt < 2) continue;
      const i = (y * S + x) * 4;
      out[i]   = clamp(buf[i]   * (1-strength) + (r/cnt) * strength);
      out[i+1] = clamp(buf[i+1] * (1-strength) + (g/cnt) * strength);
      out[i+2] = clamp(buf[i+2] * (1-strength) + (b/cnt) * strength);
    }
  }
  return out;
}

// Soft-paint pixel: blends toward target color (for aa-like strokes)
function softPx(buf, x, y, r, g, b, a = 255, opacity = 1) {
  if (x < 0 || x >= S || y < 0 || y >= S) return;
  const i = (y * S + x) * 4;
  const t = opacity;
  buf[i]   = clamp(buf[i]   * (1-t) + r * t);
  buf[i+1] = clamp(buf[i+1] * (1-t) + g * t);
  buf[i+2] = clamp(buf[i+2] * (1-t) + b * t);
  buf[i+3] = clamp(Math.max(buf[i+3], a * opacity));
}

// ─── Texture definitions ──────────────────────────────────────────────────────

const textures = {};

// ── 0: grass_top ─────────────────────────────────────────────────────────────
textures['grass_top'] = () => {
  const buf = newPx();
  const broad  = makeFBM(100, 2, 2);
  const detail = makeFBM(200, 5, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = broad(x/S, y/S) * 0.55 + detail(x/S, y/S) * 0.45;
      const [r,g,b] = gradient(t, [
        [0,   32,  82, 16],
        [0.3, 50, 112, 24],
        [0.6, 68, 142, 34],
        [0.8, 86, 164, 44],
        [1,  108, 188, 56],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  return softBlur(buf, 0.25);
};

// ── 1: grass_side ────────────────────────────────────────────────────────────
textures['grass_side'] = () => {
  const buf = newPx();
  const dirtN  = makeFBM(101, 4, 2);
  const grassN = makeFBM(102, 4, 2);
  // Dirt body (rows 4-15)
  for (let y = 4; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = dirtN(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,  90, 54, 26],
        [0.4,118, 74, 38],
        [0.7,136, 88, 48],
        [1,  152,100, 58],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Grass strip (rows 0-3)
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < S; x++) {
      const t = grassN(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,  40, 100, 22],
        [0.5, 64, 132, 34],
        [1,   88, 158, 46],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Soft transition row — blend grass into dirt at y=4
  for (let x = 0; x < S; x++) {
    const [dr,dg,db] = gpx(buf, x, 4);
    const [gr,gg,gb] = gpx(buf, x, 3);
    spx(buf, x, 4, dr*0.5+gr*0.5, dg*0.5+gg*0.5, db*0.5+gb*0.5);
  }
  // Grass tendrils (smooth droplets into dirt)
  const rng = makePRNG(103);
  for (let x = 0; x < S; x++) {
    const depth = Math.floor(rng() * 3);
    const [gr,gg,gb] = gpx(buf, x, 3);
    for (let d = 0; d <= depth; d++) {
      const f = 1 - d / (depth + 1);
      const [dr,dg,db] = gpx(buf, x, 5+d);
      spx(buf, x, 4+d, gr*f+dr*(1-f), gg*f+dg*(1-f), gb*f+db*(1-f));
    }
  }
  return softBlur(buf, 0.2);
};

// ── 2: dirt ──────────────────────────────────────────────────────────────────
textures['dirt'] = () => {
  const buf = newPx();
  const n1 = makeFBM(300, 3, 2);
  const n2 = makeFBM(301, 6, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = n1(x/S, y/S) * 0.6 + n2(x/S, y/S) * 0.4;
      const [r,g,b] = gradient(t, [
        [0,   80, 44, 18],
        [0.35,108, 64, 30],
        [0.65,128, 80, 42],
        [1,   152, 98, 56],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  return softBlur(buf, 0.3);
};

// ── 3: stone ─────────────────────────────────────────────────────────────────
textures['stone'] = () => {
  const buf = newPx();
  const base   = makeFBM(400, 2.5, 2);
  const detail = makeFBM(401, 7,   2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = base(x/S, y/S) * 0.6 + detail(x/S, y/S) * 0.4;
      const [r,g,b] = gradient(t, [
        [0,   82,  82,  84],
        [0.3, 108, 108, 110],
        [0.6, 132, 132, 134],
        [0.8, 150, 150, 152],
        [1,   168, 168, 170],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Soft crack lines — drawn as gradient paths
  const rng = makePRNG(402);
  for (let c = 0; c < 4; c++) {
    let cx = Math.floor(rng() * S), cy = Math.floor(rng() * S);
    for (let s = 0; s < 7; s++) {
      // Dark center + lighter edges for depth
      spx(buf, cx, cy,   78, 78, 80);
      softPx(buf, cx-1, cy, 100, 100, 102, 255, 0.4);
      softPx(buf, cx+1, cy, 100, 100, 102, 255, 0.4);
      softPx(buf, cx, cy-1, 100, 100, 102, 255, 0.4);
      softPx(buf, cx, cy+1, 100, 100, 102, 255, 0.4);
      cx = clamp(cx + Math.floor(rng() * 3) - 1);
      cy = clamp(cy + Math.floor(rng() * 3) - 1);
    }
  }
  return softBlur(buf, 0.25);
};

// ── 4: sand ──────────────────────────────────────────────────────────────────
textures['sand'] = () => {
  const buf = newPx();
  const base   = makeFBM(500, 2.5, 2);
  const ripple = makeValueNoise(501, 1.2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r1 = Math.sin((y + ripple(x/S, y/S) * 2) * 1.1) * 0.5 + 0.5;
      const t = base(x/S, y/S) * 0.5 + r1 * 0.5;
      const [r,g,b] = gradient(t, [
        [0,   176, 154, 76],
        [0.3, 200, 178, 96],
        [0.6, 216, 196, 112],
        [0.8, 228, 210, 128],
        [1,   242, 226, 148],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  return softBlur(buf, 0.3);
};

// ── 5: water ─────────────────────────────────────────────────────────────────
textures['water'] = () => {
  const buf = newPx();
  const wn = makeFBM(600, 2, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const w1 = Math.sin((x * 0.62 + y * 0.38) * 0.75) * 0.5 + 0.5;
      const w2 = Math.sin((x * 0.28 - y * 0.55) * 1.1 + 1.4) * 0.5 + 0.5;
      const t = w1 * 0.35 + w2 * 0.25 + wn(x/S, y/S) * 0.4;
      const [r,g,b] = gradient(t, [
        [0,   22,  62, 152],
        [0.3, 36,  84, 178],
        [0.6, 52, 108, 196],
        [0.8, 68, 128, 210],
        [1,   90, 152, 226],
      ]);
      spx(buf, x, y, r, g, b, 205);
    }
  }
  // Highlight glints
  const rng = makePRNG(601);
  for (let i = 0; i < 5; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    softPx(buf, bx, by, 160, 210, 240, 230, 0.65);
    softPx(buf, bx+1, by, 120, 180, 220, 220, 0.35);
  }
  return softBlur(buf, 0.35);
};

// ── 6: wood_top ──────────────────────────────────────────────────────────────
textures['wood_top'] = () => {
  const buf = newPx();
  const rng = makePRNG(700);
  const cx = 7.5, cy = 7.5;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r  = Math.sqrt((x-cx)**2 + (y-cy)**2);
      // Soft ring pattern using sin to avoid hard bands
      const ring = (Math.sin(r * 0.85 + (rng() - 0.5) * 0.2) * 0.5 + 0.5);
      const [rv,gv,bv] = gradient(ring, [
        [0,  90, 54, 22],
        [0.4,118, 74, 32],
        [0.7,144, 96, 46],
        [1,  158,108, 54],
      ]);
      spx(buf, x, y, rv, gv, bv);
    }
  }
  // Dark bark ring at the outer edge
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r = Math.sqrt((x-cx)**2 + (y-cy)**2);
      if (r > 7.0) {
        const t = Math.min(1, (r - 7.0) / 0.8);
        const [dr,dg,db] = gpx(buf, x, y);
        spx(buf, x, y, dr*(1-t*0.5)+66*t*0.5, dg*(1-t*0.4)+40*t*0.4, db*(1-t*0.4)+18*t*0.4);
      }
    }
  }
  return softBlur(buf, 0.3);
};

// ── 7: wood_side ─────────────────────────────────────────────────────────────
textures['wood_side'] = () => {
  const buf = newPx();
  const grain = makeFBM(800, 8, 2); // fine horizontal grain
  const shade = makeValueNoise(801, 2); // large-scale shading
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Vertical stripes via sin + noise
      const stripe = (Math.sin(x * 1.1 + grain(x/S, y/S) * 1.4) * 0.5 + 0.5);
      const broad  = shade(x/S, y/S);
      const t = stripe * 0.55 + broad * 0.45;
      const [r,g,b] = gradient(t, [
        [0,   86, 50, 18],
        [0.3, 110, 66, 28],
        [0.6, 136, 86, 40],
        [0.8, 152, 98, 48],
        [1,   164,110, 56],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Knot with soft gradient
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const d = Math.sqrt(dx*dx + dy*dy*1.5);
      const f = Math.max(0, 1 - d / 2.2);
      const [br,bg,bb] = gpx(buf, 4+dx, 7+dy);
      spx(buf, 4+dx, 7+dy, br*(1-f)+66*f, bg*(1-f)+36*f, bb*(1-f)+14*f);
    }
  }
  // Top and bottom bark shadow
  for (let x = 0; x < S; x++) {
    spx(buf, x, 0, 76, 44, 16);
    spx(buf, x, S-1, 72, 42, 14);
  }
  return softBlur(buf, 0.25);
};

// ── 8: leaves ────────────────────────────────────────────────────────────────
textures['leaves'] = () => {
  const buf = newPx(); // transparent base
  const density = makeFBM(900, 3, 2);
  const shade   = makeFBM(901, 5, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = density(x/S, y/S);
      if (d < 0.28) continue; // transparent gap
      const t = shade(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,   32, 76, 12],
        [0.4, 52, 108, 22],
        [0.7, 68, 134, 30],
        [1,   92, 162, 42],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  return buf; // no blur for transparent textures (would spread alpha)
};

// ── 9: bedrock ────────────────────────────────────────────────────────────────
textures['bedrock'] = () => {
  const buf = newPx();
  const n1 = makeFBM(1000, 3, 2);
  const n2 = makeFBM(1001, 7, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = n1(x/S, y/S) * 0.6 + n2(x/S, y/S) * 0.4;
      const [r,g,b] = gradient(t, [
        [0,   28, 28, 30],
        [0.4, 46, 46, 48],
        [0.7, 62, 62, 64],
        [1,   78, 78, 80],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  return softBlur(buf, 0.3);
};

// ── 10: cobblestone ──────────────────────────────────────────────────────────
textures['cobblestone'] = () => {
  const buf = newPx();
  // Per-brick value noise
  const brickN = makeFBM(1100, 6, 2);

  // Draw stones with gradient shading (light top-left, dark bottom-right)
  function drawBrick(x, y, w, h, baseSeed) {
    const rng = makePRNG(baseSeed);
    const baseT = rng() * 0.5 + 0.25; // each brick has a slightly different shade
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const bx = x + dx, by = y + dy;
        if (bx >= S || by >= S) continue;
        // Gradient: lighter top-left, darker bottom-right
        const shadow = (dx / w * 0.3 + dy / h * 0.3);
        const noise  = brickN(bx/S, by/S) * 0.3;
        const t = clamp((baseT - shadow + noise) * 255 / 1) / 255;
        const [r,g,b] = gradient(Math.max(0,Math.min(1,t + baseT * 0.2)), [
          [0,   74,  74,  76],
          [0.4, 102, 102, 104],
          [0.7, 124, 124, 126],
          [1,   148, 148, 150],
        ]);
        spx(buf, bx, by, r, g, b);
      }
    }
  }

  // Row 0, y=1..3
  drawBrick(1, 1, 6, 3, 1101);
  drawBrick(8, 1, 4, 3, 1102);
  drawBrick(13,1, 3, 3, 1103);
  // Row 1, y=5..7
  drawBrick(1, 5, 3, 3, 1104);
  drawBrick(5, 5, 5, 3, 1105);
  drawBrick(11,5, 5, 3, 1106);
  // Row 2, y=9..11
  drawBrick(1, 9, 6, 3, 1107);
  drawBrick(8, 9, 4, 3, 1108);
  drawBrick(13,9, 3, 3, 1109);
  // Row 3, y=13..15
  drawBrick(1, 13,3, 3, 1110);
  drawBrick(5, 13,5, 3, 1111);
  drawBrick(11,13,5, 3, 1112);

  // Mortar (dark background)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const [,,, a] = gpx(buf, x, y);
      if (a === 0) spx(buf, x, y, 52, 52, 54); // unfilled = mortar
    }
  }
  // Fill any remaining with mortar
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const [r] = gpx(buf, x, y);
      if (r === 0) spx(buf, x, y, 52, 52, 54);
    }
  }
  return softBlur(buf, 0.2);
};

// ── 11: gravel ────────────────────────────────────────────────────────────────
textures['gravel'] = () => {
  const buf = newPx();
  const base = makeFBM(1200, 4, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = base(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,   72,  66,  56],
        [0.3, 96,  90,  76],
        [0.6, 118, 110, 94],
        [0.8, 136, 128, 110],
        [1,   154, 146, 128],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Pebble highlights: small bright spots
  const rng = makePRNG(1201);
  for (let i = 0; i < 12; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    const bright = rng() > 0.5;
    softPx(buf, bx, by, bright ? 168 : 52, bright ? 160 : 46, bright ? 142 : 38, 255, 0.7);
    softPx(buf, bx+1, by, bright ? 158 : 62, bright ? 150 : 56, bright ? 132 : 48, 255, 0.35);
  }
  return softBlur(buf, 0.3);
};

// ── Ore helper: stone base + smooth ore veins ─────────────────────────────────
function makeOre(seed, oreColor) {
  const buf = newPx();
  // Stone base
  const base   = makeFBM(seed,   2.5, 2);
  const detail = makeFBM(seed+1, 7,   2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = base(x/S, y/S) * 0.6 + detail(x/S, y/S) * 0.4;
      const [r,g,b] = gradient(t, [
        [0,   82,  82,  84],
        [0.5, 120, 120, 122],
        [1,   152, 152, 154],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Ore veins using smooth noise threshold
  const oreN = makeValueNoise(seed+2, 5);
  const [or, og, ob] = oreColor;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = oreN(x/S, y/S);
      if (v > 0.62) {
        const t = (v - 0.62) / 0.38; // fade in smoothly
        const [sr,sg,sb] = gpx(buf, x, y);
        spx(buf, x, y, sr*(1-t)+or*t, sg*(1-t)+og*t, sb*(1-t)+ob*t);
        // Lighter edge on ore
        softPx(buf, x-1, y, or*0.7+sr*0.3+20, og*0.7+sg*0.3+20, ob*0.7+sb*0.3+20, 255, t*0.4);
        softPx(buf, x, y-1, or*0.7+sr*0.3+20, og*0.7+sg*0.3+20, ob*0.7+sb*0.3+20, 255, t*0.4);
      }
    }
  }
  return softBlur(buf, 0.2);
}

// ── 12: coal_ore ─────────────────────────────────────────────────────────────
textures['coal_ore'] = () => makeOre(1300, [28, 28, 30]);

// ── 13: iron_ore ─────────────────────────────────────────────────────────────
textures['iron_ore'] = () => makeOre(1400, [210, 158, 106]);

// ── 14: snow_top ─────────────────────────────────────────────────────────────
textures['snow_top'] = () => {
  const buf = newPx();
  const n = makeFBM(1500, 3, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = n(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,   196, 208, 228],
        [0.4, 216, 224, 240],
        [0.7, 232, 238, 250],
        [1,   248, 252, 255],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Sparkles with soft glow
  const rng = makePRNG(1501);
  for (let i = 0; i < 8; i++) {
    const bx = Math.floor(rng() * S), by = Math.floor(rng() * S);
    spx(buf, bx, by, 255, 255, 255);
    softPx(buf, bx-1, by, 240, 246, 255, 255, 0.4);
    softPx(buf, bx+1, by, 240, 246, 255, 255, 0.4);
    softPx(buf, bx, by-1, 240, 246, 255, 255, 0.4);
    softPx(buf, bx, by+1, 240, 246, 255, 255, 0.4);
  }
  return softBlur(buf, 0.3);
};

// ── 15: snow_side ────────────────────────────────────────────────────────────
textures['snow_side'] = () => {
  const buf = newPx();
  const snowN = makeFBM(1600, 4, 2);
  const grassN= makeFBM(1601, 5, 2);
  // Grass base (rows 2-15)
  for (let y = 2; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = grassN(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,  40, 100, 22],
        [0.5, 62, 128, 32],
        [1,   82, 150, 42],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Snow cap (rows 0-2)
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < S; x++) {
      const t = snowN(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,  196, 208, 228],
        [0.5,224, 232, 246],
        [1,  244, 250, 255],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Blend transition row
  for (let x = 0; x < S; x++) {
    const [sr,sg,sb] = gpx(buf, x, 2);
    const [gr,gg,gb] = gpx(buf, x, 3);
    spx(buf, x, 3, sr*0.35+gr*0.65, sg*0.35+gg*0.65, sb*0.35+gb*0.65);
  }
  return softBlur(buf, 0.2);
};

// ── 16: birch_top ────────────────────────────────────────────────────────────
textures['birch_top'] = () => {
  const buf = newPx();
  const cx = 7.5, cy = 7.5;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r  = Math.sqrt((x-cx)**2 + (y-cy)**2);
      const ring = (Math.sin(r * 0.9) * 0.5 + 0.5);
      const [rv,gv,bv] = gradient(ring, [
        [0,   112, 94, 52],
        [0.4, 158,138, 82],
        [0.7, 192,170,104],
        [1,   212,192,118],
      ]);
      spx(buf, x, y, rv, gv, bv);
    }
  }
  // Dark bark edge
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r = Math.sqrt((x-cx)**2 + (y-cy)**2);
      if (r > 7.0) {
        const t = Math.min(1, (r - 7.0) / 0.8);
        const [dr,dg,db] = gpx(buf, x, y);
        spx(buf, x, y, dr*(1-t)+86*t, dg*(1-t)+68*t, db*(1-t)+34*t);
      }
    }
  }
  return softBlur(buf, 0.3);
};

// ── 17: birch_side ───────────────────────────────────────────────────────────
textures['birch_side'] = () => {
  const buf = newPx();
  const barkN = makeFBM(1700, 3, 2);
  // Cream-white bark base
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = barkN(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,   178,172,158],
        [0.5, 204,198,182],
        [1,   224,218,202],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Dark edge columns
  for (let y = 0; y < S; y++) {
    softPx(buf, 0, y, 100, 96, 84, 255, 0.7);
    softPx(buf, S-1, y, 100, 96, 84, 255, 0.7);
  }
  // Birch marks — soft dark dashes with smooth edges
  const marks = [[2,2,4],[8,2,3],[5,6,5],[1,7,3],[11,7,3],[3,11,4],[9,11,4],[6,14,3]];
  for (const [mx, my, mw] of marks) {
    for (let dx = 0; dx < mw; dx++) {
      spx(buf, mx+dx, my, 28, 26, 18);
      // Soft glow above/below
      softPx(buf, mx+dx, my-1, 210, 206, 192, 255, 0.5);
      softPx(buf, mx+dx, my+1, 140, 134, 118, 255, 0.3);
    }
    // Soft fade at the ends
    softPx(buf, mx-1, my, 80, 74, 60, 255, 0.4);
    softPx(buf, mx+mw, my, 80, 74, 60, 255, 0.4);
  }
  return softBlur(buf, 0.2);
};

// ── 18: birch_leaves ─────────────────────────────────────────────────────────
textures['birch_leaves'] = () => {
  const buf = newPx();
  const density = makeFBM(1800, 3.5, 2);
  const shade   = makeFBM(1801, 6,   2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = density(x/S, y/S);
      if (d < 0.25) continue;
      const t = shade(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,   44, 98, 16],
        [0.4, 68, 136, 28],
        [0.7, 88, 162, 38],
        [1,  112, 188, 50],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  return buf;
};

// ── 19: spruce_top ───────────────────────────────────────────────────────────
textures['spruce_top'] = () => {
  const buf = newPx();
  const cx = 7.5, cy = 7.5;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r  = Math.sqrt((x-cx)**2 + (y-cy)**2);
      const ring = (Math.sin(r * 1.05) * 0.5 + 0.5);
      const [rv,gv,bv] = gradient(ring, [
        [0,   36, 20,  8],
        [0.4, 62, 36, 16],
        [0.7, 86, 52, 24],
        [1,  104, 66, 30],
      ]);
      spx(buf, x, y, rv, gv, bv);
    }
  }
  // Bark ring
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r = Math.sqrt((x-cx)**2 + (y-cy)**2);
      if (r > 6.8) {
        const t = Math.min(1, (r - 6.8) / 0.9);
        const [dr,dg,db] = gpx(buf, x, y);
        spx(buf, x, y, dr*(1-t)+26*t, dg*(1-t)+14*t, db*(1-t)+5*t);
      }
    }
  }
  return softBlur(buf, 0.3);
};

// ── 20: spruce_side ──────────────────────────────────────────────────────────
textures['spruce_side'] = () => {
  const buf = newPx();
  const grain = makeFBM(2000, 8, 2);
  const broad  = makeValueNoise(2001, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const stripe = (Math.sin(x * 1.4 + grain(x/S, y/S) * 1.2) * 0.5 + 0.5);
      const t = stripe * 0.5 + broad(x/S, y/S) * 0.5;
      const [r,g,b] = gradient(t, [
        [0,   38, 20,  8],
        [0.3, 64, 36, 16],
        [0.6, 88, 52, 22],
        [0.8,104, 64, 28],
        [1,  118, 74, 34],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  for (let y = 0; y < S; y++) {
    softPx(buf, 0, y, 22, 12, 4, 255, 0.7);
    softPx(buf, S-1, y, 22, 12, 4, 255, 0.7);
  }
  return softBlur(buf, 0.25);
};

// ── 21: spruce_leaves ────────────────────────────────────────────────────────
textures['spruce_leaves'] = () => {
  const buf = newPx();
  const density = makeFBM(2100, 3, 2);
  const shade   = makeFBM(2101, 6, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = density(x/S, y/S);
      if (d < 0.2) continue;
      const t = shade(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,   14, 26,  8],
        [0.4, 28, 46, 14],
        [0.7, 42, 66, 20],
        [1,   58, 88, 28],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  return buf;
};

// ── 22: podzol_top ───────────────────────────────────────────────────────────
textures['podzol_top'] = () => {
  const buf = newPx();
  const soil  = makeFBM(2200, 3, 2);
  const moss  = makeFBM(2201, 5, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const ts = soil(x/S, y/S);
      const tm = moss(x/S, y/S);
      const [sr,sg,sb] = gradient(ts, [
        [0,   44, 26, 10],
        [0.5, 70, 44, 20],
        [1,   92, 58, 28],
      ]);
      // Blend in moss patches where moss noise is high
      if (tm > 0.58) {
        const mf = (tm - 0.58) / 0.42;
        const [mr,mg,mb] = gradient(tm, [
          [0.58, 40, 70, 18],
          [1,    68,108, 30],
        ]);
        spx(buf, x, y, sr*(1-mf)+mr*mf, sg*(1-mf)+mg*mf, sb*(1-mf)+mb*mf);
      } else {
        spx(buf, x, y, sr, sg, sb);
      }
    }
  }
  return softBlur(buf, 0.3);
};

// ── 23: podzol_side ──────────────────────────────────────────────────────────
textures['podzol_side'] = () => {
  const buf = newPx();
  const dirtN = makeFBM(2300, 4, 2);
  const mosN  = makeFBM(2301, 5, 2);
  // Dirt body
  for (let y = 2; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const t = dirtN(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,   88, 52, 22],
        [0.5, 116, 72, 36],
        [1,   140, 90, 48],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Dark podzol top strip with moss
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < S; x++) {
      const t = mosN(x/S, y/S);
      const [r,g,b] = gradient(t, [
        [0,   36, 22, 8],
        [0.4, 58, 38, 16],
        [0.6, 48, 66, 18],
        [1,   62, 88, 24],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Smooth blend at transition
  for (let x = 0; x < S; x++) {
    const [tr,tg,tb] = gpx(buf, x, 1);
    const [br,bg,bb] = gpx(buf, x, 2);
    spx(buf, x, 2, tr*0.3+br*0.7, tg*0.3+bg*0.7, tb*0.3+bb*0.7);
  }
  return softBlur(buf, 0.2);
};

// ── 24: cactus_top ───────────────────────────────────────────────────────────
textures['cactus_top'] = () => {
  const buf = newPx();
  const cx = 7.5, cy = 7.5;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r = Math.sqrt((x-cx)**2 + (y-cy)**2);
      const t = r / 8;
      const [rv,gv,bv] = gradient(Math.min(1,t), [
        [0,   24, 52, 12],
        [0.4, 44, 88, 22],
        [0.7, 56,108, 28],
        [1,   38, 70, 18],
      ]);
      spx(buf, x, y, rv, gv, bv);
    }
  }
  return softBlur(buf, 0.25);
};

// ── 25: cactus_side ──────────────────────────────────────────────────────────
textures['cactus_side'] = () => {
  const buf = newPx();
  const shade = makeValueNoise(2500, 2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Lighter centre, darker edges
      const edgeDist = Math.min(x, S-1-x) / 7;
      const t = shade(x/S, y/S) * 0.4 + edgeDist * 0.6;
      const [r,g,b] = gradient(Math.min(1,t), [
        [0,   22, 44, 10],
        [0.3, 38, 76, 18],
        [0.6, 54,104, 26],
        [1,   66,122, 32],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  // Dark edge shadow
  for (let y = 0; y < S; y++) {
    softPx(buf, 0, y,   14, 30, 6, 255, 0.8);
    softPx(buf, 1, y,   18, 38, 8, 255, 0.5);
    softPx(buf, S-1, y, 14, 30, 6, 255, 0.8);
    softPx(buf, S-2, y, 18, 38, 8, 255, 0.5);
  }
  // Spine bumps — tiny dark nubs with soft highlight
  const spines = [3, 7, 11];
  for (const sy of spines) {
    softPx(buf, 0, sy, 12, 24, 5, 255, 0.9);
    softPx(buf, S-1, sy, 12, 24, 5, 255, 0.9);
  }
  return softBlur(buf, 0.2);
};

// ── 26: red_sand ─────────────────────────────────────────────────────────────
textures['red_sand'] = () => {
  const buf = newPx();
  const base   = makeFBM(2600, 2.5, 2);
  const ripple = makeValueNoise(2601, 1.2);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const r1 = Math.sin((y + ripple(x/S, y/S) * 2) * 1.05) * 0.5 + 0.5;
      const t = base(x/S, y/S) * 0.5 + r1 * 0.5;
      const [r,g,b] = gradient(t, [
        [0,   118, 52, 18],
        [0.3, 152, 72, 28],
        [0.6, 180, 92, 38],
        [0.8, 202,112, 48],
        [1,   218,130, 58],
      ]);
      spx(buf, x, y, r, g, b);
    }
  }
  return softBlur(buf, 0.3);
};

// ─── Cross sprite helpers ─────────────────────────────────────────────────────
// Sprites are viewed at 45°: draw as a front-facing plant, transparent background.
// Use softPx for aa-like transitions at edges.

// Draw a smooth stem from (sx, sy) to (ex, ey), width 1-2px, color with gradient
function drawStem(buf, x0, y0, x1, y1, r0,g0,b0, r1,g1,b1, width = 1) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.sqrt(dx*dx + dy*dy);
  const steps = Math.ceil(len * 2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + dx * t, y = y0 + dy * t;
    const [r,g,b] = lerp(r0,g0,b0, r1,g1,b1, t);
    const xi = Math.round(x), yi = Math.round(y);
    spx(buf, xi, yi, r, g, b);
    if (width >= 2) {
      softPx(buf, xi+1, yi, r, g, b, 255, 0.7);
      softPx(buf, xi-1, yi, r, g, b, 255, 0.5);
    }
    // Soft aa fringe
    softPx(buf, xi+1, yi, r,g,b, 255, 0.25);
    softPx(buf, xi-1, yi, r,g,b, 255, 0.25);
  }
}

// Draw a circle of petals centered at (cx,cy) with given radius
function drawPetals(buf, cx, cy, radius, r0,g0,b0, r1,g1,b1) {
  for (let py = Math.floor(cy-radius-1); py <= Math.ceil(cy+radius+1); py++) {
    for (let px = Math.floor(cx-radius-1); px <= Math.ceil(cx+radius+1); px++) {
      const d = Math.sqrt((px-cx)**2 + (py-cy)**2);
      if (d <= radius) {
        const t = d / radius;
        const [r,g,b] = lerp(r0,g0,b0, r1,g1,b1, t);
        spx(buf, px, py, r, g, b);
      } else if (d <= radius + 1) {
        // aa fringe
        const a = Math.max(0, 1 - (d - radius)) * 200;
        const [r,g,b] = lerp(r0,g0,b0, r1,g1,b1, 1);
        softPx(buf, px, py, r, g, b, a, 0.7);
      }
    }
  }
}

// ── 27: tall_grass (cross sprite) ────────────────────────────────────────────
textures['tall_grass'] = () => {
  const buf = newPx();
  const grassN = makeFBM(2700, 6, 1);

  // Helper: draw a smooth blade from base to tip
  function blade(bx, by, tx, ty, dark) {
    const r0 = dark ? 28 : 34, g0 = dark ? 78 : 96, b0 = dark ? 12 : 18;
    const r1 = dark ? 48 :  62, g1 = dark ? 128 : 158, b1 = dark ? 22 : 34;
    drawStem(buf, bx, by, tx, ty, r0,g0,b0, r1,g1,b1);
    // Tip highlight
    softPx(buf, tx, ty-1, 88, 186, 46, 255, 0.6);
    softPx(buf, tx, ty,   88, 186, 46, 255, 0.4);
  }

  // Three blades with different curves
  blade(5, 15, 2,  2, true);   // left blade, curves left
  blade(8, 15, 8,  3, false);  // center blade, straight up
  blade(10,15, 13, 2, true);   // right blade, curves right

  // Extra thin blades for fullness
  drawStem(buf, 7,  15, 4,  6,  32,86,14, 54,130,26);
  drawStem(buf, 9,  15, 12, 7,  32,86,14, 54,130,26);

  // Slight noise variation on each pixel
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const [r,g,b,a] = gpx(buf, x, y);
      if (a < 10) continue;
      const v = (grassN(x/S, y/S) - 0.5) * 14;
      spx(buf, x, y, r+v, g+v*0.8, b+v*0.5, a);
    }
  }
  return buf;
};

// ── 28: rose (cross sprite) ───────────────────────────────────────────────────
textures['rose'] = () => {
  const buf = newPx();
  // Stem with small leaf
  drawStem(buf, 8, 15, 8, 8, 26, 72, 12, 42, 104, 20);
  // Leaf
  drawStem(buf, 8, 12, 5, 10, 34, 88, 16, 54, 120, 24);
  drawStem(buf, 8, 12, 11, 10, 34, 88, 16, 54, 120, 24);
  // Rose head: outer petals (red), inner lighter
  drawPetals(buf, 7.5, 5.5, 3.8, 148, 18, 18, 200, 38, 38);
  // Darker outer edges
  for (let py = 2; py <= 9; py++) {
    for (let px = 4; px <= 11; px++) {
      const d = Math.sqrt((px-7.5)**2 + (py-5.5)**2);
      if (d >= 3.2 && d <= 3.8) {
        const [r,g,b,a] = gpx(buf, px, py);
        if (a > 10) spx(buf, px, py, r*0.7, g*0.7, b*0.7, a);
      }
    }
  }
  // Yellow-orange center
  drawPetals(buf, 7.5, 5.5, 1.2, 255, 210, 20, 240, 160, 10);
  // Anti-alias around petals
  for (let py = 1; py <= 10; py++) {
    for (let px = 3; px <= 12; px++) {
      const d = Math.sqrt((px-7.5)**2 + (py-5.5)**2);
      if (d > 3.8 && d < 5.0) {
        const [r,g,b,a] = gpx(buf, px, py);
        if (a < 10) softPx(buf, px, py, 168, 28, 28, 180, Math.max(0, (5.0-d)/1.2 * 0.4));
      }
    }
  }
  return buf;
};

// ── 29: dandelion (cross sprite) ──────────────────────────────────────────────
textures['dandelion'] = () => {
  const buf = newPx();
  // Stem
  drawStem(buf, 8, 15, 8, 8, 26, 72, 12, 42, 104, 20);
  // Leaf
  drawStem(buf, 8, 12, 4, 10, 34, 88, 16, 54, 120, 24);
  drawStem(buf, 8, 12, 12, 10, 34, 88, 16, 54, 120, 24);
  // Dandelion head: round fluffy yellow
  drawPetals(buf, 7.5, 5, 4.2, 250, 220, 30, 240, 180, 10);
  // Orange center
  drawPetals(buf, 7.5, 5, 1.4, 255, 160, 10, 240, 120, 5);
  // Petal tips (brighter)
  const rng = makePRNG(2900);
  for (let i = 0; i < 10; i++) {
    const angle = rng() * Math.PI * 2;
    const r = 3.5 + rng() * 0.5;
    const px = 7.5 + Math.cos(angle) * r;
    const py = 5   + Math.sin(angle) * r;
    softPx(buf, Math.round(px), Math.round(py), 255, 240, 80, 255, 0.8);
  }
  // Soft aa fringe
  for (let py = 1; py <= 10; py++) {
    for (let px = 3; px <= 12; px++) {
      const d = Math.sqrt((px-7.5)**2 + (py-5)**2);
      if (d > 4.2 && d < 5.5) {
        softPx(buf, px, py, 248, 212, 40, 180, Math.max(0,(5.5-d)/1.3 * 0.35));
      }
    }
  }
  return buf;
};

// ── 30: fern (cross sprite) ───────────────────────────────────────────────────
textures['fern'] = () => {
  const buf = newPx();
  // Central spine
  drawStem(buf, 8, 15, 8, 1, 26, 68, 12, 44, 110, 20);

  // Fronds spreading left and right — 4 pairs
  const fronds = [
    { y: 4, spread: 5, tilt: -1 },
    { y: 6, spread: 4, tilt: -1 },
    { y: 8, spread: 5, tilt:  1 },
    { y:10, spread: 4, tilt:  1 },
    { y:12, spread: 3, tilt: -1 },
  ];
  for (const { y, spread, tilt } of fronds) {
    // Left frond
    drawStem(buf, 8, y, 8-spread, y+tilt*2, 30,80,14, 50,120,22);
    // Right frond
    drawStem(buf, 8, y, 8+spread, y+tilt*2, 30,80,14, 50,120,22);
    // Sub-frondlets
    for (let f = 1; f <= 2; f++) {
      const fx = 8 - Math.round(spread * f / 3);
      const fy = y + Math.round(tilt * f * 2 / 3);
      softPx(buf, fx-1, fy-1, 44, 106, 18, 255, 0.7);
      softPx(buf, fx+1, fy-1, 44, 106, 18, 255, 0.7);
      const fx2 = 8 + Math.round(spread * f / 3);
      softPx(buf, fx2-1, fy-1, 44, 106, 18, 255, 0.7);
      softPx(buf, fx2+1, fy-1, 44, 106, 18, 255, 0.7);
    }
  }
  return buf;
};

// ── 31: poppy (cross sprite) ──────────────────────────────────────────────────
textures['poppy'] = () => {
  const buf = newPx();
  // Thin stem
  drawStem(buf, 8, 15, 8, 7, 26, 72, 12, 42, 104, 20);
  // Leaf
  drawStem(buf, 8, 12, 5, 11, 34, 88, 16, 54, 120, 24);
  drawStem(buf, 8, 12, 11, 11, 34, 88, 16, 54, 120, 24);

  // Poppy head: 4 rounded red petals in a cross arrangement
  const petalCenters = [
    [7.5, 4.0],  // top
    [7.5, 8.0],  // bottom
    [5.0, 6.0],  // left
    [10.0, 6.0], // right
  ];
  for (const [pcx, pcy] of petalCenters) {
    drawPetals(buf, pcx, pcy, 2.2, 200, 16, 16, 168, 8, 8);
    // Bright inner edge
    softPx(buf, Math.round(pcx), Math.round(pcy), 224, 32, 32, 255, 0.6);
  }
  // Dark veins on petals
  for (const [pcx, pcy] of petalCenters) {
    softPx(buf, Math.round(pcx), Math.round(pcy+1), 140, 8, 8, 255, 0.4);
    softPx(buf, Math.round(pcx)+1, Math.round(pcy), 140, 8, 8, 255, 0.4);
  }
  // Dark center
  drawPetals(buf, 7.5, 6, 1.4, 18, 14, 8, 34, 28, 12);
  // Yellow stamens
  const rng = makePRNG(3100);
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const rx = 7.5 + Math.cos(a) * 1.1, ry = 6 + Math.sin(a) * 1.1;
    softPx(buf, Math.round(rx), Math.round(ry), 240, 200, 20, 255, 0.8);
  }
  return buf;
};

// ─── Write all textures ───────────────────────────────────────────────────────

fs.mkdirSync(OUT_DIR, { recursive: true });

let count = 0;
for (const [name, generate] of Object.entries(textures)) {
  const pixels = generate();
  fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), encodePNG(pixels));
  process.stdout.write(`  ✓  ${name}.png\n`);
  count++;
}

console.log(`\nGenerated ${count} textures → ${OUT_DIR}`);
