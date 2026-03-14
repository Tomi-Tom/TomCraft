precision mediump float;

uniform sampler2D uAtlas;
uniform float uAtlasWidth;
uniform float uAtlasHeight;
uniform float uDaylight;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uTime;

// Cube-net atlas constants
uniform float uBlocksPerRow;
uniform float uBlockRows;
uniform float uNetCols;
uniform float uNetRows;
uniform float uFacesPerBlock;

varying vec2 vUv;
varying vec3 vColor;
varying float vAo;
varying float vTileIndex;
varying float vFogDepth;

// Water block index (grass=0, dirt=1, stone=2, sand=3, water=4)
const float WATER_BLOCK_IDX = 4.0;

void main() {
  float dayNight = mix(0.05, 1.0, uDaylight);

  // AO factor: mix from 0.4 to 1.0
  float aoFactor = mix(0.4, 1.0, vAo);

  vec4 baseColor;

  if (vTileIndex < 0.0) {
    baseColor = vec4(vColor * dayNight * aoFactor, 1.0);
  } else {
    // Decode tileIndex = blockIdx * FACES_PER_BLOCK + faceIdx
    float ti = floor(vTileIndex + 0.5);
    float blockIdx = floor(ti / uFacesPerBlock);
    float faceIdx = mod(ti, uFacesPerBlock);
    int fi = int(faceIdx + 0.5);

    // Cube-net position for each face
    float netCol, netRow;
    // Must match BlockFace enum: TOP=0, BOTTOM=1, FRONT=2, BACK=3, LEFT=4, RIGHT=5
    if      (fi == 0) { netCol = 1.0; netRow = 0.0; } // top
    else if (fi == 1) { netCol = 1.0; netRow = 2.0; } // bottom
    else if (fi == 2) { netCol = 1.0; netRow = 1.0; } // front
    else if (fi == 3) { netCol = 3.0; netRow = 1.0; } // back
    else if (fi == 4) { netCol = 0.0; netRow = 1.0; } // left
    else              { netCol = 2.0; netRow = 1.0; } // right

    // Block cell position in atlas grid
    float cellCol = mod(blockIdx, uBlocksPerRow);
    float cellRow = floor(blockIdx / uBlocksPerRow);

    vec2 uv = fract(vUv);

    // Water: animated UV scrolling
    bool isWater = abs(blockIdx - WATER_BLOCK_IDX) < 0.5;
    if (isWater) {
      uv.x = fract(uv.x + uTime * 0.04);
      uv.y = fract(uv.y + uTime * 0.02);
    }

    float atlasW = uBlocksPerRow * uNetCols;
    float atlasH = uBlockRows * uNetRows;
    vec2 atlasUV = vec2(
      (cellCol * uNetCols + netCol + uv.x) / atlasW,
      (cellRow * uNetRows + netRow + uv.y) / atlasH
    );

    vec4 texel = texture2D(uAtlas, atlasUV);

    // Alpha test
    if (texel.a < 0.1) discard;

    // Per-face lighting from vertex color
    float light = clamp(vColor.r * dayNight, 0.0, 1.0);
    float alpha = texel.a;

    // Water: depth-based opacity
    if (isWater) {
      alpha = 0.65;
    }

    baseColor = vec4(texel.rgb * light * aoFactor, alpha);
  }

  // Exponential height-based fog (smoothstep)
  float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
  gl_FragColor = vec4(
    mix(baseColor.rgb, uFogColor, fogFactor),
    baseColor.a
  );
}
