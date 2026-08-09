/**
 * @file noise.ts
 * @description Seeded simplex noise generator: 2D/3D fBm plus Worley cells and End island masking
 * @author Tomi-Tom
 */

import { createNoise2D, createNoise3D } from 'simplex-noise';

// ── Worley/cellular noise constants (End islands) ──
const WORLEY_FREQ = 0.018; // ~1 cellule toutes les ~56 blocs
const WORLEY_JITTER = 0.7; // amplitude de la perturbation intra-cellule
const ISLAND_THRESHOLD = 0.62; // masque >= seuil = terre
const ISLAND_ROLLOFF = 1.55; // adoucissement radial du bord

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

  fbm2D(x: number, y: number, octaves: number, persistence: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;

    for (let i = 0; i < octaves; i++) {
      value += this.noise2D(x * frequency, y * frequency) * amplitude;
      maxAmp += amplitude;
      amplitude *= persistence;
      frequency *= 2;
    }

    return value / maxAmp;
  }

  fbm3D(x: number, y: number, z: number, octaves: number, persistence: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;

    for (let i = 0; i < octaves; i++) {
      value += this.noise3D(x * frequency, y * frequency, z * frequency) * amplitude;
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

  /**
   * Hash déterministe d'une cellule entière -> nombre dans [0,1).
   * Variante du mulberry32 pour décorréler d'une simple position.
   */
  private hashCell(cx: number, cz: number): number {
    let h = (cx * 374761393) ^ (cz * 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /**
   * Bruit cellulaire 2D (Worley/Voronoi). Retourne la distance (au carré,
   * normalisée) au point feature le plus proche d'une grille régulière
   * perturbée. Les cellules disjointes produisent naturellement des îles
   * flottantes quand on applique un seuil.
   */
  worley2D(x: number, z: number): number {
    const fx = x * WORLEY_FREQ;
    const fz = z * WORLEY_FREQ;
    const cx0 = Math.floor(fx);
    const cz0 = Math.floor(fz);
    let minDist = 8;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ccx = cx0 + dx;
        const ccz = cz0 + dz;
        const px = ccx + (this.hashCell(ccx, ccz) - 0.5) * 2 * WORLEY_JITTER;
        const pz = ccz + (this.hashCell(ccx + 31, ccz - 17) - 0.5) * 2 * WORLEY_JITTER;
        const ddx = px - fx;
        const ddz = pz - fz;
        const d = ddx * ddx + ddz * ddz;
        if (d < minDist) minDist = d;
      }
    }
    return minDist;
  }

  /**
   * Masque d'île End dans [0,1]. Combinaison d'un seuil sur le bruit Worley
   * (cellules disjointes -> îles séparées par du vide) et d'un roll-off
   * radial doux qui arrondit les bords. 1 = intérieur d'île, 0 = vide.
   */
  island2D(x: number, z: number): number {
    const dist = this.worley2D(x, z);
    let mask = 1 - Math.min(1, dist * ISLAND_ROLLOFF);
    if (mask < ISLAND_THRESHOLD) mask = 0;
    else mask = (mask - ISLAND_THRESHOLD) / (1 - ISLAND_THRESHOLD);
    // Perturbation fbm pour des bords organiques (pas de disques parfaits).
    const edge = this.fbm2D(x * 0.02, z * 0.02, 2, 0.5) * 0.15;
    return Math.max(0, Math.min(1, mask + edge));
  }
}
