// Self-contained chunk generation worker.
// Does NOT import Three.js or the main-thread Chunk class.

import { createNoise2D, createNoise3D } from 'simplex-noise';
import type { NoiseFunction2D, NoiseFunction3D } from 'simplex-noise';

// ─── Constants ────────────────────────────────────────────────────────────────
const CHUNK_W   = 16;
const CHUNK_D   = 16;
const CHUNK_H   = 64;
const CHUNK_VOL = CHUNK_W * CHUNK_D * CHUNK_H;

// BlockType values (must match chunk.ts enum)
const AIR          = 0;
const GRASS        = 1;
const DIRT         = 2;
const STONE        = 3;
const SAND         = 4;
const WATER        = 5;
const WOOD         = 6;
const LEAVES       = 7;
const BEDROCK      = 8;
const GRAVEL       = 10;
const COAL_ORE     = 11;
const IRON_ORE     = 12;
const SNOW_GRASS   = 13;
const BIRCH_WOOD   = 14;
const BIRCH_LEAVES = 15;
const SPRUCE_WOOD  = 16;
const SPRUCE_LEAVES= 17;
const PODZOL       = 18;
const CACTUS       = 19;
const RED_SAND     = 20;
const TALL_GRASS   = 21;
const ROSE         = 22;
const DANDELION    = 23;
const FERN         = 24;
const POPPY        = 25;

const SEA_LEVEL = 18;

// ─── Biome IDs ────────────────────────────────────────────────────────────────
const BIOME_PLAINS        = 0;
const BIOME_FOREST        = 1;
const BIOME_BIRCH_FOREST  = 2;
const BIOME_TAIGA         = 3;
const BIOME_SNOW          = 4;
const BIOME_DESERT        = 5;
const BIOME_MESA          = 6;

// ─── Seeded PRNG ──────────────────────────────────────────────────────────────
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

// ─── Noise instances ──────────────────────────────────────────────────────────
// Re-initialised only when seed changes; workers are reused across chunks.
let cachedSeed  = NaN;
let noise2D:    NoiseFunction2D;
let noise3D:    NoiseFunction3D;
let tempNoise:  NoiseFunction2D; // slow temperature map
let humidNoise: NoiseFunction2D; // slow humidity map

function initNoise(seed: number) {
  if (seed === cachedSeed) return;
  cachedSeed = seed;
  const rng  = mulberry32(seed);
  noise2D    = createNoise2D(rng);
  noise3D    = createNoise3D(rng);
  tempNoise  = createNoise2D(rng);
  humidNoise = createNoise2D(rng);
}

// ─── FBM ─────────────────────────────────────────────────────────────────────
function fbm2D(fn: NoiseFunction2D, x: number, z: number, octaves: number): number {
  let v = 0, amp = 1, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    v    += fn(x * freq, z * freq) * amp;
    norm += amp;
    amp  *= 0.5;
    freq *= 2.0;
  }
  return v / norm;
}

// ─── Biome classification ─────────────────────────────────────────────────────
// temp  ∈ [-1, 1]: cold → hot
// humid ∈ [-1, 1]: dry  → wet
function getBiome(temp: number, humid: number): number {
  if (temp < -0.35) {
    return humid < 0 ? BIOME_SNOW : BIOME_TAIGA;
  }
  if (temp > 0.35) {
    if (humid < -0.25) return BIOME_DESERT;
    if (humid > 0.10)  return BIOME_FOREST;
    return BIOME_MESA;
  }
  // Temperate band
  if (humid < -0.30) return BIOME_PLAINS;
  if (humid > 0.25)  return BIOME_BIRCH_FOREST;
  return BIOME_FOREST;
}

// ─── Column hash for deterministic feature placement ─────────────────────────
function columnHash(wx: number, wz: number, seed: number): number {
  let h = (wx * 1619 + wz * 31337 + seed * 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

// ─── Voxel write helpers ──────────────────────────────────────────────────────
function setV(voxels: Uint8Array, lx: number, ly: number, lz: number, type: number): void {
  if ((lx >>> 0) >= CHUNK_W || (ly >>> 0) >= CHUNK_H || (lz >>> 0) >= CHUNK_D) return;
  voxels[lx + lz * CHUNK_W + ly * CHUNK_W * CHUNK_D] = type;
}

function setVIfAir(voxels: Uint8Array, lx: number, ly: number, lz: number, type: number): void {
  if ((lx >>> 0) >= CHUNK_W || (ly >>> 0) >= CHUNK_H || (lz >>> 0) >= CHUNK_D) return;
  const i = lx + lz * CHUNK_W + ly * CHUNK_W * CHUNK_D;
  if (voxels[i] === AIR) voxels[i] = type;
}

// ─── Tree & feature placement ─────────────────────────────────────────────────

function placeOakTree(
  voxels: Uint8Array, lx: number, surf: number, lz: number, height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setV(voxels, lx, y, lz, WOOD);

  // Rounded canopy: 2-block radius on lower layers, 1-block on upper.
  for (let dy = -1; dy <= 2; dy++) {
    const r = dy >= 1 ? 1 : 2;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue; // trim corners
        setVIfAir(voxels, lx + dx, top + dy, lz + dz, LEAVES);
      }
    }
  }
}

