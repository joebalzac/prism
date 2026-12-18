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
 * A dark planet rising behind the headline, over a faint topographic field.
 *
 * Only its upper half shows, and it turns slowly on a tilted axis. It stays
 * dark: its surface and atmosphere only catch the light when a pulse passes.
 * Pulses rise from the planet and ripple across the whole hero, bending the
 * contour lines as they go. Light is added up, then tone-mapped and dithered,
 * so bright edges roll off softly instead of clipping or banding.
 */
export const fragmentShader = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uIntensity;       // 0 = idle, 1 = thinking
uniform vec3  uColor;           // brand accent from the theme engine
uniform vec3  uColorB;          // accent turned along the hue wheel, lighter
uniform vec3  uColorC;          // pale highlight for the wavefront
uniform vec3  uBg;              // background from the theme engine
uniform vec2  uPointer;         // 0..1 in canvas space
uniform float uPointerStrength; // eases in and out with movement
uniform vec2  uResolution;
uniform float uPixelRatio;      // keeps lines about one CSS pixel wide on any screen
uniform vec3  uPulseAge;        // seconds since each of three pulses started
uniform vec3  uPulseStrength;   // 0 = slot unused
uniform float uSpin;            // planet rotation in radians; the pointer can fling it
uniform float uPointerSpeed;    // 0..1, how fast the pointer is moving

varying vec2 vUv;

${simplexNoise3D}

const float WAVE_SPEED = 0.5; // canvas heights per second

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

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// Everything one pulse contributes at distance d from the planet's center.
struct Wave {
  float front;  // crisp leading edge
  float frontB; // the same edge, a hair behind: split like light through a prism
  float frontC;
  float glowLong; // slower glow, so the planet's surface lingers after a wave
  float echoes; // thinner rings trailing it
  float wake;   // soft glow left behind
  float bend;   // signed push used to bend the contour lines
};

