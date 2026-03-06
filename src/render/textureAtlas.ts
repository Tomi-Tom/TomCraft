import * as THREE from 'three';

// ─── Atlas layout ──────────────────────────────────────────────────────────────
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 5;
const S = 16; // tile size in pixels

// Tile index → name (same order as before, mesher/renderer rely on these indices)
export const TILE_NAMES = [
  // Row 0
  'grass_top', 'grass_side', 'dirt', 'stone', 'sand', 'water', 'wood_top', 'wood_side',
  // Row 1
  'leaves', 'bedrock', 'cobblestone', 'gravel', 'coal_ore', 'iron_ore', 'snow_top', 'snow_side',
  // Row 2
  'birch_top', 'birch_side', 'birch_leaves', 'spruce_top', 'spruce_side', 'spruce_leaves',
  'podzol_top', 'podzol_side',
  // Row 3
  'cactus_top', 'cactus_side', 'red_sand', 'tall_grass', 'rose', 'dandelion', 'fern', 'poppy',
  // Row 4
  'oak_planks', 'glass', 'sandstone', 'stone_bricks', 'crafting_table_top', 'crafting_table_side',
  // Slots 38–39
  'gold_ore', 'diamond_ore',
];

// ─── Seamless PRNG ─────────────────────────────────────────────────────────────
// Uses (x & 15, y & 15) → same output for any (x+16k, y+16k): seamless by construction.
function rng(x: number, y: number, seed = 0): number {
  let v = ((x & 15) * 374761393) ^ ((y & 15) * 1482907) ^ (seed * 2654435769);
  v = Math.imul(v ^ (v >>> 13), 0x85ebca77);
  v = Math.imul(v ^ (v >>> 16), 0xc2b2ae3d);
  return ((v ^ (v >>> 13)) >>> 0) / 0x100000000;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v) | 0;

// ─── Tile drawing helper ───────────────────────────────────────────────────────
type P = (x: number, y: number, r: number, g: number, b: number, a?: number) => void;

function tile(draw: (p: P) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const id  = ctx.createImageData(S, S);
  const d   = id.data;
  const p: P = (x, y, r, g, b, a = 255) => {
    const i = (y * S + x) << 2;
    d[i] = clamp(r); d[i+1] = clamp(g); d[i+2] = clamp(b); d[i+3] = clamp(a);
  };
  draw(p);
  ctx.putImageData(id, 0, 0);
  return c;
}

// Stone-like base: mostly uniform gray with scattered dark specks
function stoneNoise(R: number, G: number, B: number, seed: number) {
  return (p: P) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n  = rng(x, y, seed);
      const n2 = rng(x, y, seed + 1000);
      if      (n  < 0.04) p(x, y, R - 62, G - 62, B - 62);
      else if (n2 < 0.09) p(x, y, R - 28, G - 28, B - 28);
      else if (n2 > 0.92) p(x, y, R + 18, G + 18, B + 18);
      else { const v = (rng(x, y, seed + 2000) * 2 - 1) * 14; p(x, y, R + v, G + v, B + v); }
    }
  };
}

// Log-top rings (used for oak/birch/spruce tops)
function logTop(lightR: number, lightG: number, lightB: number,
                darkR:  number, darkG:  number, darkB:  number, seed: number) {
  return (p: P) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dist = Math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2);
      const ring = (dist * 1.15 + rng(x, y, seed) * 0.4) % 2;
      const n = (rng(x, y, seed + 100) * 2 - 1) * 12;
      if (ring < 0.35) p(x, y, darkR  + n * 0.4, darkG  + n * 0.4, darkB  + n * 0.3);
      else             p(x, y, lightR + n * 0.7, lightG + n * 0.8, lightB + n * 0.5);
    }
  };
}

// Log side bark (seamless: dark lines at x == 4 and x == 12, stone tiles on both sides)
function logSide(lightR: number, lightG: number, lightB: number,
                 darkR:  number, darkG:  number, darkB:  number, seed: number) {
  return (p: P) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // Dark bark lines at x=4 and x=12 (symmetric → x=0 and x=15 are both "light")
      if (x === 4 || x === 12) {
        p(x, y, darkR, darkG, darkB);
      } else if (x === 3 || x === 5 || x === 11 || x === 13) {
        // Transition pixel
        const n = rng(x, y, seed) * 14;
        p(x, y, (lightR + darkR) / 2 + n, (lightG + darkG) / 2 + n * 0.8, (lightB + darkB) / 2 + n * 0.5);
      } else {
        const n = (rng(x, y, seed + 1) * 2 - 1) * 12;
        p(x, y, lightR + n, lightG + n * 0.8, lightB + n * 0.5);
      }
    }
  };
}

