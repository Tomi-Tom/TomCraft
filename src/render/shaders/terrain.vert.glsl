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

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
