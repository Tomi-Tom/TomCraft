// Shared helpers for terrain.frag.glsl and water.frag.glsl. Extracted in
// Phase 2.13 — these two blocks were copy-pasted across both shaders.
//
// Requires the includer to define:
//   varying vec3 vWorldPos;
//   varying float vBlockLight;          // (used by callers, not here)
//   uniform float uDaylight;
// And to have already #include'd <shadowmap_pars_fragment> /
// <lights_pars_begin> from Three.js.

float computeDirectionalShadowFactor(float daylight) {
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
  float shadowStrength = smoothstep(0.0, 0.4, daylight);
  return mix(1.0, shadow, shadowStrength);
}

// Accumulated point-light contribution. `outTint` returns the warm/colored
// bleed and the return value is the scalar intensity (0..1.2 capped).
float accumulatePointLights(vec3 worldPos, out vec3 outTint) {
  float pointLight = 0.0;
  outTint = vec3(0.0);
  #if NUM_POINT_LIGHTS > 0
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      vec3 lDir = pointLights[i].position - worldPos;
      float d = length(lDir);
      float dist = pointLights[i].distance;
      if (d < dist) {
        float att = clamp(1.0 - d / dist, 0.0, 1.0);
        att *= att;
        float contrib = att * pointLights[i].color.r;
        pointLight += contrib;
        outTint += pointLights[i].color * att * 0.3;
      }
    }
    pointLight = min(pointLight, 1.2);
  #endif
  return pointLight;
}
