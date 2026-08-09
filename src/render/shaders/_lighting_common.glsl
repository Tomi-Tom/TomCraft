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
    // `pointLights[i].position` is NOT in world space: WebGLLights premultiplies
    // every point-light position by the camera's viewMatrix before uploading it,
    // so the uniform is in view space. Subtracting a world-space `worldPos` from
    // it mixed two frames of reference and made torch halos slide across the
    // terrain whenever the camera moved. We bring the fragment into view space
    // rather than adding a bespoke world-space uniform: `viewMatrix` is already
    // supplied by Three.js to every fragment shader, so this costs no plumbing.
    // The view transform is a rigid motion, hence `length()` below — and the
    // distance attenuation built on it — is unchanged by the space swap.
    vec3 viewPos = (viewMatrix * vec4(worldPos, 1.0)).xyz;
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      vec3 lDir = pointLights[i].position - viewPos;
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
    // The space fix above rescued a code path that never fired: `d` used to be
    // the gap between a view-space and a world-space point, i.e. hundreds of
    // blocks, so `d < dist` was always false and no torch ever lit anything.
    // Now that it does, the tint needs the cap the intensity already had —
    // sixteen overlapping torches would otherwise blow the colour out.
    outTint = min(outTint, vec3(0.6));
  #endif
  return pointLight;
}
