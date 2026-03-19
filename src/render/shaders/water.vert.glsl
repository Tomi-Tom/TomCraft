#include <common>
#include <shadowmap_pars_vertex>

uniform float uTime;

attribute float ao;
attribute float blockLight;
attribute float tileIndex;
attribute float animType;

varying vec2 vUv;
varying vec3 vColor;
varying float vAo;
varying float vBlockLight;
varying float vTileIndex;
varying float vFogDepth;
varying vec3 vWorldPos;
varying vec3 vNormal;

void main() {
  vUv = uv;
  vColor = color;
  vAo = ao;
  vBlockLight = blockLight;
  vTileIndex = tileIndex;
  vNormal = normal;

  vec3 objectNormal = normal;
  vec3 transformedNormal = normalMatrix * objectNormal;

  vec3 transformed = position;

  // Gentle wave displacement — top faces get full wave,
  // side faces follow along their top edge for a fluid look.
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  float wave1 = sin(wp.x * 0.8 + uTime * 1.2) * 0.04;
  float wave2 = cos(wp.z * 1.1 + uTime * 0.9) * 0.03;
  float wave3 = sin((wp.x + wp.z) * 0.5 + uTime * 1.5) * 0.02;
  float totalWave = wave1 + wave2 + wave3;
  if (abs(normal.y) > 0.5) {
    // Top / bottom face: displace all vertices equally
    transformed.y += totalWave;
  } else {
    // Side face: uv.y = 1 at top edge, 0 at bottom edge
    transformed.y += totalWave * uv.y;
  }

  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
  vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;

  #include <worldpos_vertex>
  #include <shadowmap_vertex>
}
