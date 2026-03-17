import * as THREE from 'three';

const vec3Pool: THREE.Vector3[] = [];
let vec3Index = 0;

export function getPooledVec3(x = 0, y = 0, z = 0): THREE.Vector3 {
  if (vec3Index < vec3Pool.length) {
    return vec3Pool[vec3Index++].set(x, y, z);
  }
  const v = new THREE.Vector3(x, y, z);
  vec3Pool.push(v);
  vec3Index++;
  return v;
}

export function resetVec3Pool(): void {
  vec3Index = 0;
}
