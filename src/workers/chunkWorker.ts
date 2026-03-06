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
const GOLD_ORE     = 38;
const DIAMOND_ORE  = 39;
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
const COBBLESTONE      = 9;
const OAK_PLANKS       = 26;
const GLASS            = 27;
const SANDSTONE        = 28;
const STONE_BRICKS     = 29;
const CRAFTING_TABLE_ID = 30;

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
let caveNoise:  NoiseFunction3D; // independent cave worm noise
let tempNoise:  NoiseFunction2D;
let humidNoise: NoiseFunction2D;

function initNoise(seed: number) {
  if (seed === cachedSeed) return;
  cachedSeed = seed;
  const rng  = mulberry32(seed);
  noise2D    = createNoise2D(rng);
  noise3D    = createNoise3D(rng);
  caveNoise  = createNoise3D(rng); // seeded after noise3D → independent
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

// ─── Structure generators ─────────────────────────────────────────────────────
//
// All functions use LOCAL chunk coords (lx, lz ∈ [0..15]) as the anchor.
// setV bounds-checks silently, so blocks outside 16×16 are just skipped.
// Anchors are kept within [4..11], so ±3 = [1..14] — fully in-bounds.

/** Desert well: 3×3 sandstone frame with water in the centre. */
function placeWell(voxels: Uint8Array, lx: number, surf: number, lz: number): void {
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      setV(voxels, lx + dx, surf, lz + dz, dx === 0 && dz === 0 ? WATER : SANDSTONE);
    }
  }
  for (const [dx, dz] of [[-1,-1],[-1,1],[1,-1],[1,1]] as [number,number][]) {
    setV(voxels, lx + dx, surf + 1, lz + dz, SANDSTONE);
    setV(voxels, lx + dx, surf + 2, lz + dz, SANDSTONE);
  }
  for (let dx = -1; dx <= 1; dx++) setV(voxels, lx + dx, surf + 3, lz,     SANDSTONE);
  for (let dz = -1; dz <= 1; dz++) setV(voxels, lx,     surf + 3, lz + dz, SANDSTONE);
}

/** Desert temple: four-step sandstone pyramid 7×7 → 1×1 with a hidden chamber. */
function placeDesertTemple(voxels: Uint8Array, lx: number, surf: number, lz: number): void {
  for (let li = 0; li < 4; li++) {
    const r = 3 - li;
    const y = surf + li;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        setV(voxels, lx + dx, y, lz + dz, SANDSTONE);
      }
    }
  }
  // Hollow chamber under base
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      setV(voxels, lx + dx, surf - 1, lz + dz, AIR);
      setV(voxels, lx + dx, surf - 2, lz + dz, AIR);
    }
  }
  setV(voxels, lx, surf - 1, lz, CRAFTING_TABLE_ID);
}

/** Plains ruin: 5×5 broken stone-brick walls, cobblestone floor. */
function placeRuin(voxels: Uint8Array, lx: number, surf: number, lz: number, hash: number): void {
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      setV(voxels, lx + dx, surf, lz + dz, COBBLESTONE);
    }
  }
  let h = hash;
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) < 2 && Math.abs(dz) < 2) continue;
      h = (Math.imul(h ^ (h >>> 16), 0x45d9f3b)) >>> 0;
      const wallH = h & 3;
      for (let dy = 1; dy <= wallH; dy++) {
        setV(voxels, lx + dx, surf + dy, lz + dz, STONE_BRICKS);
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    h = (Math.imul(h ^ (h >>> 16), 0x45d9f3b)) >>> 0;
    const ox = ((h       & 0xF) % 7) - 3;
    const oz = ((h >>> 8 & 0xF) % 7) - 3;
    setV(voxels, lx + ox, surf + 1, lz + oz, COBBLESTONE);
  }
}

