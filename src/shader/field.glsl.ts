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
 * A topographic field with a sphere hidden behind the headline.
 *
 * The sphere is always there, as a dark shadow that hides the field behind it.
 * Pulses spread out from its center like sonar, and stay inside it: where a
 * wave passes, the rim and the contour lines wrapped around its surface light
 * up like current, then fade back to shadow.
 * Every visual parameter is a uniform React can drive.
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
uniform vec3  uPulseAge;        // seconds since each of three pulses started
uniform vec3  uPulseStrength;   // 0 = slot unused

varying vec2 vUv;

${simplexNoise3D}

const vec2  SPHERE_CENTER = vec2(0.0, 0.02);
const float SPHERE_RADIUS = 0.56;
const float WAVE_SPEED    = 0.5;  // canvas heights per second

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

// One pulse at distance d from the center.
// x: the thin bright wavefront. y: the glow it leaves behind, which decays.
vec2 pulse(float d, float age, float strength) {
  if (strength <= 0.0) return vec2(0.0);
  float r = age * WAVE_SPEED;
  float behind = r - d;
  float front = exp(-pow(behind / 0.03, 2.0));
  float wake = smoothstep(0.0, 0.04, behind) * exp(-behind * 2.6);
  float life = strength * smoothstep(0.0, 0.2, age) * exp(-age * 0.75);
  return vec2(front, wake) * life;
}

vec2 pulses(float d) {
  return pulse(d, uPulseAge.x, uPulseStrength.x)
       + pulse(d, uPulseAge.y, uPulseStrength.y)
       + pulse(d, uPulseAge.z, uPulseStrength.z);
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
  vec2 m = vec2((uPointer.x - 0.5) * aspect, uPointer.y - 0.5);

  float t = uTime * (0.025 + 0.09 * uIntensity);

  vec2 fromCenter = p - SPHERE_CENTER;
  float d = length(fromCenter);
  vec2 wave = pulses(d);
  float reveal = clamp(wave.x + wave.y, 0.0, 1.0);

  // ---- The flat field: quieter than before, so the sphere can lead. ----
  float dm = length(p - m);
  float lift = exp(-dm * dm * 9.0) * uPointerStrength;

  vec2 q = vec2(fbm(vec3(p * 1.1, t)), fbm(vec3(p * 1.1 + 5.2, t)));
  float h = fbm(vec3(p * 1.35 + q * 0.65, t * 0.7)) + lift * 0.3;

  float x = h * 15.0;
  float minor = contour(x, 1.1);
  float major = contour(x / 5.0, 1.4);

  float fade = smoothstep(0.0, 0.6, vUv.y) * (1.0 - 0.35 * smoothstep(0.6, 1.0, vUv.y));
  float energy = 0.5 + 0.4 * uIntensity;
  float terrain = (minor * 0.1 + major * 0.24) * fade * energy + lift * minor * 0.5;

  // ---- The sphere, lit only where a wave has reached it. ----
  float inside = 1.0 - smoothstep(SPHERE_RADIUS - fwidth(d) * 1.5, SPHERE_RADIUS, d);
  vec2 sp = fromCenter / SPHERE_RADIUS;
  float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
  vec3 n = vec3(sp, z);

  // Light leans toward the pointer, so the ball turns to face you.
  vec3 light = normalize(vec3(mix(vec2(-0.45, 0.55), (m - SPHERE_CENTER) * 2.0, uPointerStrength), 0.8));
  float diffuse = max(dot(n, light), 0.0);
  float rim = pow(1.0 - z, 2.4);

  // The same terrain, wrapped onto the ball and turning slowly.
  float ca = cos(uTime * 0.05), sa = sin(uTime * 0.05);
  vec3 sn = vec3(ca * n.x + sa * n.z, n.y, -sa * n.x + ca * n.z);
  float hs = fbm(sn * 1.3 + vec3(0.0, 0.0, t * 0.6));
  float lines = contour(hs * 7.0, 1.0);
  // Lines near the edge get dense; fade them so the rim reads cleanly.
  lines *= smoothstep(0.0, 0.25, z);

  // The wavefront itself runs along the lines like current: brighter and whiter.
  float current = lines * wave.x * 1.4;
  float sphere = (rim * 1.25 + lines * (0.12 + 0.42 * diffuse) + diffuse * 0.08) * reveal * inside;
  sphere += current * inside;
  // A thin silhouette just inside the edge, brightest when a wave reaches it.
  float edge = exp(-pow((d - SPHERE_RADIUS + 0.002) / (fwidth(d) * 1.6 + 0.0015), 2.0)) * inside;
  sphere += edge * (wave.x * 0.9 + wave.y * 0.5);
  // Between pulses the rim barely shows, so the shape is felt more than seen.
  sphere += rim * 0.05 * inside;

  // The ball is solid: it always hides the flat field behind it.

  // ---- Compose. Highlights lean toward white, the way light does. ----
  vec3 highlight = mix(uColor, vec3(1.0), 0.35);
  vec3 col = mix(uBg, uColor, clamp(terrain * (1.0 - inside), 0.0, 1.0));
  // Its shadow: darker than the page, so it reads even when unlit.
  col = mix(col, uBg * 0.45, inside * 0.85);
  col = mix(col, highlight, clamp(sphere, 0.0, 1.0));

  // Faint dot grid in screen space: a nod to graph paper.
  vec2 cell = mod(gl_FragCoord.xy, 24.0) - 12.0;
  float dotMask = 1.0 - smoothstep(0.7, 1.5, length(cell));
  col += dotMask * 0.025 * fade * (1.0 - inside);

  // A soft glow behind the headline that breathes with each pulse.
  float halo = exp(-pow(d, 2.0) * 3.0) * (0.03 + 0.08 * uIntensity + 0.08 * reveal * inside);
  col = mix(col, uColor, halo);

  gl_FragColor = vec4(col, 1.0);
}
`;
