/**
 * @file pointLightSpace.test.ts
 * @description Textual non-regression guard on the coordinate space used by the shared
 *              point-light accumulation in _lighting_common.glsl.
 * @author Tomi-Tom
 *
 * Why most of this is a source-text test: GLSL is not executable under vitest (no GL
 * context, and vitest deliberately runs without vite-plugin-glsl — see vitest.config.ts),
 * so the shader itself cannot be evaluated. Those assertions are a tripwire, not a proof:
 * they pin the *shape* of the expression so the specific bug cannot silently come back.
 * The last describe block is the exception — it reproduces what three.js does to a light
 * position and checks the arithmetic for real.
 *
 * The invariant being guarded: three.js `WebGLLights` uploads point-light positions
 * already multiplied by the camera viewMatrix, i.e. in VIEW space, while `vWorldPos`
 * is in WORLD space. Both operands of the light-vector subtraction must live in the
 * same space. The regression was `pointLights[i].position - worldPos`, which mixed
 * them, so a torch's lit area drifted with the camera instead of staying pinned to
 * the torch. The fix converts the fragment position with the standard `viewMatrix`
 * uniform; distances are preserved because a view transform is a rigid motion.
 */

import { describe, it, expect } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- reproduces WebGLLights' own transform
import * as THREE from 'three';
import lightingCommonSrc from '../../render/shaders/_lighting_common.glsl?raw';
import terrainFragSrc from '../../render/shaders/terrain.frag.glsl?raw';
import waterFragSrc from '../../render/shaders/water.frag.glsl?raw';
import terrainVertSrc from '../../render/shaders/terrain.vert.glsl?raw';
import waterVertSrc from '../../render/shaders/water.vert.glsl?raw';

/** Body of `accumulatePointLights`, from its signature to the closing brace of the file scope. */
function accumulateBody(src: string): string {
  const start = src.indexOf('float accumulatePointLights(');
  expect(start, 'accumulatePointLights must exist in _lighting_common.glsl').toBeGreaterThan(-1);
  return src.slice(start);
}