/** Forest hut: 5×5 oak-planks box with glass windows and a front door gap. */
function placeForestHut(voxels: Uint8Array, lx: number, surf: number, lz: number): void {
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      setV(voxels, lx + dx, surf, lz + dz, OAK_PLANKS);
    }
  }
  for (let dy = 1; dy <= 3; dy++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) < 2 && Math.abs(dz) < 2) continue;
        if (dz === 2 && dx === 0 && dy <= 2) continue;         // door
        if (Math.abs(dx) === 2 && dz === 0 && dy === 2) {      // side windows
          setV(voxels, lx + dx, surf + dy, lz + dz, GLASS); continue;
        }
        setV(voxels, lx + dx, surf + dy, lz + dz, OAK_PLANKS);
      }
    }
  }
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      setV(voxels, lx + dx, surf + 4, lz + dz, OAK_PLANKS);
    }
  }
  setV(voxels, lx + 1, surf + 1, lz + 1, CRAFTING_TABLE_ID);
}

/** Taiga / Snow boulder: rough rounded stone cluster. */
function placeBoulder(voxels: Uint8Array, lx: number, surf: number, lz: number): void {
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      setV(voxels, lx + dx, surf,     lz + dz, STONE);
      setV(voxels, lx + dx, surf + 1, lz + dz, STONE);
    }
  }
  for (const [dx, dz] of [[1,1],[1,-1],[-1,1],[-1,-1]] as [number,number][]) {
    setV(voxels, lx + dx, surf + 1, lz + dz, AIR);
  }
  for (const [dx, dz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]] as [number,number][]) {
    setV(voxels, lx + dx, surf + 2, lz + dz, STONE);
  }
}

/** Snow igloo: stone-brick dome with a snow floor and a door gap. */
function placeIgloo(voxels: Uint8Array, lx: number, surf: number, lz: number): void {
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      setV(voxels, lx + dx, surf, lz + dz, SNOW_GRASS);
    }
  }
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
        setV(voxels, lx + dx, surf + 1, lz + dz, STONE_BRICKS);
      }
    }
  }
  setV(voxels, lx, surf + 1, lz + 2, AIR); // door
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (Math.abs(dx) === 1 || Math.abs(dz) === 1) {
        setV(voxels, lx + dx, surf + 2, lz + dz, STONE_BRICKS);
      }
    }
  }
  setV(voxels, lx, surf + 3, lz, STONE_BRICKS);
}

/** Mesa stone arch: two double-wide cobblestone pillars with a sandstone bridge. */
function placeArch(voxels: Uint8Array, lx: number, surf: number, lz: number): void {
  for (let dy = 0; dy <= 5; dy++) {
    for (const dz of [-1, 0] as const) {
      setV(voxels, lx - 2, surf + dy, lz + dz, COBBLESTONE);
      setV(voxels, lx + 2, surf + dy, lz + dz, COBBLESTONE);
    }
  }
  for (let dx = -2; dx <= 2; dx++) {
    for (const dz of [-1, 0] as const) {
      setV(voxels, lx + dx, surf + 6, lz + dz, STONE_BRICKS);
    }
  }
  for (let dz = -2; dz <= 1; dz++) {
    setV(voxels, lx - 2, surf, lz + dz, STONE_BRICKS);
    setV(voxels, lx + 2, surf, lz + dz, STONE_BRICKS);
  }
}

/** Birch-forest shrine: four birch pillars, connecting beams, birch-leaf canopy, stone altar. */
function placeBirchShrine(voxels: Uint8Array, lx: number, surf: number, lz: number): void {
  for (const [dx, dz] of [[-2,-2],[-2,2],[2,-2],[2,2]] as [number,number][]) {
    for (let dy = 1; dy <= 4; dy++) {
      setV(voxels, lx + dx, surf + dy, lz + dz, BIRCH_WOOD);
    }
  }
  for (let dx = -2; dx <= 2; dx++) {
    setVIfAir(voxels, lx + dx, surf + 5, lz - 2, BIRCH_WOOD);
    setVIfAir(voxels, lx + dx, surf + 5, lz + 2, BIRCH_WOOD);
  }
  for (let dz = -1; dz <= 1; dz++) {
    setVIfAir(voxels, lx - 2, surf + 5, lz + dz, BIRCH_WOOD);
    setVIfAir(voxels, lx + 2, surf + 5, lz + dz, BIRCH_WOOD);
  }
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      setVIfAir(voxels, lx + dx, surf + 5, lz + dz, BIRCH_LEAVES);
    }
  }
  setV(voxels, lx, surf + 1, lz, STONE_BRICKS);
}

