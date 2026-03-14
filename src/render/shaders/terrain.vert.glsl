#include <common>
#include <shadowmap_pars_vertex>

attribute float ao;
attribute float tileIndex;

varying vec2 vUv;
varying vec3 vColor;
varying float vAo;
varying float vTileIndex;
varying float vFogDepth;

void main() {
  vUv = uv;
  vColor = color;
  vAo = ao;
  vTileIndex = tileIndex;

  // Required by shadow chunks
  vec3 objectNormal = normal;
  vec3 transformedNormal = normalMatrix * objectNormal;

  vec3 transformed = position;
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;

  #include <worldpos_vertex>
  #include <shadowmap_vertex>
}