// Leaves: mostly opaque dappled green, ~12% transparent holes
function leavesGen(R: number, G: number, B: number, seed: number) {
  return (p: P) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n  = rng(x, y, seed);
      const n2 = rng(x, y, seed + 500);
      if (n < 0.12) { p(x, y, 0, 0, 0, 0); continue; }
      const v = (n2 * 2 - 1) * 22;
      p(x, y, R + v * 0.6, G + v, B + v * 0.4);
    }
  };
}

// Staggered brick / cobblestone mortar helper.
// Horizontal mortar at y%8 == 7 (y=7 and y=15 inside a 16px tile → tiles seamlessly).
// Vertical mortar: group A rows (y>>3 & 1 == 0): mortar at x%8 == 2  → x=2, x=10
//                 group B rows (y>>3 & 1 == 1): mortar at x%8 == 6  → x=6, x=14
// Neither x=0 nor x=15 ever falls on these positions (0%8=0, 15%8=7) → seamless seams.
function isMortar(x: number, y: number): boolean {
  if (y % 8 === 7) return true;
  const groupB = (y >> 3) & 1;
  return groupB ? (x % 8 === 6) : (x % 8 === 2);
}

// Same but for stone bricks: wider stones, group A uses single center split at x==7,
// group B uses x==3 and x==11. x=0 and x=15 are never mortar → seamless.
function isBrickMortar(x: number, y: number): boolean {
  if (y % 8 === 7) return true;
  const groupB = (y >> 3) & 1;
  return groupB ? (x === 3 || x === 11) : (x === 7);
}

// ─── Tile generators ──────────────────────────────────────────────────────────

