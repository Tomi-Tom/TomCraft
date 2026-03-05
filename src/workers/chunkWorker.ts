// Self-contained chunk generation worker.
// Intentionally does NOT import Three.js or the main-thread Chunk class —
// only simplex-noise (DOM-free, safe in workers) and inline constants.

import { createNoise2D, createNoise3D } from 'simplex-noise';
import type { NoiseFunction2D, NoiseFunction3D } from 'simplex-noise';

// ─── Inline chunk constants ───────────────────────────────────────────────────
const CHUNK_W  = 16;
const CHUNK_D  = 16;
const CHUNK_H  = 64;
const CHUNK_VOL = CHUNK_W * CHUNK_D * CHUNK_H;

// BlockType values (matches the enum in chunk.ts)
const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, SAND = 4, WATER = 5, BEDROCK = 8;

const SEA_LEVEL = 18;

// ─── Seeded PRNG (same mulberry32 as noise.ts for consistency) ─────────────
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

// ─── Cached noise instances ───────────────────────────────────────────────────
// Re-initialise only when the seed changes (workers are reused across chunks).
let cachedSeed = NaN;
let noise2D: NoiseFunction2D;
let noise3D: NoiseFunction3D;

function initNoise(seed: number) {
  if (seed === cachedSeed) return;
  cachedSeed = seed;
  const rng = mulberry32(seed);
  noise2D = createNoise2D(rng);
  noise3D = createNoise3D(rng);
}

// ─── Noise helpers ────────────────────────────────────────────────────────────

function fbm2D(x: number, z: number, octaves: number): number {
  let v = 0, amp = 1, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    v    += noise2D(x * freq, z * freq) * amp;
    norm += amp;
    amp  *= 0.5;
    freq *= 2.0;
  }
  return v / norm;
}

// ─── Terrain generation ────────────────────────────────────────────────────────

function generateChunk(cx: number, cz: number, seed: number): Uint8Array {
  initNoise(seed);
  const voxels = new Uint8Array(CHUNK_VOL);

  // Pre-compute surface height for every XZ column in this chunk.
  const surface = new Int32Array(CHUNK_W * CHUNK_D);
  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      const wx = cx * CHUNK_W + x;
      const wz = cz * CHUNK_D + z;
      // Two-scale FBM: large continents + local detail.
      const continental = fbm2D(wx / 512, wz / 512, 2) * 0.4;
      const detail      = fbm2D(wx / 80,  wz / 80,  4) * 0.6;
      const n = continental + detail; // roughly [-1, 1]
      surface[x + z * CHUNK_W] = Math.round(14 + ((n + 1) * 0.5) * 26); // [14, 40]
    }
  }

  // Fill voxels column by column (x-z outer, y inner for cache-friendliness).
  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      const wx   = cx * CHUNK_W + x;
      const wz   = cz * CHUNK_D + z;
      const surf = surface[x + z * CHUNK_W];

      for (let y = 0; y < CHUNK_H; y++) {
        const idx = x + z * CHUNK_W + y * CHUNK_W * CHUNK_D;

        if (y === 0) {
          voxels[idx] = BEDROCK;
          continue;
        }

        if (y < surf - 3) {
          // Cave generation using 3-D noise — threshold 0.62 gives ~15% void.
          const cave = noise3D(wx / 16, y / 10, wz / 16);
          voxels[idx] = cave > 0.62 ? AIR : STONE;
          continue;
        }

        if (y < surf) {
          // Sub-surface: dirt normally, sand near sea level.
          voxels[idx] = surf <= SEA_LEVEL + 1 ? SAND : DIRT;
          continue;
        }

        if (y === surf) {
          // Surface block.
          if (surf <= SEA_LEVEL)     voxels[idx] = SAND;   // sandy seabed / beach
          else                       voxels[idx] = GRASS;
          continue;
        }

        // Above surface: air or water fill.
        if (y <= SEA_LEVEL && surf < y) {
          voxels[idx] = WATER;
        }
        // else stays AIR (default Uint8Array value = 0)
      }
    }
  }

  return voxels;
}

// ─── Worker message handler ───────────────────────────────────────────────────

interface WorkerRequest {
  cx:   number;
  cz:   number;
  seed: number;
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { cx, cz, seed } = e.data;
  const voxels = generateChunk(cx, cz, seed);
  // Transfer the buffer zero-copy — avoids serialisation cost.
  (self as unknown as Worker).postMessage(
    { cx, cz, buffer: voxels.buffer },
    [voxels.buffer],
  );
};