void addPulse(inout Wave w, float d, float age, float strength, float start, float px) {
  if (strength <= 0.0) return;
  float r = start + age * WAVE_SPEED;
  float behind = r - d;
  float life = strength * smoothstep(0.0, 0.12, age) * exp(-age * 0.55);
  float edge = px * 1.2 + 0.0015;
  w.front += exp(-pow(behind / edge, 2.0)) * life;
  w.frontB += exp(-pow((behind - 0.007) / (edge * 1.3), 2.0)) * life;
  w.frontC += exp(-pow((behind - 0.015) / (edge * 1.7), 2.0)) * life;
  w.glowLong += smoothstep(0.0, 0.05, behind) * exp(-behind * 1.3) * life;
  float e = 0.0;
  for (int k = 1; k <= 3; k++) {
    float fk = float(k);
    e += exp(-pow((behind - fk * 0.03) / (edge * 0.8), 2.0)) * pow(0.5, fk);
  }
  w.echoes += e * life;
  w.wake += smoothstep(0.0, 0.03, behind) * exp(-behind * 3.5) * life;
  w.bend += sin(behind * 95.0) * exp(-pow(behind / 0.06, 2.0)) * life;
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
  vec2 m = vec2((uPointer.x - 0.5) * aspect, uPointer.y - 0.5);
  float px = 1.0 / uResolution.y;

  float t = uTime * (0.025 + 0.09 * uIntensity);

  // The planet: low and large, so only its upper half shows. Narrow screens get a smaller one.
  float R = min(0.66, 0.12 + aspect * 0.42);
  vec2 C = vec2(0.0, -0.5 - R * 0.1);
  vec2 fromC = p - C;
  float d = length(fromC);
  vec2 dir = fromC / max(d, 1e-4);
  float aa = fwidth(d);
  float inside = 1.0 - smoothstep(R - aa, R + aa, d);

  // The pointer disturbs the waves like a finger in water: they bulge around it
  // and break up a little, more when it moves fast.
  vec2 toM = p - m;
  float near = exp(-dot(toM, toM) / 0.018) * uPointerStrength;
  float stir = 0.035 + 0.11 * uPointerSpeed;
  vec2 churn = vec2(snoise(vec3(toM * 16.0, uTime * 2.5)), snoise(vec3(toM * 16.0 + 9.3, uTime * 2.5)));
  vec2 pw = p + (normalize(toM + 1e-5) * stir + churn * 0.012 * (1.0 + 3.0 * uPointerSpeed)) * near;
  float dw = length(pw - C);

  Wave w = Wave(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  float start = R * 0.35; // pulses begin inside the planet, so they light it first
  addPulse(w, dw, uPulseAge.x, uPulseStrength.x, start, px);
  addPulse(w, dw, uPulseAge.y, uPulseStrength.y, start, px);
  addPulse(w, dw, uPulseAge.z, uPulseStrength.z, start, px);
  // Rings thin out as they travel away from the planet.
  float reach = exp(-max(d - R, 0.0) * 0.9);

  vec3 light = vec3(0.0);

  // ---- The flat field, bent by passing waves. ----
  vec2 pb = p + dir * w.bend * 0.014;
  float dm = length(p - m);
  float lift = exp(-dm * dm * 9.0) * uPointerStrength;
  vec2 q = vec2(fbm(vec3(pb * 1.1, t)), fbm(vec3(pb * 1.1 + 5.2, t)));
  float h = fbm(vec3(pb * 1.35 + q * 0.65, t * 0.7)) + lift * 0.3;
  float x = h * 15.0;
  float minor = contour(x, 1.1);
  float major = contour(x / 5.0, 1.4);
  float fade = smoothstep(0.0, 0.6, vUv.y) * (1.0 - 0.35 * smoothstep(0.6, 1.0, vUv.y));
  float energy = 0.45 + 0.35 * uIntensity;
  // The wake makes the lines glow for a moment as it passes over them.
  float fieldLines = (minor * 0.08 + major * 0.2) * fade * (energy + w.wake * reach * 2.5) + lift * minor * 0.15;
  vec3 fieldTint = mix(uColor, uColorB, smoothstep(-0.2, 0.6, p.y));
  light += fieldTint * fieldLines * (1.0 - inside);

  // ---- The rings, outside the planet. Pale at the front, brand color behind. ----
  float out_ = (1.0 - inside) * reach;
  light += mix(uColorC, vec3(1.0), 0.25) * w.front * 0.85 * out_;
  light += uColorB * w.frontB * 0.7 * out_;
  light += uColor * w.frontC * 0.6 * out_;
  light += uColor * w.echoes * 0.55 * out_;
  light += uColorB * w.wake * 0.12 * out_;

  // ---- The planet. ----
  vec2 sp = fromC / R;
  float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
  vec3 n = vec3(sp, z);

  // Turn on a tilted axis, like a planet.
  float spin = uSpin;
  float cs = cos(spin), ss = sin(spin);
  vec3 nr = vec3(cs * n.x + ss * n.z, n.y, -ss * n.x + cs * n.z);
  float tilt = 0.42, ct = cos(tilt), st = sin(tilt);
  nr = vec3(nr.x, ct * nr.y - st * nr.z, st * nr.y + ct * nr.z);

  // Sun up and to the left, leaning a little toward the pointer.
  vec3 sun = normalize(vec3(mix(vec2(-0.55, 0.7), m - C, 0.25 * uPointerStrength), 0.5));
  float ndl = max(dot(n, sun), 0.0);

  float hs = fbm(nr * 2.1);
  float land = smoothstep(-0.02, 0.12, hs);
  float surfaceLines = contour(hs * 9.0, 1.0) * smoothstep(0.0, 0.35, z);

  // Where the pulse is on the surface right now.
  float hit = clamp(w.front * 1.2 + w.echoes * 0.6 + w.wake * 0.9 + w.glowLong * 0.45, 0.0, 1.5);

  // Always there, but barely: enough to see it turning.
  vec3 surface = uColor * surfaceLines * 0.045 * (0.35 + ndl);
  // Lit by the pulse: lines in two hues, with land glowing faintly beneath.
  vec3 lineHue = mix(uColor, uColorB, land);
  surface += lineHue * surfaceLines * hit * (0.35 + 0.65 * ndl) * 0.9;
  surface += mix(uColor, uColorB, 0.5) * land * w.wake * 0.05;
  surface += mix(uColorC, vec3(1.0), 0.4) * w.front * surfaceLines * 0.6;

  // Atmosphere: a thin limb that's brightest toward the sun, and flares when a ring crosses it.
  float fres = pow(1.0 - z, 4.0);
  float sunSide = smoothstep(-0.4, 0.9, dot(normalize(sp + 1e-4), normalize(sun.xy)));
  vec3 limb = mix(uColor, uColorB, sunSide) * fres * (0.08 + 0.28 * sunSide);
  float atEdge = exp(-pow((d - R) / 0.02, 2.0));
  limb += mix(uColorB, uColorC, 0.5) * fres * (w.front + w.frontB + w.wake + w.glowLong * 0.4) * 1.5;

  light += (surface + limb) * inside;

  // Haze just outside the limb: tight and bright, then wide and faint.
  float above = max(d - R, 0.0);
  float haze = exp(-above / 0.012) * 0.18 + exp(-above / 0.12) * 0.05;
  haze *= (1.0 - inside) * (0.5 + 0.5 * smoothstep(-0.6, 0.9, dot(dir, normalize(sun.xy))));
  haze *= 1.0 + 2.5 * (w.front + w.wake) * atEdge + 1.2 * w.wake;
  light += mix(uColorB, uColor, 0.4) * haze;

  // Faint dot grid in screen space: a nod to graph paper.
  vec2 cell = mod(gl_FragCoord.xy, 24.0) - 12.0;
  float dotMask = 1.0 - smoothstep(0.7, 1.5, length(cell));
  light += vec3(dotMask * 0.02 * fade * (1.0 - inside));

  // ---- Compose: the planet is darker than the sky, light is tone-mapped on top. ----
  vec3 base = mix(uBg, uBg * 0.4, inside);
  vec3 col = base + (1.0 - exp(-light * 1.35));
  // Dither to hide banding in the soft gradients.
  col += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;

  gl_FragColor = vec4(col, 1.0);
}
`;
