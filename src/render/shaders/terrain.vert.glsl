#include <common>
#include <shadowmap_pars_vertex>

uniform float uTime;

attribute float ao;
attribute float blockLight;
attribute float tileIndex;
attribute float animType; // 0=none, 1=leaves sway, 2=cross-sprite sway

varying vec2 vUv;
varying vec3 vColor;
varying float vAo;
varying float vBlockLight;
varying float vTileIndex;
varying float vFogDepth;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vColor = color;
  vAo = ao;
  vBlockLight = blockLight;
  vTileIndex = tileIndex;

  vec3 objectNormal = normal;
  vec3 transformedNormal = normalMatrix * objectNormal;

  vec3 transformed = position;

  // Wind animation based on animType attribute
  if (animType > 0.5 && animType < 1.5) {
    // Leaves: gentle sway
    vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float phase = uTime * 1.5 + wp.x * 0.3 + wp.z * 0.2;
    transformed.x += sin(phase) * 0.06;
    transformed.z += cos(phase * 0.7 + 1.3) * 0.042;
  } else if (animType > 1.5) {
    // Cross-sprite vegetation: stronger sway from base
    float sway = fract(transformed.y);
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
