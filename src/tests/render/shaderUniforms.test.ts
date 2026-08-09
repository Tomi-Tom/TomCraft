/**
 * Phase 7.A — coverage for src/render/shaderUniforms.ts.
 *
 * The module owns module-level "last value" caches and a smoothed
 * daylight EMA, then writes diffed values into both the opaque and
 * water ShaderMaterial uniform buckets. Pins:
 *   - First call always pushes uFogColor / uFogNear / uFogFar / uDaylight
 *     into BOTH materials (cold cache → guaranteed write).
 *   - Subsequent identical calls do NOT mutate the uniform .value refs
 *     (diff threshold of 0.001 is respected for fog near/far/daylight).
 *   - uFogColor uses .copy() (not assignment) so the original Color
 *     instance is preserved.
 *   - Daylight is smoothed via an EMA controlled by dt; dt=0 freezes it,
 *     dt large (>= 0.5) snaps fully to the target.
 *   - Drift past the 0.001 threshold triggers a fresh write.
 *
 * We use `vi.resetModules()` between suites to get a fresh copy of the
 * module's private cache state, since the smoothing/diff state lives at
 * module scope and would otherwise leak across tests.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- shader uniforms test needs THREE.Color/Fog/ShaderMaterial types
import * as THREE from 'three';

interface HasMaterials {
  material: THREE.ShaderMaterial;
  waterMaterial: THREE.ShaderMaterial;
}

function makeRS(): HasMaterials {
  const uniforms = {
    uFogColor: { value: new THREE.Color(0, 0, 0) },
    uFogNear: { value: 0 },
    uFogFar: { value: 0 },
    uDaylight: { value: 0 },
  };
  const waterUniforms = {
    uFogColor: { value: new THREE.Color(0, 0, 0) },
    uFogNear: { value: 0 },
    uFogFar: { value: 0 },
    uDaylight: { value: 0 },
  };
  return {
    material: { uniforms } as unknown as THREE.ShaderMaterial,
    waterMaterial: { uniforms: waterUniforms } as unknown as THREE.ShaderMaterial,
  };
}

async function freshModule(): Promise<typeof import('../../render/shaderUniforms')> {
  vi.resetModules();
  return await import('../../render/shaderUniforms');
}

describe('flushShaderUniforms — cold-cache initial write', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('pushes fog color, near, far, and daylight into BOTH materials on first call', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const fog = new THREE.Color(0.25, 0.5, 0.75);
    const sceneFog = new THREE.Fog(0x000000, 10, 200);

    flushShaderUniforms(rs, fog, sceneFog, 1.0, 1.0);

    expect(rs.material.uniforms['uFogColor'].value.r).toBeCloseTo(0.25);
    expect(rs.material.uniforms['uFogColor'].value.g).toBeCloseTo(0.5);
    expect(rs.material.uniforms['uFogColor'].value.b).toBeCloseTo(0.75);
    expect(rs.waterMaterial.uniforms['uFogColor'].value.r).toBeCloseTo(0.25);

    expect(rs.material.uniforms['uFogNear'].value).toBe(10);
    expect(rs.waterMaterial.uniforms['uFogNear'].value).toBe(10);
    expect(rs.material.uniforms['uFogFar'].value).toBe(200);
    expect(rs.waterMaterial.uniforms['uFogFar'].value).toBe(200);
  });

  it('initial daylight snaps to target when dt is large enough', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    // First call seeds _smoothDaylight = dl (since cache starts at -1)
    flushShaderUniforms(rs, new THREE.Color(0, 0, 0), new THREE.Fog(0x000000, 1, 2), 0.8, 1.0);
    expect(rs.material.uniforms['uDaylight'].value).toBeCloseTo(0.8);
    expect(rs.waterMaterial.uniforms['uDaylight'].value).toBeCloseTo(0.8);
  });
});

describe('flushShaderUniforms — diff cache suppresses redundant writes', () => {
  it('a second identical call leaves uniform .value references untouched', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const fog = new THREE.Color(0.1, 0.2, 0.3);
    const sceneFog = new THREE.Fog(0x000000, 5, 100);

    flushShaderUniforms(rs, fog, sceneFog, 0.5, 1.0);

    // Snapshot the uniform value references / numbers
    const colorRef = rs.material.uniforms['uFogColor'].value;
    const waterColorRef = rs.waterMaterial.uniforms['uFogColor'].value;
    const nearVal = rs.material.uniforms['uFogNear'].value;
    const farVal = rs.material.uniforms['uFogFar'].value;
    const dlVal = rs.material.uniforms['uDaylight'].value;

    // Mutate the cached color to a sentinel — if the second flush copies
    // over it, we'll detect the overwrite. If diffing works, our sentinel
    // survives because fog hasn't changed.
    colorRef.setRGB(0.99, 0.99, 0.99);
    waterColorRef.setRGB(0.99, 0.99, 0.99);
    rs.material.uniforms['uFogNear'].value = 12345;
    rs.material.uniforms['uFogFar'].value = 67890;
    rs.material.uniforms['uDaylight'].value = 42;

    flushShaderUniforms(rs, fog, sceneFog, 0.5, 0); // dt=0 freezes EMA

    // Color cache hit → no copy → sentinel survives
    expect(rs.material.uniforms['uFogColor'].value.r).toBeCloseTo(0.99);
    expect(rs.waterMaterial.uniforms['uFogColor'].value.r).toBeCloseTo(0.99);
    // Numeric caches hit → setUniform skipped → sentinels survive
    expect(rs.material.uniforms['uFogNear'].value).toBe(12345);
    expect(rs.material.uniforms['uFogFar'].value).toBe(67890);
    expect(rs.material.uniforms['uDaylight'].value).toBe(42);

    // And the originally-written numbers are still what we observed
    expect(nearVal).toBe(5);
    expect(farVal).toBe(100);
    expect(dlVal).toBeCloseTo(0.5);
  });

  it('drift past 0.001 on fog near/far triggers a fresh write', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const fog = new THREE.Color(0, 0, 0);

    flushShaderUniforms(rs, fog, new THREE.Fog(0x000000, 10, 200), 0.5, 1.0);
    flushShaderUniforms(rs, fog, new THREE.Fog(0x000000, 10.5, 201), 0.5, 0);

    expect(rs.material.uniforms['uFogNear'].value).toBe(10.5);
    expect(rs.waterMaterial.uniforms['uFogNear'].value).toBe(10.5);
    expect(rs.material.uniforms['uFogFar'].value).toBe(201);
    expect(rs.waterMaterial.uniforms['uFogFar'].value).toBe(201);
  });

  it('drift below 0.001 on fog near/far is suppressed', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const fog = new THREE.Color(0, 0, 0);

    flushShaderUniforms(rs, fog, new THREE.Fog(0x000000, 10, 200), 0.5, 1.0);
    // Sentinel — if a write happens we'll see it.
    rs.material.uniforms['uFogNear'].value = -1;
    rs.waterMaterial.uniforms['uFogNear'].value = -1;
    flushShaderUniforms(rs, fog, new THREE.Fog(0x000000, 10.0005, 200), 0.5, 0);

    expect(rs.material.uniforms['uFogNear'].value).toBe(-1);
    expect(rs.waterMaterial.uniforms['uFogNear'].value).toBe(-1);
  });
});

describe('flushShaderUniforms — daylight EMA smoothing', () => {
  it('dt=0 freezes the smoothed value at its previous reading', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const fog = new THREE.Color(0, 0, 0);
    const sceneFog = new THREE.Fog(0x000000, 1, 2);

    flushShaderUniforms(rs, fog, sceneFog, 0.2, 1.0); // seeds at 0.2
    expect(rs.material.uniforms['uDaylight'].value).toBeCloseTo(0.2);
    // dt = 0 → rate = 0 → no movement, and no fresh write either
    rs.material.uniforms['uDaylight'].value = 999;
    flushShaderUniforms(rs, fog, sceneFog, 1.0, 0);
    expect(rs.material.uniforms['uDaylight'].value).toBe(999);
  });

  it('partial dt produces an intermediate smoothed value', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const fog = new THREE.Color(0, 0, 0);
    const sceneFog = new THREE.Fog(0x000000, 1, 2);

    flushShaderUniforms(rs, fog, sceneFog, 0.0, 1.0); // seed at 0
    // dt = 0.1 → rate = min(1, 0.2) = 0.2; smoothed = 0 + (1 - 0) * 0.2 = 0.2
    flushShaderUniforms(rs, fog, sceneFog, 1.0, 0.1);
    expect(rs.material.uniforms['uDaylight'].value).toBeCloseTo(0.2, 5);
    expect(rs.waterMaterial.uniforms['uDaylight'].value).toBeCloseTo(0.2, 5);
  });

  it('rate is clamped to 1 when 2*dt >= 1 (full snap to target)', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const fog = new THREE.Color(0, 0, 0);
    const sceneFog = new THREE.Fog(0x000000, 1, 2);

    flushShaderUniforms(rs, fog, sceneFog, 0.0, 1.0); // seed at 0
    flushShaderUniforms(rs, fog, sceneFog, 1.0, 5.0); // 2*5 = 10 → clamped to 1
    expect(rs.material.uniforms['uDaylight'].value).toBeCloseTo(1.0);
  });
});

describe('flushShaderUniforms — fog color handling', () => {
  it('does not retain a reference to the caller-provided Color', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const fog = new THREE.Color(0.4, 0.4, 0.4);

    flushShaderUniforms(rs, fog, new THREE.Fog(0x000000, 1, 2), 0.5, 1.0);

    // Mutating the caller's color must not bleed into the uniform
    fog.setRGB(0.0, 0.0, 0.0);
    expect(rs.material.uniforms['uFogColor'].value.r).toBeCloseTo(0.4);
    expect(rs.waterMaterial.uniforms['uFogColor'].value.r).toBeCloseTo(0.4);
  });

  it('changing the fog color triggers a copy into both materials', async () => {
    const { flushShaderUniforms } = await freshModule();
    const rs = makeRS();
    const sceneFog = new THREE.Fog(0x000000, 1, 2);

    flushShaderUniforms(rs, new THREE.Color(0.1, 0.1, 0.1), sceneFog, 0.5, 1.0);
    flushShaderUniforms(rs, new THREE.Color(0.7, 0.8, 0.9), sceneFog, 0.5, 1.0);

    expect(rs.material.uniforms['uFogColor'].value.r).toBeCloseTo(0.7);
    expect(rs.material.uniforms['uFogColor'].value.g).toBeCloseTo(0.8);
    expect(rs.material.uniforms['uFogColor'].value.b).toBeCloseTo(0.9);
    expect(rs.waterMaterial.uniforms['uFogColor'].value.r).toBeCloseTo(0.7);
    expect(rs.waterMaterial.uniforms['uFogColor'].value.g).toBeCloseTo(0.8);
    expect(rs.waterMaterial.uniforms['uFogColor'].value.b).toBeCloseTo(0.9);
  });
});
