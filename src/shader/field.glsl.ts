import { simplexNoise3D } from "./noise.glsl";

export const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  // A full-screen quad: ignore the camera entirely.
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * A topographic field: contour lines of slowly moving, domain-warped noise.
 * Contours read as precise and technical, like a map or a chart, rather than
 * as decoration. Every visual parameter is a uniform React can drive.
 */
export const fragmentShader = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uIntensity;       // 0 = idle, 1 = thinking
uniform vec3  uColor;           // brand accent from the theme engine
uniform vec3  uBg;              // background from the theme engine
uniform vec2  uPointer;         // 0..1 in canvas space
uniform float uPointerStrength; // eases in and out with movement
uniform vec2  uResolution;
uniform float uPixelRatio;      // keeps lines about one CSS pixel wide on any screen

varying vec2 vUv;

${simplexNoise3D}

float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * snoise(p);
    p *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

// Anti-aliased line at every integer value of x, about one CSS pixel wide at any zoom.
float contour(float x, float width) {
  float d = 0.5 - abs(fract(x) - 0.5);
  return 1.0 - smoothstep(0.0, fwidth(x) * width * uPixelRatio, d);
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
  vec2 m = vec2((uPointer.x - 0.5) * aspect, uPointer.y - 0.5);

  // The pointer raises the terrain under it, so lines bend around the cursor.
  float dm = length(p - m);
  float lift = exp(-dm * dm * 9.0) * uPointerStrength;

  float t = uTime * (0.025 + 0.09 * uIntensity);

  // Domain warping: noise displaced by more noise gives organic, flowing shapes.
  vec2 q = vec2(fbm(vec3(p * 1.1, t)), fbm(vec3(p * 1.1 + 5.2, t)));
  float h = fbm(vec3(p * 1.35 + q * 0.65, t * 0.7)) + lift * 0.3;

  float x = h * 15.0;
  float minor = contour(x, 1.1);
  float major = contour(x / 5.0, 1.4);

  // Fade toward the bottom so content below stays calm and readable.
  float fade = smoothstep(0.0, 0.6, vUv.y) * (1.0 - 0.35 * smoothstep(0.6, 1.0, vUv.y));
  float energy = 0.55 + 0.45 * uIntensity;

  float a = (minor * 0.16 + major * 0.38) * fade * energy;
  a += lift * minor * 0.55;

  // Faint dot grid in screen space: a nod to graph paper.
  vec2 cell = mod(gl_FragCoord.xy, 24.0) - 12.0;
  float dotMask = 1.0 - smoothstep(0.7, 1.5, length(cell));

  vec3 col = mix(uBg, uColor, clamp(a, 0.0, 1.0));
  col += dotMask * 0.03 * fade;

  // A soft glow behind the headline that brightens while the agent thinks.
  float halo = exp(-pow(length(p - vec2(0.0, 0.12)), 2.0) * 2.6) * (0.05 + 0.1 * uIntensity);
  col = mix(col, uColor, halo);

  gl_FragColor = vec4(col, 1.0);
}
`;
