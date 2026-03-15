uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform vec2 uSunScreenPos;
uniform float uDaylight;
uniform float uIntensity;
uniform vec2 uResolution;

varying vec2 vUv;

const int NUM_SAMPLES = 80;
const float DECAY = 0.97;
const float DENSITY = 1.0;

void main() {
  vec4 sceneColor = texture2D(tScene, vUv);

  // Only during day, sun roughly in front of camera
  float sunOnScreen = step(-0.5, uSunScreenPos.x) * step(uSunScreenPos.x, 1.5)
                    * step(-0.5, uSunScreenPos.y) * step(uSunScreenPos.y, 1.5);
  float dayFactor = smoothstep(0.05, 0.4, uDaylight) * sunOnScreen;

  if (dayFactor < 0.01) {
    gl_FragColor = sceneColor;
    return;
  }

  // March from this pixel toward the sun, sampling scene brightness
  vec2 deltaUV = (vUv - uSunScreenPos) * DENSITY / float(NUM_SAMPLES);
  vec2 sampleUV = vUv;
  float illumination = 0.0;
  float decayFactor = 1.0;

  for (int i = 0; i < NUM_SAMPLES; i++) {
    sampleUV -= deltaUV;
    vec2 cUV = clamp(sampleUV, 0.001, 0.999);
    vec3 s = texture2D(tScene, cUV).rgb;
    // Sky/bright pixels contribute — threshold separates sky from terrain
    float brightness = dot(s, vec3(0.299, 0.587, 0.114));
    float isBright = smoothstep(0.55, 0.75, brightness);
    illumination += isBright * decayFactor;
    decayFactor *= DECAY;
  }

  illumination *= 0.012; // normalize

  // Radial falloff from sun position
  float dist = length(vUv - uSunScreenPos);
  float falloff = exp(-dist * 1.5);

  // Warm golden ray color
  vec3 rayColor = vec3(1.0, 0.88, 0.55) * illumination * uIntensity * dayFactor * falloff;

  gl_FragColor = vec4(sceneColor.rgb + rayColor, sceneColor.a);
}