// ─── Cave system ─────────────────────────────────────────────────────────────
//
// "Worm cave" technique: two independent 3D noise samples A and B.
// Where A² + B² < threshold → tunnel centre (air).
// This creates continuous winding tube-shaped caves unlike a plain threshold
// on a single field which yields disconnected Swiss-cheese holes.
//
// Three overlapping systems at different scales:
//   1. Wide worms  (λ≈22 blocks) – main galleries, 3–6 blocks across
//   2. Noodles     (λ≈12 blocks) – thin connecting passages, 1–2 blocks
//   3. Room zones  (λ≈52 blocks) – occasional large open chambers
//
// Depth taper: caves fade out near bedrock (y<4) and are absent near surface.

function caveTest(wx: number, y: number, wz: number, surf: number): boolean {
  if (y >= surf - 4) return false; // no sky-holes
  if (y <= 1)        return false; // keep bedrock intact

  // Depth fade: ramp 0→1 over y=2..12 (no caves touching bedrock)
  const depthFade = Math.min(1.0, (y - 2) / 10.0);

  // ── Wide worm tunnels ────────────────────────────────────────────────────
  const wSc = 1 / 22;
  const wA  = caveNoise(wx * wSc,          y * wSc * 0.75,       wz * wSc);
  const wB  = caveNoise(wx * wSc + 531.7,  y * wSc * 0.75 + 243, wz * wSc + 761.9);
  const worm = wA * wA + wB * wB;

  // ── Narrow noodle passages ───────────────────────────────────────────────
  const nSc = 1 / 12;
  const nA  = caveNoise(wx * nSc + 1000, y * nSc * 0.65 + 500, wz * nSc + 1000);
  const nB  = caveNoise(wx * nSc + 1300, y * nSc * 0.65 + 750, wz * nSc + 1300);
  const noodle = nA * nA + nB * nB;

  // ── Room zones (low-frequency boost to worm threshold) ───────────────────
  const rSc  = 1 / 52;
  const room = caveNoise(wx * rSc + 300, y * rSc * 0.6 + 300, wz * rSc + 300);
  const roomBoost = room > 0.58 ? 0.048 : 0.0;

  return worm    < (0.048 * depthFade + roomBoost)
      || noodle  <  0.007 * depthFade;
}

// ─── Ravine helper ────────────────────────────────────────────────────────────
// Returns [bottom, top] for ravine carving in this column, or null.
// Ravines are thin vertical slits detected by a 2D noise ridge-crossing.
function ravineRange(wx: number, wz: number, surf: number): [number, number] | null {
  const sc  = 1 / 80;
  const rA  = noise2D(wx * sc + 800, wz * sc + 800);
  const rB  = noise2D(wx * sc + 920, wz * sc + 920);
  const halfW = 0.028 + (rB * 0.5 + 0.5) * 0.018; // [0.028, 0.046]
  if (Math.abs(rA) > halfW) return null;

  const bottom = Math.max(3, Math.floor(
    SEA_LEVEL - 8 + noise2D(wx / 40 + 700, wz / 40 + 700) * 6,
  ));
  const top = surf - 3;
  if (top <= bottom + 3) return null;
  return [bottom, top];
}

