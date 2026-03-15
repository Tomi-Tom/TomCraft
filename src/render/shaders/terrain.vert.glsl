#include <common>
#include <shadowmap_pars_vertex>

uniform float uTime;

attribute float ao;
attribute float tileIndex;

varying vec2 vUv;
varying vec3 vColor;
varying float vAo;
varying float vTileIndex;
varying float vFogDepth;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vColor = color;
  vAo = ao;
  vTileIndex = tileIndex;

  // Required by shadow chunks
  vec3 objectNormal = normal;
  vec3 transformedNormal = normalMatrix * objectNormal;

  vec3 transformed = position;

  // Wind animation for leaves and vegetation
  // tileIndex = atlasIndex * 6 + faceIndex, so atlasIndex = floor(tileIndex / 6)
  float blockIdx = floor(tileIndex / 6.0);

  // Leaf blocks only (atlas 6=oak_leaves, 14=birch_leaves, 16=spruce_leaves)
  if (blockIdx == 6.0 || blockIdx == 14.0 || blockIdx == 16.0) {
    vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float phase = uTime * 1.5 + wp.x * 0.3 + wp.z * 0.2;
    transformed.x += sin(phase) * 0.06;
    transformed.z += cos(phase * 0.7 + 1.3) * 0.042;
  }

  // Cross-sprite vegetation (atlas 27-31: grass, flowers, ferns)
  if (blockIdx >= 27.0 && blockIdx <= 31.0) {
    float sway = fract(transformed.y); // 0 at base, 1 at top
    vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float phase = uTime * 2.0 + wp.x * 0.5 + wp.z * 0.4;
    transformed.x += sin(phase) * 0.08 * sway;
    transformed.z += cos(phase * 0.6 + 2.1) * 0.048 * sway;
  }

  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
  vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;

  #include <worldpos_vertex>
  #include <shadowmap_vertex>
}
