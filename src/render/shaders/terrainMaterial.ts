/**
 * @file terrainMaterial.ts
 * @description Builds opaque terrain and water ShaderMaterials with atlas, fog and daylight uniforms
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import vertSrc from './terrain.vert.glsl';
import fragSrc from './terrain.frag.glsl';
import waterVertSrc from './water.vert.glsl';
import waterFragSrc from './water.frag.glsl';
import { TEXTURES_PER_ROW, N_BLOCK_ROWS } from '../textureAtlas';

export type TerrainUniforms = {
  uAtlas: THREE.IUniform<THREE.Texture>;
  uDaylight: THREE.IUniform<number>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uFogNear: THREE.IUniform<number>;
  uFogFar: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uBlocksPerRow: THREE.IUniform<number>;
  uBlockRows: THREE.IUniform<number>;
  [key: string]: THREE.IUniform;
};

function makeUniforms(atlas: THREE.Texture): TerrainUniforms {
  return {
    uAtlas: { value: atlas },
    uDaylight: { value: 1.0 },
    uFogColor: { value: new THREE.Color(0x87ceeb) },
    uFogNear: { value: 32 },
    uFogFar: { value: 58 },
    uTime: { value: 0 },
    uBlocksPerRow: { value: TEXTURES_PER_ROW },
    uBlockRows: { value: N_BLOCK_ROWS },
  };
}

/** Opaque terrain material — uses shader discard for alpha test, not Three.js transparency */
export function createTerrainMaterial(atlas: THREE.Texture): THREE.ShaderMaterial {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, makeUniforms(atlas)]);
  return new THREE.ShaderMaterial({
    vertexShader: vertSrc,
    fragmentShader: fragSrc,
    uniforms,
    vertexColors: true,
    transparent: false,
    side: THREE.FrontSide,
    depthWrite: true,
    lights: true,
  });
}

/** Water material — dedicated shader with ripples, depth tint, and reflection */
export function createWaterMaterial(atlas: THREE.Texture): THREE.ShaderMaterial {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, makeUniforms(atlas)]);
  return new THREE.ShaderMaterial({
    vertexShader: waterVertSrc,
    fragmentShader: waterFragSrc,
    uniforms,
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    lights: true,
  });
}
