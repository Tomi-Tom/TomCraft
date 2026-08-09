/**
 * @file shaderUniforms.ts
 * @description Pushes fog and temporally smoothed daylight uniforms to terrain materials only when they change
 * @author Tomi-Tom
 */

import * as THREE from 'three';

let _lastFogNear = -1,
  _lastFogFar = -1,
  _lastDaylight = -1,
  _smoothDaylight = -1;
const _lastFogColor = new THREE.Color(-1, -1, -1);

interface HasMaterials {
  material: THREE.ShaderMaterial;
  waterMaterial: THREE.ShaderMaterial;
}

function setUniform(rs: HasMaterials, key: string, val: number): void {
  rs.material.uniforms[key].value = val;
  rs.waterMaterial.uniforms[key].value = val;
}

export function flushShaderUniforms(
  rs: HasMaterials,
  fog: THREE.Color,
  sceneFog: THREE.Fog,
  dl: number,
  dt: number = 0,
): void {
  if (_smoothDaylight < 0) _smoothDaylight = dl;
  const rate = Math.min(1, 2 * dt);
  _smoothDaylight += (dl - _smoothDaylight) * rate;
  dl = _smoothDaylight;
  if (!_lastFogColor.equals(fog)) {
    rs.material.uniforms['uFogColor'].value.copy(fog);
    rs.waterMaterial.uniforms['uFogColor'].value.copy(fog);
    _lastFogColor.copy(fog);
  }
  if (Math.abs(sceneFog.near - _lastFogNear) > 0.001) {
    setUniform(rs, 'uFogNear', sceneFog.near);
    _lastFogNear = sceneFog.near;
  }
  if (Math.abs(sceneFog.far - _lastFogFar) > 0.001) {
    setUniform(rs, 'uFogFar', sceneFog.far);
    _lastFogFar = sceneFog.far;
  }
  if (Math.abs(dl - _lastDaylight) > 0.001) {
    setUniform(rs, 'uDaylight', dl);
    _lastDaylight = dl;
  }
}
