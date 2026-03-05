import { createNoise2D, createNoise3D, type NoiseFunction2D, type NoiseFunction3D } from 'simplex-noise';

// ─── Seeded PRNG ──────────────────────────────────────────────────────────────
// Mulberry32 — a fast, high-quality 32-bit PRNG. No extra dependency needed.
// Used to seed simplex-noise so the world is deterministic per seed.

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

// ─── NoiseGenerator ───────────────────────────────────────────────────────────

/**
 * Wraps simplex-noise with a seeded PRNG so all worlds are fully deterministic.
 *
 * This class is intentionally small — it only provides raw sampling and FBM.
 * Terrain shape decisions (surface height, biomes, caves) live in chunkWorker.ts
 * so they can run off the main thread.
 */
export class NoiseGenerator {
  private readonly n2: NoiseFunction2D;
  private readonly n3: NoiseFunction3D;

  constructor(seed: number) {
    const rng = mulberry32(seed);
    this.n2 = createNoise2D(rng);
    // 3-D uses a fresh PRNG drawn from the same sequence so n2 and n3
    // don't share state but are still deterministic from the same seed.
    this.n3 = createNoise3D(rng);
  }

  // ── Raw samples ─────────────────────────────────────────────────────────────

  /** Raw simplex sample in [-1, 1]. */
  sample2D(x: number, z: number): number {
    return this.n2(x, z);
  }

  /** Raw simplex sample in [-1, 1]. */
  sample3D(x: number, y: number, z: number): number {
    return this.n3(x, y, z);
  }

  // ── Fractal Brownian Motion ─────────────────────────────────────────────────

  /**
   * 2-D FBM (fractal Brownian motion).
   * Returns a value normalised to roughly [-1, 1].
   *
   * @param x          World X (in noise-space units — apply your own scale)
   * @param z          World Z
   * @param octaves    Number of noise layers
   * @param lacunarity Frequency multiplier per octave (default 2.0)
   * @param persistence Amplitude multiplier per octave (default 0.5)
   */
  fbm2D(
    x: number,
    z: number,
    octaves: number,
    lacunarity = 2.0,
    persistence = 0.5,
  ): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let norm = 0;

    for (let i = 0; i < octaves; i++) {
      value     += this.n2(x * frequency, z * frequency) * amplitude;
      norm      += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    return value / norm;
  }

  /**
   * 3-D FBM — useful for cave / ore generation.
   */
  fbm3D(
    x: number,
    y: number,
    z: number,
    octaves: number,
    lacunarity = 2.0,
    persistence = 0.5,
  ): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let norm = 0;

    for (let i = 0; i < octaves; i++) {
      value     += this.n3(x * frequency, y * frequency, z * frequency) * amplitude;
      norm      += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    return value / norm;
  }

  /**
   * Convenience: maps fbm2D output to an integer surface height.
   *
   * @param x          World X (raw blocks)
   * @param z          World Z (raw blocks)
   * @param scale      Horizontal feature scale in blocks (larger = smoother hills)
   * @param baseHeight Minimum surface Y
   * @param amplitude  Height variation range in blocks
   * @param octaves    FBM octave count
   */
  surfaceHeight(
    x: number,
    z: number,
    scale = 128,
    baseHeight = 12,
    amplitude = 24,
    octaves = 4,
  ): number {
    const n = this.fbm2D(x / scale, z / scale, octaves);
    // n is in roughly [-1,1]; map to [baseHeight, baseHeight + amplitude]
    return Math.round(baseHeight + ((n + 1) * 0.5) * amplitude);
  }
}
