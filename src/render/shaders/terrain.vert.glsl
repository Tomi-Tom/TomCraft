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
  float blockIdx = floor(tileIndex / 6.0 + 0.5);

  // Leaf blocks: gentle wave displacement
  bool isLeaf = (abs(blockIdx - 6.0) < 0.5) || (abs(blockIdx - 14.0) < 0.5) || (abs(blockIdx - 16.0) < 0.5);
  if (isLeaf) {
    // Wind based on world position for coherent movement
    vec3 worldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float windPhase = uTime * 1.5 + worldPos.x * 0.3 + worldPos.z * 0.2;
    float windStrength = 0.06;
    transformed.x += sin(windPhase) * windStrength;
    transformed.z += cos(windPhase * 0.7 + 1.3) * windStrength * 0.7;
  }

  // Cross-sprite vegetation: sway from base (only move top vertices)
  bool isVegetation = blockIdx >= 27.0 - 0.5 && blockIdx <= 31.0 + 0.5;
  if (isVegetation) {
    // Only move top vertices (y offset within block > 0.5)
    float localY = fract(transformed.y);
    float swayAmount = localY; // 0 at base, 1 at top
    vec3 worldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float windPhase = uTime * 2.0 + worldPos.x * 0.5 + worldPos.z * 0.4;
    float windStrength = 0.08 * swayAmount;
    transformed.x += sin(windPhase) * windStrength;
    transformed.z += cos(windPhase * 0.6 + 2.1) * windStrength * 0.6;
  }

  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;

  #include <worldpos_vertex>
  #include <shadowmap_vertex>
}
