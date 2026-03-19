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
varying vec3 vNormal;


void main() {
  float dayNight = mix(0.35, 1.0, uDaylight);
  float aoFactor = mix(0.4, 1.0, vAo);

  // Shadow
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

  float shadowStrength = smoothstep(0.0, 0.4, uDaylight);
  float shadowFactor = mix(1.0, shadow, shadowStrength);

  // Point lights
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

  // Flat atlas UV computation
  float ti = floor(vTileIndex + 0.5);
  float texCol = mod(ti, uBlocksPerRow);
  float texRow = floor(ti / uBlocksPerRow);

  vec2 uv = fract(vUv);

  // Multi-layer animated ripple distortion
  float ripple1 = sin(vWorldPos.x * 2.0 + uTime * 1.5) * 0.015;
  float ripple2 = cos(vWorldPos.z * 2.5 + uTime * 1.1) * 0.012;
  float ripple3 = sin((vWorldPos.x + vWorldPos.z) * 1.8 + uTime * 2.0) * 0.008;
  uv.x = fract(uv.x + uTime * 0.04 + ripple1 + ripple3);
  uv.y = fract(uv.y + uTime * 0.02 + ripple2);

  vec2 atlasUV = vec2(
    (texCol + uv.x) / uBlocksPerRow,
    (texRow + uv.y) / uBlockRows
  );

  vec4 texel = texture2D(uAtlas, atlasUV);

  // Water color tinting — deep blue with depth-based darkening
  float depthFactor = clamp(vWorldPos.y / 64.0, 0.0, 1.0);
  vec3 shallowColor = vec3(0.2, 0.5, 0.8);
  vec3 deepColor = vec3(0.05, 0.15, 0.35);
  vec3 waterTint = mix(deepColor, shallowColor, depthFactor);

  // Blend atlas texture with water tint
  vec3 waterColor = mix(waterTint, texel.rgb, 0.35);

  // Sky reflection on top faces (view-dependent fresnel approximation)
  if (vNormal.y > 0.5) {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 3.0);
    vec3 skyColor = mix(vec3(0.5, 0.7, 1.0), uFogColor, 0.5) * dayNight;
    waterColor = mix(waterColor, skyColor, fresnel * 0.4);
  }

  // Edge foam — brighter near solid boundaries (approximated by AO)
  float foam = smoothstep(0.8, 0.3, vAo) * 0.15;
  waterColor += vec3(foam);

  // Lighting
  float light = clamp(vColor.r * dayNight, 0.0, 1.0);
  float ambient = light * 0.3;
  float direct = light * 0.7 * shadowFactor;
  float totalLight = ambient + direct;
  totalLight = max(totalLight, pointLight * vColor.r);
  totalLight = max(totalLight, vBlockLight);

  vec3 warmTint = mix(vec3(1.0), vec3(1.08, 1.02, 0.92), uDaylight * direct);
  vec3 litColor = waterColor * totalLight * aoFactor * warmTint;
  litColor += waterColor * pointTint;

  // Alpha: shallower = more transparent, deeper = more opaque
  float alpha = mix(0.5, 0.75, 1.0 - depthFactor);

  // Fog
  float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
  gl_FragColor = vec4(
    mix(litColor, uFogColor, fogFactor),
    alpha
  );
}
