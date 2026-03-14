import { createNoise2D, createNoise3D } from 'simplex-noise';

function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class NoiseGenerator {
  private noise2D: ReturnType<typeof createNoise2D>;
  private noise3D: ReturnType<typeof createNoise3D>;

  constructor(seed: number) {
    const rng = mulberry32(seed);
    this.noise2D = createNoise2D(rng);
    this.noise3D = createNoise3D(rng);
  }

  fbm2D(
    x: number, y: number,
    octaves: number, persistence: number,
  ): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;

    for (let i = 0; i < octaves; i++) {
      value += this.noise2D(
        x * frequency, y * frequency,
      ) * amplitude;
      maxAmp += amplitude;
      amplitude *= persistence;
      frequency *= 2;
    }

    return value / maxAmp;
  }

  fbm3D(
    x: number, y: number, z: number,
    octaves: number, persistence: number,
  ): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;

    for (let i = 0; i < octaves; i++) {
      value += this.noise3D(
        x * frequency, y * frequency, z * frequency,
      ) * amplitude;
      maxAmp += amplitude;
      amplitude *= persistence;
      frequency *= 2;
    }

    return value / maxAmp;
  }

  raw2D(x: number, y: number): number {
    return this.noise2D(x, y);
  }

  raw3D(x: number, y: number, z: number): number {
    return this.noise3D(x, y, z);
  }
}