function placeBirchTree(
  voxels: Uint8Array, lx: number, surf: number, lz: number, height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setV(voxels, lx, y, lz, BIRCH_WOOD);

  for (let dy = -1; dy <= 2; dy++) {
    const r = dy >= 1 ? 1 : 2;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        setVIfAir(voxels, lx + dx, top + dy, lz + dz, BIRCH_LEAVES);
      }
    }
  }
}

function placeSpruceTree(
  voxels: Uint8Array, lx: number, surf: number, lz: number, height: number,
): void {
  const top = surf + height;
  for (let y = surf + 1; y <= top; y++) setV(voxels, lx, y, lz, SPRUCE_WOOD);

  // Conical layers: widest at the bottom, tapering to a point.
  // Each layer lives at (top + dy) for dy in [-height+1 .. 1].
  const layerDefs: [dy: number, r: number][] = [
    [1, 0], [0, 1], [-1, 1], [-2, 2], [-3, 2], [-4, 3], [-5, 3],
  ];
  for (const [dy, r] of layerDefs) {
    const ly = top + dy;
    if (ly <= surf) continue;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r >= 3 && Math.abs(dx) === r && Math.abs(dz) === r) continue;
        setVIfAir(voxels, lx + dx, ly, lz + dz, SPRUCE_LEAVES);
      }
    }
  }
}

function placeCactus(
  voxels: Uint8Array, lx: number, surf: number, lz: number, height: number,
): void {
  for (let dy = 1; dy <= height; dy++) {
    setV(voxels, lx, surf + dy, lz, CACTUS);
  }
}

