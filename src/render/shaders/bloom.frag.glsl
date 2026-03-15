uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uDaylight;
uniform float uIntensity;

varying vec2 vUv;

void main() {
  vec4 color = texture2D(tScene, vUv);

  // Extract bright areas for bloom
  float brightness = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
  float bloomThreshold = 0.7;

  if (brightness < bloomThreshold) {
    gl_FragColor = color;
    return;
  }

  // Simple gaussian-like blur for glow
  vec2 texel = 1.0 / uResolution;
  vec3 bloom = vec3(0.0);
  float totalWeight = 0.0;

  for (int x = -3; x <= 3; x++) {
    for (int y = -3; y <= 3; y++) {
      float dist = float(x * x + y * y);
      float weight = exp(-dist * 0.15);
      vec2 offset = vec2(float(x), float(y)) * texel * 2.0;
      vec3 sample_c = texture2D(tScene, vUv + offset).rgb;
      float sampleBright = dot(sample_c, vec3(0.2126, 0.7152, 0.0722));
      bloom += sample_c * weight * step(bloomThreshold, sampleBright);
      totalWeight += weight;
    }
  }

  bloom /= totalWeight;

  // Warm tint to bloom
  bloom *= vec3(1.0, 0.95, 0.85);

  gl_FragColor = vec4(color.rgb + bloom * uIntensity, color.a);
}
