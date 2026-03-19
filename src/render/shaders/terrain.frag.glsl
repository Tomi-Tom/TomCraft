#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>

uniform sampler2D uAtlas;
uniform float uDaylight;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uTime;

uniform float uBlocksPerRow;
uniform float uBlockRows;
uniform float uNetCols;
uniform float uNetRows;
uniform float uFacesPerBlock;

varying vec2 vUv;
varying vec3 vColor;
varying float vAo;
varying float vBlockLight;
varying float vTileIndex;
varying float vFogDepth;
varying vec3 vWorldPos;

// Water texture index (updated for flat atlas)
const float WATER_TEX_IDX = 4.0;

// Grass texture indices for biome tinting
const float GRASS_TOP_IDX = 0.0;
const float GRASS_SIDE_IDX = 2.0;

void main() {
  float dayNight = mix(0.22, 1.0, uDaylight);
  float aoFactor = mix(0.4, 1.0, vAo);

  // Compute shadow from directional light
  float shadow = 1.0;
  #if NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow dls = directionalLightShadows[0];
    shadow = getShadow(
      directionalShadowMap[0],
      dls.shadowMapSize,
      dls.shadowIntensity,
      dls.shadowBias,
      dls.shadowRadius,
      vDirectionalShadowCoord[0]
    );
  #endif

  // Shadow visible during daytime, stronger at noon, fading at dusk/dawn
  float shadowStrength = smoothstep(0.0, 0.4, uDaylight);
  float shadowFactor = mix(1.0, shadow, shadowStrength);

  // Accumulate point light contributions
  float pointLight = 0.0;
  vec3 pointTint = vec3(0.0);
  #if NUM_POINT_LIGHTS > 0
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      vec3 lDir = pointLights[i].position - vWorldPos;
      float d = length(lDir);
      float dist = pointLights[i].distance;
      if (d < dist) {
        float att = clamp(1.0 - d / dist, 0.0, 1.0);
        att *= att;
        float contrib = att * pointLights[i].color.r;
        pointLight += contrib;
        pointTint += pointLights[i].color * att * 0.3;
      }
    }
    pointLight = min(pointLight, 1.2);
  #endif

  vec4 baseColor;

  if (vTileIndex < 0.0) {
    float pl = max(dayNight, pointLight);
    baseColor = vec4(vColor * pl * aoFactor * shadowFactor + pointTint * vColor, 1.0);
  } else {
    // Flat atlas: tileIndex directly indexes a texture in the grid
    float ti = floor(vTileIndex + 0.5);
    float texCol = mod(ti, uBlocksPerRow);
    float texRow = floor(ti / uBlocksPerRow);

    vec2 uv = fract(vUv);

    // Water: animated UV scrolling
    bool isWater = abs(ti - WATER_TEX_IDX) < 0.5;
    if (isWater) {
      uv.x = fract(uv.x + uTime * 0.04);
      uv.y = fract(uv.y + uTime * 0.02);
    }

    vec2 atlasUV = vec2(
      (texCol + uv.x) / uBlocksPerRow,
      (texRow + uv.y) / uBlockRows
    );

    vec4 texel = texture2D(uAtlas, atlasUV);

    if (texel.a < 0.1) discard;

    // Biome-based grass tinting using world-position noise
    bool isGrassBlock = abs(ti - GRASS_TOP_IDX) < 0.5 || abs(ti - GRASS_SIDE_IDX) < 0.5;
    if (isGrassBlock) {
      float bx = vWorldPos.x * 0.01;
      float bz = vWorldPos.z * 0.01;
      float biomeN = sin(bx * 3.7) * cos(bz * 2.9) + sin(bx * 1.3 + bz * 0.7) * 0.5;
      biomeN = biomeN / 1.5; // normalize to roughly [-1, 1]
      vec3 tint = vec3(0.88 + biomeN * 0.12, 1.0 + biomeN * 0.06, 0.82 + biomeN * 0.08);
      texel.rgb *= tint;
    }

    float light = clamp(vColor.r * dayNight, 0.0, 1.0);
    float alpha = isWater ? 0.65 : texel.a;

    // Apply shadow: ambient + direct with warm color bleeding
    float ambient = light * 0.3;
    float direct = light * 0.7 * shadowFactor;
    float totalLight = ambient + direct;

    // Add point light contribution (torch/lantern/lava glow)
    totalLight = max(totalLight, pointLight * vColor.r);
    // Add per-vertex block light from BFS propagation
    totalLight = max(totalLight, vBlockLight);

    // Warm sunlight tint on lit areas
    vec3 warmTint = mix(vec3(1.0), vec3(1.08, 1.02, 0.92), uDaylight * direct);
    // Cool bounce light in shadows (subtle blue-purple)
    vec3 shadowTint = mix(vec3(1.0), vec3(0.92, 0.93, 1.06), (1.0 - shadowFactor) * uDaylight * 0.5);

    vec3 litColor = texel.rgb * totalLight * aoFactor * warmTint * shadowTint;
    litColor += texel.rgb * pointTint;
    baseColor = vec4(litColor, alpha);
  }

  float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
  gl_FragColor = vec4(
    mix(baseColor.rgb, uFogColor, fogFactor),
    baseColor.a
  );
}