// ─── Main generation ──────────────────────────────────────────────────────────
function generateChunk(cx: number, cz: number, seed: number): Uint8Array {
  initNoise(seed);
  const voxels = new Uint8Array(CHUNK_VOL);

  // ── Pass 1: surface height, biome, and ravine ranges per column ───────────
  const surface = new Int32Array(CHUNK_W * CHUNK_D);
  const biomes  = new Uint8Array(CHUNK_W * CHUNK_D);
  const ravBot  = new Int32Array(CHUNK_W * CHUNK_D).fill(-1);
  const ravTop  = new Int32Array(CHUNK_W * CHUNK_D).fill(-1);

  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      const wx = cx * CHUNK_W + x;
      const wz = cz * CHUNK_D + z;

      // Biome
      const temp  = tempNoise(wx / 600, wz / 600);
      const humid = humidNoise(wx / 500 + 200, wz / 500 + 200);
      const biome = getBiome(temp, humid);
      biomes[x + z * CHUNK_W] = biome;

      // Three-scale height: continental plate + medium hills + fine detail
      const continental = fbm2D(noise2D, wx / 512, wz / 512, 2) * 0.35;
      const medium      = fbm2D(noise2D, wx / 140, wz / 140, 3) * 0.35;
      const detail      = fbm2D(noise2D, wx / 45,  wz / 45,  3) * 0.30;
      const t = ((continental + medium + detail) + 1) * 0.5; // [0, 1]

      let surf: number;
      switch (biome) {
        case BIOME_SNOW:   surf = Math.round(22 + t * 36); break; // [22, 58]
        case BIOME_TAIGA:  surf = Math.round(18 + t * 24); break; // [18, 42]
        case BIOME_DESERT: surf = Math.round(16 + t * 12); break; // [16, 28] — flat dunes
        case BIOME_MESA:   surf = Math.round(24 + t * 14); break; // [24, 38] — plateaus
        case BIOME_PLAINS: surf = Math.round(16 + t * 14); break; // [16, 30] — rolling
        default:           surf = Math.round(16 + t * 28); break; // [16, 44] — forest/birch
      }
      surf = Math.min(surf, CHUNK_H - 4);
      surface[x + z * CHUNK_W] = surf;

      // Ravine precompute
      const rv = ravineRange(wx, wz, surf);
      if (rv) { ravBot[x + z * CHUNK_W] = rv[0]; ravTop[x + z * CHUNK_W] = rv[1]; }
    }
  }

  // ── Pass 2: fill voxels ───────────────────────────────────────────────────
  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      const wx         = cx * CHUNK_W + x;
      const wz         = cz * CHUNK_D + z;
      const surf       = surface [x + z * CHUNK_W];
      const biome      = biomes  [x + z * CHUNK_W];
      const underwater = surf <= SEA_LEVEL;
      const rBot       = ravBot  [x + z * CHUNK_W];
      const rTop       = ravTop  [x + z * CHUNK_W];

      for (let y = 0; y < CHUNK_H; y++) {
        const i = x + z * CHUNK_W + y * CHUNK_W * CHUNK_D;

        // ── Bedrock (uneven 1–2 layer floor) ──────────────────────────────
        if (y === 0) { voxels[i] = BEDROCK; continue; }
        if (y === 1 && noise3D(wx / 4, 0, wz / 4) > 0.30) {
          voxels[i] = BEDROCK; continue;
        }

        // ── Deep stone zone (y < surf-3) ──────────────────────────────────
        if (y < surf - 3) {
          // Ravine carving
          if (rBot >= 0 && y >= rBot && y <= rTop) {
            if (y <= SEA_LEVEL) voxels[i] = WATER;
            continue; // else AIR
          }

          // Cave carving
          if (caveTest(wx, y, wz, surf)) {
            if (y <= SEA_LEVEL) voxels[i] = WATER; // underground lake
            continue; // else AIR
          }

          // Ore veins
          if (y < 32 && noise3D(wx / 5, y / 5 + 50,  wz / 5) > 0.76) {
            voxels[i] = COAL_ORE; continue;
          }
          if (y < 20 && noise3D(wx / 4, y / 4 + 100, wz / 4) > 0.82) {
            voxels[i] = IRON_ORE; continue;
          }
          if (y < 14 && noise3D(wx / 4, y / 4 + 150, wz / 4) > 0.88) {
            voxels[i] = GOLD_ORE; continue;
          }
          if (y < 8 && noise3D(wx / 4, y / 4 + 200, wz / 4) > 0.93) {
            voxels[i] = DIAMOND_ORE; continue;
          }

          voxels[i] = STONE;
          continue;
        }

        // ── Sub-surface fill ──────────────────────────────────────────────
        if (y < surf) {
          if (underwater) {
            voxels[i] = noise2D(wx / 10 + 500, wz / 10 + 500) > 0.15 ? GRAVEL : SAND;
          } else {
            switch (biome) {
              case BIOME_DESERT: voxels[i] = SAND;    break;
              case BIOME_MESA:   voxels[i] = RED_SAND; break;
              default:           voxels[i] = DIRT;     break;
            }
          }
          continue;
        }

        // ── Surface block ─────────────────────────────────────────────────
        if (y === surf) {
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

        // ── Above surface ──────────────────────────────────────────────────
        if (y <= SEA_LEVEL) voxels[i] = WATER;
        // else remains AIR
      }
    }
  }

  // ── Pass 3: cave floor dressing (gravel / dirt on cave floors) ───────────
  // When a stone block is the floor of a cave (air above it), replace with
  // gravel or dirt for a natural, lived-in cave feel.
  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      for (let y = 3; y < CHUNK_H - 1; y++) {
        const above = x + z * CHUNK_W + y * CHUNK_W * CHUNK_D;
        if (voxels[above] !== AIR) continue;
        const floor = x + z * CHUNK_W + (y - 1) * CHUNK_W * CHUNK_D;
        if (voxels[floor] !== STONE) continue;
        const wx = cx * CHUNK_W + x;
        const wz = cz * CHUNK_D + z;
        const gn = noise2D(wx / 9 + 330, wz / 9 + 330);
        if      (gn > 0.40) voxels[floor] = GRAVEL;
        else if (gn < -0.35) voxels[floor] = DIRT;
      }
    }
  }

  // ── Pass 4: trees and surface features ────────────────────────────────────
  for (let z = 0; z < CHUNK_D; z++) {
    for (let x = 0; x < CHUNK_W; x++) {
      const wx    = cx * CHUNK_W + x;
      const wz    = cz * CHUNK_D + z;
      const surf  = surface[x + z * CHUNK_W];
      const biome = biomes[x + z * CHUNK_W];

      if (surf <= SEA_LEVEL) continue;

      const hash = columnHash(wx, wz, seed);
      const r1   = (hash & 0xFFFF)          / 0xFFFF;
      const r2   = ((hash >>> 16) & 0xFFFF) / 0xFFFF;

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
      }

      // ── Decorative flora ──────────────────────────────────────────────────
      if (biome === BIOME_PLAINS || biome === BIOME_FOREST || biome === BIOME_BIRCH_FOREST) {
        const aboveSurf = surf + 1;
        if (aboveSurf < CHUNK_H && voxels[x + z * CHUNK_W + aboveSurf * CHUNK_W * CHUNK_D] === AIR) {
          const rng3 = columnHash(wx + 7919, wz + 6271, seed);
          if ((rng3 & 0xFF) / 255 < 0.10) {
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

  // ── Pass 5: biome structures (one per chunk, seed-deterministic) ─────────
  // Anchor is an interior point [4..11] so ±3 always stays within [1..14].
  const cHash   = columnHash(cx * 73856093, cz * 19349663, seed);
  const sRoll   = (cHash & 0xFFFF) / 0xFFFF;
  const structLX = 4 + ((cHash >>>  4) & 7); // [4..11]
  const structLZ = 4 + ((cHash >>> 12) & 7); // [4..11]
  const sSurf   = surface[structLX + structLZ * CHUNK_W];
  const sBiome  = biomes [structLX + structLZ * CHUNK_W];

  if (sSurf > SEA_LEVEL + 2) {
    switch (sBiome) {
      case BIOME_PLAINS:
        if (sRoll < 0.06) placeRuin(voxels, structLX, sSurf, structLZ, cHash);
        break;
      case BIOME_FOREST:
        if (sRoll < 0.04) placeForestHut(voxels, structLX, sSurf, structLZ);
        break;
      case BIOME_BIRCH_FOREST:
        if (sRoll < 0.05) placeBirchShrine(voxels, structLX, sSurf, structLZ);
        break;
      case BIOME_TAIGA:
        if (sRoll < 0.08) placeBoulder(voxels, structLX, sSurf, structLZ);
        break;
      case BIOME_SNOW:
        if (sRoll < 0.04) placeIgloo(voxels, structLX, sSurf, structLZ);
        break;
      case BIOME_DESERT:
        if      (sRoll < 0.025) placeDesertTemple(voxels, structLX, sSurf, structLZ);
        else if (sRoll < 0.065) placeWell(voxels, structLX, sSurf, structLZ);
        break;
      case BIOME_MESA:
        if (sRoll < 0.05) placeArch(voxels, structLX, sSurf, structLZ);
        break;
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