const TILES: Record<string, () => HTMLCanvasElement> = {

  // ── Terrain ──────────────────────────────────────────────────────────────────

  grass_top: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n  = rng(x, y, 1);
      const n2 = rng(x, y, 2);
      const bright = n < 0.18 ? -18 : n > 0.82 ? 14 : (n * 2 - 1) * 10;
      p(x, y, 89 + bright * 0.55, 148 + bright, 55 + bright * 0.3);
      if (n2 < 0.05) p(x, y, 64, 112, 36); // occasional dark patch
    }
  }),

  grass_side: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (y <= 2) {
        // Solid green strip (fixed height = 3px → seamless horizontally)
        const n = (rng(x, y, 3) * 2 - 1) * 10;
        p(x, y, 89 + n * 0.5, 148 + n, 55 + n * 0.3);
      } else if (y === 3) {
        // Transition row: greenish dirt
        const n = rng(x, y, 4) * 12;
        p(x, y, 110 + n, 130 + n, 70 + n * 0.5);
      } else {
        // Dirt
        const n = (rng(x, y, 5) * 2 - 1) * 18;
        p(x, y, 134 + n, 96 + n * 0.75, 67 + n * 0.55);
      }
    }
  }),

  dirt: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n  = rng(x, y, 10);
      const n2 = rng(x, y, 11);
      if (n2 < 0.05) p(x, y, 100, 70, 46);
      else { const v = (n * 2 - 1) * 18; p(x, y, 134 + v, 96 + v * 0.75, 67 + v * 0.55); }
    }
  }),

  stone: () => tile(stoneNoise(158, 158, 158, 20)),

  sand: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = (rng(x, y, 30) * 2 - 1) * 14;
      p(x, y, 219 + n, 194 + n * 0.9, 119 + n * 0.6);
    }
  }),

  water: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // Subtle diagonal wave highlight
      const wave  = (Math.sin((x - y * 0.6) * 0.7) * 0.5 + 0.5) * 22;
      const n     = rng(x, y, 40) * 8;
      p(x, y, 44 + wave * 0.3 + n, 102 + wave * 0.5 + n, 176 + wave * 0.25 + n * 0.5);
    }
  }),

  wood_top:    () => tile(logTop(163, 133, 79,  101, 73,  35,  50)),
  wood_side:   () => tile(logSide(162, 129, 75,  71,  51,  28,  60)),

  leaves:      () => tile(leavesGen(57, 115, 38, 70)),

  bedrock: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = rng(x, y, 80);
      if      (n < 0.14) p(x, y, 32, 32, 32);
      else if (n < 0.30) p(x, y, 68, 68, 68);
      else               p(x, y, 52, 52, 52);
    }
  }),

  cobblestone: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (isMortar(x, y)) {
        const n = rng(x, y, 90) * 12;
        p(x, y, 70 + n, 70 + n, 70 + n);
      } else {
        const n  = rng(x, y, 91);
        const n2 = rng(x, y, 92);
        if      (n < 0.05) p(x, y, 98,  98,  98);
        else { const v = (n2 * 2 - 1) * 20; p(x, y, 153 + v, 153 + v, 153 + v); }
      }
    }
  }),

  gravel: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // Large patches (4×4 cells) determine base shade, fine noise on top
      const patch = rng(x >> 2, y >> 2, 100);
      const base  = 94 + patch * 64;
      const n     = (rng(x, y, 101) * 2 - 1) * 16;
      p(x, y, base + n, base + n - 2, base + n - 5);
    }
  }),

  coal_ore: () => tile(p => {
    // Stone base
    stoneNoise(158, 158, 158, 20)(p);
    // Overlay coal deposits (two rounded blobs)
    const blob = (cx: number, cy: number, r: number, seed: number) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
        const jitter = rng(x, y, seed) * 1.2;
        if (d < r - 0.5 + jitter) p(x, y, 22, 22, 22);
        else if (d < r + 0.5 + jitter) p(x, y, 58, 58, 58);
      }
    };
    blob(4,  4,  3.2, 110);
    blob(11, 11, 2.8, 111);
  }),

  iron_ore: () => tile(p => {
    stoneNoise(158, 158, 158, 20)(p);
    const blob = (cx: number, cy: number, r: number, seed: number) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
        const j = rng(x, y, seed) * 1.2;
        if (d < r - 0.5 + j) {
          const n = rng(x, y, seed + 50) * 30;
          p(x, y, 196 + n, 138 + n * 0.6, 82 + n * 0.3);
        }
      }
    };
    blob(5,  3,  3.0, 120);
    blob(11, 11, 2.6, 121);
  }),

  snow_top: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = rng(x, y, 130) * 14;
      p(x, y, 234 + n * 0.5, 237 + n * 0.5, 244 + n * 0.3);
    }
  }),

  snow_side: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (y <= 2) {
        const n = rng(x, y, 131) * 12;
        p(x, y, 232 + n * 0.5, 236 + n * 0.5, 244 + n * 0.3);
      } else {
        const n = (rng(x, y, 132) * 2 - 1) * 18;
        p(x, y, 134 + n, 96 + n * 0.75, 67 + n * 0.55);
      }
    }
  }),

  // ── Wood variants ─────────────────────────────────────────────────────────────

  birch_top:  () => tile(logTop(210, 196, 152,  135, 110, 60,  140)),
  birch_side: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = rng(x, y, 150);
      // Characteristic black lenticel marks every ~3 rows, random x span
      const row  = y >> 2;
      const markX = (rng(row, 0, 152) * 10 + 3) | 0;
      const markW = (rng(row, 1, 153) * 6  + 3) | 0;
      const inMark = x >= markX && x < markX + markW && (y & 3) >= 2 && rng(row, 2, 154) < 0.55;
      if (inMark) {
        p(x, y, 30, 25, 20);
      } else {
        const stripe = Math.sin(x * 0.9) * 8;
        const v = (n * 2 - 1) * 10 + stripe;
        p(x, y, 218 + v, 208 + v * 0.9, 168 + v * 0.6);
      }
    }
  }),

  birch_leaves:  () => tile(leavesGen(138, 178, 100, 160)),
  spruce_top:    () => tile(logTop(100, 73, 42,   52, 34, 18, 170)),
  spruce_side:   () => tile(logSide(92, 67, 40,   40, 26, 14, 180)),
  spruce_leaves: () => tile(leavesGen(44, 78,  30, 190)),

  podzol_top: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n  = rng(x, y, 200);
      const n2 = rng(x, y, 201);
      if (n2 < 0.06) p(x, y, 75, 48, 22);
      else { const v = (n * 2 - 1) * 16; p(x, y, 108 + v, 74 + v * 0.65, 36 + v * 0.35); }
    }
  }),

  podzol_side: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (y <= 2) {
        const n = rng(x, y, 202) * 14;
        p(x, y, 108 + n, 74 + n * 0.65, 36 + n * 0.35);
      } else {
        const n = (rng(x, y, 203) * 2 - 1) * 18;
        p(x, y, 134 + n, 96 + n * 0.75, 67 + n * 0.55);
      }
    }
  }),

  // ── Desert / cactus ──────────────────────────────────────────────────────────

  cactus_top: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dist = Math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2);
      const n = rng(x, y, 210) * 14;
      if (dist < 3.5) p(x, y, 90 + n, 162 + n, 60 + n * 0.5);
      else            p(x, y, 56 + n, 120 + n, 38 + n * 0.4);
    }
  }),

  cactus_side: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const stripe = (x % 4 === 1 || x % 4 === 2);
      const n = rng(x, y, 220) * 14;
      if (stripe) p(x, y, 82 + n, 148 + n, 50 + n * 0.4);
      else        p(x, y, 56 + n, 116 + n, 36 + n * 0.35);
    }
  }),

  red_sand: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = (rng(x, y, 230) * 2 - 1) * 16;
      p(x, y, 190 + n, 96 + n * 0.45, 38 + n * 0.25);
    }
  }),

  // ── Sprites (transparent cross-shaped plants) ─────────────────────────────────

  tall_grass: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p(x, y, 0, 0, 0, 0);
    const blade = (sx: number, curve: number, seed: number) => {
      for (let y = 3; y < S; y++) {
        const fx = clamp(sx + ((S - 1 - y) * curve * 0.07) | 0);
        const n = rng(fx, y, seed) * 28;
        p(fx, y, 48 + n * 0.6, 128 + n, 28 + n * 0.35, 255);
        if (fx > 0) p(fx - 1, y, 44 + n * 0.5, 115 + n, 25 + n * 0.3, 170);
      }
    };
    blade(4, -2, 240);
    blade(8,  2, 241);
    blade(11, -1, 242);
  }),

  rose: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p(x, y, 0, 0, 0, 0);
    // Stem
    for (let y = 7; y < S; y++) { p(7, y, 52, 116, 32, 255); p(8, y, 52, 116, 32, 255); }
    // Leaves on stem
    p(5, 9, 52, 128, 35, 255); p(4, 10, 52, 128, 35, 255);
    p(10, 8, 52, 128, 35, 255); p(11, 9, 52, 128, 35, 255);
    // Petals (5-petal rounded bloom)
    for (let py = 1; py <= 7; py++) for (let px = 4; px <= 11; px++) {
      const d = (px - 7.5) ** 2 + (py - 4.5) ** 2;
      if (d < 10) {
        const n = rng(px, py, 243) * 30;
        p(px, py, 192 + n, 28 + n * 0.4, 28 + n * 0.4, 255);
      }
    }
    // Sepal
    p(7, 7, 36, 98, 24, 255); p(8, 7, 36, 98, 24, 255);
  }),

  dandelion: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p(x, y, 0, 0, 0, 0);
    for (let y = 7; y < S; y++) { p(7, y, 52, 116, 32, 255); p(8, y, 52, 116, 32, 255); }
    // Round yellow head
    for (let py = 1; py <= 8; py++) for (let px = 4; px <= 11; px++) {
      const d = (px - 7.5) ** 2 + (py - 4.5) ** 2;
      if (d < 14) {
        const n = rng(px, py, 244) * 22;
        const core = d < 4;
        p(px, py, core ? 175 + n * 0.5 : 228 + n * 0.4, core ? 148 + n * 0.5 : 206 + n * 0.5, core ? 18 : 28 + n * 0.4, 255);
      }
    }
  }),

  fern: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p(x, y, 0, 0, 0, 0);
    for (let y = 4; y < S; y++) p(8, y, 48, 108, 30, 255);
    // Side fronds alternating left/right
    const frond = (startX: number, startY: number, dir: number, len: number, seed: number) => {
      for (let i = 0; i < len; i++) {
        const fx = startX + dir * i;
        const fy = startY + i;
        if (fx < 0 || fx >= S || fy >= S) break;
        const n = rng(fx, fy, seed) * 24;
        p(fx, fy, 44 + n * 0.6, 108 + n, 28 + n * 0.35, 255);
        // Feather
        if (fx + dir >= 0 && fx + dir < S) p(fx + dir, fy, 38 + n * 0.5, 96 + n * 0.9, 24 + n * 0.3, 200);
      }
    };
    frond(7, 5, -1, 4, 245); frond(7, 9,  -1, 3, 246);
    frond(9, 6,  1, 4, 247); frond(9, 10,  1, 3, 248);
  }),

  poppy: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p(x, y, 0, 0, 0, 0);
    for (let y = 7; y < S; y++) { p(7, y, 52, 116, 32, 255); p(8, y, 52, 116, 32, 255); }
    // 4 rounded petals
    const petal = (cx: number, cy: number, seed: number) => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx * 1.2 + dy * dy < 5) {
          const n = rng(cx + dx, cy + dy, seed) * 35;
          p(cx + dx, cy + dy, 200 + n, 18 + n * 0.3, 18 + n * 0.3, 255);
        }
      }
    };
    petal(5, 4, 249); petal(10, 4, 250); petal(7, 2, 251); petal(7, 6, 252);
    // Black center
    p(7, 4, 18, 14, 14, 255); p(8, 4, 18, 14, 14, 255);
    p(7, 5, 18, 14, 14, 255); p(8, 5, 18, 14, 14, 255);
  }),

  // ── Craftable / decorative ────────────────────────────────────────────────────

  oak_planks: () => tile(p => {
    // Horizontal boards: dark separator at y%8==7 (seamless vertical tiling).
    // Staggered vertical seam: group A (y>>3 even) at x==7; group B at x==3 and x==11.
    // x=0 and x=15 are NEVER seam pixels → no visible x-seam.
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const hLine   = y % 8 === 7;
      const groupB  = (y >> 3) & 1;
      const vSeam   = groupB ? (x === 3 || x === 11) : (x === 7);
      const n = rng(x, y, 250);
      if (hLine || vSeam) {
        p(x, y, 118, 82, 44);
      } else {
        const grain = Math.sin((y % 8) * 0.9) * 6;
        const v = (n * 2 - 1) * 14 + grain;
        p(x, y, 196 + v * 0.65, 142 + v * 0.75, 82 + v * 0.45);
      }
    }
  }),

  glass: () => tile(p => {
    // Transparent center, gray border, glare in top-left
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const edge  = x === 0 || x === S - 1 || y === 0 || y === S - 1;
      const edge2 = x === 1 || x === S - 2 || y === 1 || y === S - 2;
      if (edge) {
        p(x, y, 158, 172, 182, 225);
      } else if (edge2) {
        p(x, y, 185, 200, 212, 185);
      } else {
        // Diagonal glare: bright streak in top-left corner
        const glare = (x < 5 && y < 5) ? (5 - x) * (5 - y) * 5 : 0;
        p(x, y, 188, 208, 224, 38 + glare * 2);
      }
    }
  }),

  sandstone: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = (rng(x, y, 260) * 2 - 1) * 12;
      // Subtle horizontal layering: slightly darker every 4th row
      const layer = y % 4 === 3;
      if (layer) p(x, y, 188 + n * 0.5, 168 + n * 0.5, 102 + n * 0.35);
      else       p(x, y, 216 + n,        196 + n,        122 + n * 0.55);
    }
  }),

  stone_bricks: () => tile(p => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (isBrickMortar(x, y)) {
        const n = rng(x, y, 270) * 10;
        p(x, y, 84 + n, 84 + n, 84 + n);
      } else {
        const n  = rng(x, y, 271);
        const n2 = rng(x, y, 272);
        if      (n  < 0.04) p(x, y, 90,  90,  90);
        else if (n2 < 0.08) p(x, y, 110, 110, 110);
        else if (n2 > 0.92) p(x, y, 155, 155, 155);
        else { const v = (rng(x, y, 273) * 2 - 1) * 12; p(x, y, 138 + v, 138 + v, 138 + v); }
      }
    }
  }),

  crafting_table_top: () => tile(p => {
    // Oak planks base
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = (rng(x, y, 280) * 2 - 1) * 12;
      p(x, y, 196 + n * 0.65, 142 + n * 0.75, 82 + n * 0.45);
    }
    // Plank separator lines
    for (let i = 0; i < S; i++) { p(i, 7, 118, 82, 44); p(i, 8, 118, 82, 44); }
    p(7, 0, 118, 82, 44); p(7, 1, 118, 82, 44); p(7, 2, 118, 82, 44);
    p(7, 3, 118, 82, 44); p(7, 4, 118, 82, 44); p(7, 5, 118, 82, 44); p(7, 6, 118, 82, 44);
    p(8, 0, 118, 82, 44); p(8, 1, 118, 82, 44); p(8, 2, 118, 82, 44);
    p(8, 3, 118, 82, 44); p(8, 4, 118, 82, 44); p(8, 5, 118, 82, 44); p(8, 6, 118, 82, 44);
    p(7, 9, 118, 82, 44); p(7, 10, 118, 82, 44); p(7, 11, 118, 82, 44);
    p(7, 12, 118, 82, 44); p(7, 13, 118, 82, 44); p(7, 14, 118, 82, 44); p(7, 15, 118, 82, 44);
    p(8, 9, 118, 82, 44); p(8, 10, 118, 82, 44); p(8, 11, 118, 82, 44);
    p(8, 12, 118, 82, 44); p(8, 13, 118, 82, 44); p(8, 14, 118, 82, 44); p(8, 15, 118, 82, 44);
    // Crafting grid overlay (dark lines at quadrant borders)
    for (let i = 3; i <= 12; i++) {
      p(i, 3, 80, 54, 26); p(i, 12, 80, 54, 26); // horizontal grid
      p(3, i, 80, 54, 26); p(12, i, 80, 54, 26);  // vertical grid
    }
  }),

  gold_ore: () => tile(p => {
    stoneNoise(158, 158, 158, 20)(p);
    const blob = (cx: number, cy: number, r: number, seed: number) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
        const j = rng(x, y, seed) * 1.2;
        if (d < r - 0.5 + j) {
          const n = rng(x, y, seed + 50) * 24;
          p(x, y, 210 + n * 0.3, 168 + n * 0.4, 30 + n * 0.2); // golden yellow
        }
      }
    };
    blob(4,  5,  3.2, 130);
    blob(11, 10, 2.8, 131);
  }),

  diamond_ore: () => tile(p => {
    stoneNoise(158, 158, 158, 20)(p);
    const blob = (cx: number, cy: number, r: number, seed: number) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
        const j = rng(x, y, seed) * 1.0;
        if (d < r - 0.5 + j) {
          const n = rng(x, y, seed + 50) * 28;
          p(x, y, 48 + n * 0.3, 196 + n * 0.2, 210 + n * 0.2); // cyan/aqua
        }
      }
    };
    blob(5,  4,  2.8, 140);
    blob(11, 11, 2.4, 141);
  }),

  crafting_table_side: () => tile(p => {
    // Oak planks base
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const hLine  = y % 8 === 7;
      const groupB = (y >> 3) & 1;
      const vSeam  = groupB ? (x === 3 || x === 11) : (x === 7);
      const n = rng(x, y, 290);
      if (hLine || vSeam) p(x, y, 118, 82, 44);
      else {
        const v = (n * 2 - 1) * 14;
        p(x, y, 196 + v * 0.65, 142 + v * 0.75, 82 + v * 0.45);
      }
    }
    // Dark bordered rectangle (crafting emblem on side)
    for (let y = 3; y <= 11; y++) for (let x = 3; x <= 12; x++) {
      const border = x === 3 || x === 12 || y === 3 || y === 11;
      if (border) p(x, y, 92, 60, 28);
    }
    // Inner lines of crafting cross
    for (let i = 5; i <= 10; i++) { p(i, 6, 108, 74, 36); p(i, 8, 108, 74, 36); }
    for (let i = 4; i <=  9; i++) { p(6, i, 108, 74, 36); p(9, i, 108, 74, 36); }
  }),
};

// ─── Atlas assembly ────────────────────────────────────────────────────────────
export async function buildTextureAtlas(): Promise<THREE.CanvasTexture> {
  const canvas = document.createElement('canvas');
  canvas.width  = S * ATLAS_COLS;
  canvas.height = S * ATLAS_ROWS;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < TILE_NAMES.length; i++) {
    const name = TILE_NAMES[i];
    const gen  = TILES[name];
    if (!gen) { console.warn(`[textureAtlas] missing generator: ${name}`); continue; }
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    ctx.drawImage(gen(), col * S, row * S, S, S);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter       = THREE.NearestFilter;
  tex.minFilter       = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY           = false;
  return tex;
}