describe('_lighting_common.glsl — point lights stay in a single coordinate space', () => {
  const body = accumulateBody(lightingCommonSrc);

  it('derives a view-space fragment position from the standard viewMatrix uniform', () => {
    // No bespoke uniform should be needed: viewMatrix is provided by three.js.
    expect(body).toMatch(/viewMatrix\s*\*\s*vec4\(\s*worldPos\s*,\s*1\.0\s*\)/);
  });

  it('subtracts a view-space term from the view-space light position, never worldPos', () => {
    const subtraction = /pointLights\[\s*i\s*\]\.position\s*-\s*([A-Za-z_][A-Za-z0-9_]*)\b/.exec(
      body,
    );
    if (subtraction === null) {
      expect.fail('the light-vector subtraction must still be there');
    }
    const operand = subtraction[1];

    // The operand must be the local that was built through viewMatrix, not the
    // world-space parameter. This is the exact assertion the old code failed.
    expect(operand).not.toBe('worldPos');
    const assignment = new RegExp(
      `vec3\\s+${operand}\\s*=\\s*\\(\\s*viewMatrix\\s*\\*\\s*vec4\\(\\s*worldPos\\s*,\\s*1\\.0\\s*\\)\\s*\\)\\s*\\.xyz`,
    );
    expect(body).toMatch(assignment);
  });

  it('computes the conversion once, outside the per-light loop', () => {
    // Cheap correctness-adjacent check: the conversion is loop-invariant, and
    // hoisting it also keeps the diff honest about what changed.
    // Anchored on the code, not on the bare word: `viewMatrix` also appears in
    // the explanatory comment above, which sits before the loop no matter what
    // the code does, so indexOf('viewMatrix') would pass on any arrangement.
    const conversionIdx = body.search(/viewMatrix\s*\*\s*vec4\(\s*worldPos/);
    const loopIdx = body.indexOf('for (int i = 0');
    expect(conversionIdx).toBeGreaterThan(-1);
    expect(loopIdx).toBeGreaterThan(-1);
    expect(conversionIdx).toBeLessThan(loopIdx);
  });
});

describe('terrain and water fragment shaders feed the world-space varying', () => {
  // accumulatePointLights owns the world -> view conversion, so both callers must
  // hand it the world-space position; passing anything else would double-transform.
  it.each([
    ['terrain.frag.glsl', terrainFragSrc],
    ['water.frag.glsl', waterFragSrc],
  ])('%s calls accumulatePointLights(vWorldPos, ...)', (_name, src) => {
    expect(src).toMatch(/accumulatePointLights\(\s*vWorldPos\s*,/);
    expect(src).toContain('#include "_lighting_common.glsl"');
  });

  /**
   * The other half of the invariant. Checking that the callers pass vWorldPos
   * proves nothing unless vWorldPos really is world space: a vertex shader that
   * switched to modelViewMatrix would hand accumulatePointLights a view-space
   * position, which then gets transformed a second time — the same class of bug,
   * silent again, and the assertions above would stay green throughout.
   */
  it.each([
    ['terrain.vert.glsl', terrainVertSrc],
    ['water.vert.glsl', waterVertSrc],
  ])('%s builds vWorldPos with modelMatrix, not modelViewMatrix', (_name, src) => {
    expect(src).toMatch(/vWorldPos\s*=\s*\(\s*modelMatrix\s*\*\s*vec4\(/);
    expect(src).not.toMatch(/vWorldPos\s*=\s*\(\s*modelViewMatrix\s*\*\s*vec4\(/);
  });
});

/**
 * The arithmetic itself, run for real. The shader cannot execute here, but the
 * premise it rests on can: this reproduces exactly what WebGLLights.js does to a
 * point-light position before uploading it (setFromMatrixPosition then
 * applyMatrix4(viewMatrix)) and checks both halves of the claim — that the fixed
 * formula is camera-independent, and that the old one was not.
 */
describe('the distance the shader computes, evaluated numerically', () => {
  const LIGHT_WORLD = new THREE.Vector3(100, 70, 100); // a torch, far from the origin
  const FRAGMENT_WORLD = new THREE.Vector3(103, 70, 100); // terrain 3 blocks away from it

  /** Same uniform three uploads for a PointLight, for a camera at `eye`. */
  function lightPositionUniform(eye: THREE.Vector3): THREE.Vector3 {
    const camera = new THREE.PerspectiveCamera();
    camera.position.copy(eye);
    camera.lookAt(LIGHT_WORLD);
    camera.updateMatrixWorld(true);
    const light = new THREE.PointLight();
    light.position.copy(LIGHT_WORLD);
    light.updateMatrixWorld(true);
    return new THREE.Vector3()
      .setFromMatrixPosition(light.matrixWorld)
      .applyMatrix4(camera.matrixWorldInverse);
  }

  function viewMatrixFor(eye: THREE.Vector3): THREE.Matrix4 {
    const camera = new THREE.PerspectiveCamera();
    camera.position.copy(eye);
    camera.lookAt(LIGHT_WORLD);
    camera.updateMatrixWorld(true);
    return camera.matrixWorldInverse;
  }

  const EYES = [new THREE.Vector3(90, 75, 90), new THREE.Vector3(140, 90, 60)];

  it('is the true 3-block distance, from every camera', () => {
    for (const eye of EYES) {
      // `length(pointLights[i].position - viewPos)`, the fixed expression.
      const viewPos = FRAGMENT_WORLD.clone().applyMatrix4(viewMatrixFor(eye));
      const d = lightPositionUniform(eye).distanceTo(viewPos);
      expect(d).toBeCloseTo(3, 5);
    }
  });

  it('used to depend on where the camera stood, and to exceed any torch radius', () => {
    // `length(pointLights[i].position - worldPos)`, the shipped bug.
    const distances = EYES.map((eye) => lightPositionUniform(eye).distanceTo(FRAGMENT_WORLD));
    for (const d of distances) {
      // POINT_LIGHT_DISTANCE is on the order of 10 blocks, so `d < dist` was
      // false for every fragment: no torch ever lit anything at all.
      expect(d).toBeGreaterThan(100);
    }
    expect(distances[0]).not.toBeCloseTo(distances[1], 1);
  });
});
