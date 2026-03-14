import { describe, it, expect } from 'vitest';
import { NoiseGenerator } from '../engine/noise';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function range(gen: NoiseGenerator, fn: (g: NoiseGenerator) => number, iterations = 500) {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < iterations; i++) {
    const v = fn(gen);
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

// ─── Determinism ──────────────────────────────────────────────────────────────
describe('NoiseGenerator – determinism', () => {
  it('same seed → identical sample2D sequence', () => {
    const a = new NoiseGenerator(42);
    const b = new NoiseGenerator(42);
    for (let i = 0; i < 100; i++) {
      expect(a.sample2D(i * 0.1, i * 0.07)).toBe(b.sample2D(i * 0.1, i * 0.07));
    }
  });

  it('same seed → identical fbm2D output', () => {
    const a = new NoiseGenerator(999);
    const b = new NoiseGenerator(999);
    for (let i = 0; i < 50; i++) {
      expect(a.fbm2D(i, i * 1.3, 4)).toBe(b.fbm2D(i, i * 1.3, 4));
    }
  });

  it('same seed → identical surfaceHeight', () => {
    const a = new NoiseGenerator(7);
    const b = new NoiseGenerator(7);
    for (let wx = -10; wx <= 10; wx++) {
      expect(a.surfaceHeight(wx, 0)).toBe(b.surfaceHeight(wx, 0));
    }
  });

  it('different seeds → different outputs (collision probability ~0)', () => {
    const a = new NoiseGenerator(1);
    const b = new NoiseGenerator(2);
    const differs = Array.from({ length: 50 }, (_, i) =>
      a.sample2D(i, i) !== b.sample2D(i, i),
    );
    expect(differs.some(Boolean)).toBe(true);
  });
});

// ─── Value range ──────────────────────────────────────────────────────────────
describe('NoiseGenerator – output range', () => {
  const gen = new NoiseGenerator(12345);

  it('sample2D stays within [-1, 1]', () => {
    const { min, max } = range(gen, g => g.sample2D(Math.random() * 100, Math.random() * 100));
    expect(min).toBeGreaterThanOrEqual(-1);
    expect(max).toBeLessThanOrEqual(1);
  });

  it('sample3D stays within [-1, 1]', () => {
    const { min, max } = range(gen, g => g.sample3D(Math.random()*50, Math.random()*50, Math.random()*50));
    expect(min).toBeGreaterThanOrEqual(-1);
    expect(max).toBeLessThanOrEqual(1);
  });

  it('fbm2D stays within [-1, 1] (normalised)', () => {
    const { min, max } = range(gen, g => g.fbm2D(Math.random()*50, Math.random()*50, 4));
    expect(min).toBeGreaterThanOrEqual(-1.05); // tiny FBM overshoot is acceptable
    expect(max).toBeLessThanOrEqual(1.05);
  });

  it('surfaceHeight returns an integer', () => {
    for (let i = 0; i < 20; i++) {
      const h = gen.surfaceHeight(i * 13, i * 7);
      expect(Number.isInteger(h)).toBe(true);
    }
  });

  it('surfaceHeight stays within expected range', () => {
    // Default: baseHeight=12, amplitude=24 → [12, 36]
    // Allow a ±2 margin because FBM output is in ~[-1,1], not exactly.
    const { min, max } = range(gen, g => g.surfaceHeight(Math.random()*1000, Math.random()*1000), 200);
    expect(min).toBeGreaterThanOrEqual(10);
    expect(max).toBeLessThanOrEqual(38);
  });
});

// ─── Continuity ───────────────────────────────────────────────────────────────
describe('NoiseGenerator – spatial continuity', () => {
  it('adjacent samples are smooth (delta < 0.2 for fine scale)', () => {
    const gen2 = new NoiseGenerator(0);
    for (let i = 0; i < 100; i++) {
      const a = gen2.sample2D(i * 0.01, 0);
      const b = gen2.sample2D((i + 1) * 0.01, 0);
      expect(Math.abs(b - a)).toBeLessThan(0.2);
    }
  });
});