// ─── Main generation ──────────────────────────────────────────────────────────
function generateChunk(cx: number, cz: number, seed: number): Uint8Array {
  initNoise(seed);
  const voxels = new Uint8Array(CHUNK_VOL);

  // ── Pass 1: compute surface height and biome per column ──────────────────
  const surface = new Int32Array(CHUNK_W * CHUNK_D);
  const biomes  = new Uint8Array(CHUNK_W * CHUNK_D);

  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      const wx = cx * CHUNK_W + x;
      const wz = cz * CHUNK_D + z;

      // Very-large-scale biome maps (sampled raw, no FBM needed).
      const temp  = tempNoise(wx / 600, wz / 600);
      const humid = humidNoise(wx / 500 + 200, wz / 500 + 200);
      const biome = getBiome(temp, humid);
      biomes[x + z * CHUNK_W] = biome;

      // Two-scale height: continental plate + local detail.
      const continental = fbm2D(noise2D, wx / 512, wz / 512, 2) * 0.4;
      const detail      = fbm2D(noise2D, wx / 80,  wz / 80,  4) * 0.6;
      const n = continental + detail; // ≈ [-1, 1]
      const t = (n + 1) * 0.5;       // [0, 1]

      let surf: number;
      switch (biome) {
        case BIOME_SNOW:   surf = Math.round(20 + t * 36); break; // [20, 56]
        case BIOME_TAIGA:  surf = Math.round(16 + t * 26); break; // [16, 42]
        case BIOME_DESERT: surf = Math.round(15 + t * 10); break; // [15, 25] — flat dunes
        case BIOME_MESA:   surf = Math.round(22 + t * 10); break; // [22, 32] — plateaus
        case BIOME_PLAINS: surf = Math.round(14 + t * 16); break; // [14, 30] — rolling
        default:           surf = Math.round(14 + t * 26); break; // [14, 40] — forest/birch
      }
      surface[x + z * CHUNK_W] = Math.min(surf, CHUNK_H - 3);
    }
  }

  // ── Pass 2: fill voxels ──────────────────────────────────────────────────
  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      const wx    = cx * CHUNK_W + x;
      const wz    = cz * CHUNK_D + z;
      const surf  = surface[x + z * CHUNK_W];
      const biome = biomes[x + z * CHUNK_W];
      const underwater = surf <= SEA_LEVEL;

      for (let y = 0; y < CHUNK_H; y++) {
        const i = x + z * CHUNK_W + y * CHUNK_W * CHUNK_D;

        // Bedrock floor.
        if (y === 0) { voxels[i] = BEDROCK; continue; }

        if (y < surf - 3) {
          // ── Deep stone + caves + ores ────────────────────────────────────
          const cave = noise3D(wx / 16, y / 10, wz / 16);
          if (cave > 0.62) continue; // air (cave)

          if (y < 30) {
            if (noise3D(wx / 5, y / 5 + 50, wz / 5) > 0.76) {
              voxels[i] = COAL_ORE; continue;
            }
          }
          if (y < 20) {
            if (noise3D(wx / 4, y / 4 + 100, wz / 4) > 0.82) {
              voxels[i] = IRON_ORE; continue;
            }
          }
          voxels[i] = STONE;
          continue;
        }

        if (y < surf) {
          // ── Sub-surface fill ─────────────────────────────────────────────
          if (underwater) {
            // Seafloor: gravel patches under water, otherwise sand.
            const gv = noise2D(wx / 10 + 500, wz / 10 + 500);
            voxels[i] = gv > 0.15 ? GRAVEL : SAND;
          } else {
            switch (biome) {
              case BIOME_DESERT: voxels[i] = SAND;    break;
              case BIOME_MESA:   voxels[i] = RED_SAND; break;
              default:           voxels[i] = DIRT;    break;
            }
          }
          continue;
        }

        if (y === surf) {
          // ── Surface block ─────────────────────────────────────────────────
          if (underwater) {
            voxels[i] = (biome === BIOME_MESA) ? RED_SAND : SAND;
          } else {
            switch (biome) {
              case BIOME_SNOW:   voxels[i] = SNOW_GRASS; break;
              case BIOME_TAIGA:  voxels[i] = PODZOL;     break;
              case BIOME_DESERT: voxels[i] = SAND;       break;
              case BIOME_MESA:   voxels[i] = RED_SAND;   break;
              default:           voxels[i] = GRASS;      break;
            }
          }
          continue;
        }

        // ── Above surface: water fill ──────────────────────────────────────
        if (y <= SEA_LEVEL) voxels[i] = WATER;
        // else remains AIR (Uint8Array default = 0)
      }
    }
  }

  // ── Pass 3: trees and surface features ──────────────────────────────────
  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      const wx    = cx * CHUNK_W + x;
      const wz    = cz * CHUNK_D + z;
      const surf  = surface[x + z * CHUNK_W];
      const biome = biomes[x + z * CHUNK_W];

      // No features underwater.
      if (surf <= SEA_LEVEL) continue;

      const hash = columnHash(wx, wz, seed);
      const r1   = (hash & 0xFFFF)         / 0xFFFF; // placement probability
      const r2   = ((hash >>> 16) & 0xFFFF) / 0xFFFF; // height jitter

      switch (biome) {
        case BIOME_FOREST:
          if (r1 < 0.055) placeOakTree(voxels, x, surf, z, 4 + Math.floor(r2 * 3));
          break;
        case BIOME_BIRCH_FOREST:
          if (r1 < 0.065) placeBirchTree(voxels, x, surf, z, 5 + Math.floor(r2 * 3));
          break;
        case BIOME_TAIGA:
          if (r1 < 0.070) placeSpruceTree(voxels, x, surf, z, 6 + Math.floor(r2 * 4));
          break;
        case BIOME_SNOW:
          if (r1 < 0.035) placeSpruceTree(voxels, x, surf, z, 5 + Math.floor(r2 * 4));
          break;
        case BIOME_PLAINS:
          if (r1 < 0.012) placeOakTree(voxels, x, surf, z, 4 + Math.floor(r2 * 2));
          break;
        case BIOME_DESERT:
          if (r1 < 0.018) placeCactus(voxels, x, surf, z, 1 + Math.floor(r2 * 3));
          break;
        // BIOME_MESA: no vegetation
      }

      // ── Decorative flora (flowers + tall grass) ────────────────────────────
      // Only on grassy biomes, only where there's no tree above.
      if (biome === BIOME_PLAINS || biome === BIOME_FOREST || biome === BIOME_BIRCH_FOREST) {
        // Check that the block above the surface is still air (no tree placed here).
        const aboveSurf = surf + 1;
        if (aboveSurf < CHUNK_H && voxels[x + z * CHUNK_W + aboveSurf * CHUNK_W * CHUNK_D] === AIR) {
          const rng3 = columnHash(wx + 7919, wz + 6271, seed);
          const p = (rng3 & 0xFF) / 255;
          if (p < 0.10) {
            // Pick flora type based on a second hash nibble
            const kind = (rng3 >>> 8) & 0x7;
            let flora: number;
            if      (kind < 3) flora = TALL_GRASS;
            else if (kind < 4) flora = ROSE;
            else if (kind < 5) flora = DANDELION;
            else if (kind < 6) flora = FERN;
            else               flora = POPPY;
            voxels[x + z * CHUNK_W + aboveSurf * CHUNK_W * CHUNK_D] = flora;
          }
        }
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
  (self as unknown as Worker).postMessage(
    { cx, cz, buffer: voxels.buffer },
    [voxels.buffer],
  );
};
