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
 * so bright edges roll off softly instead of clipping or banding. Steam curls
 * up off the planet in the brand's colors, and glows as each pulse passes.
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

// How much one pulse is glowing right now: a quick swell, then a slow fade.
float surgeOf(float age, float strength) {
  if (strength <= 0.0) return 0.0;
  return strength * smoothstep(0.0, 0.35, age) * exp(-age * 0.8);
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

  // The pointer stirs the steam like a hand through vapor: it parts around the
  // cursor and churns, more when it moves fast.
  vec2 toM = p - m;
  float near = exp(-dot(toM, toM) / 0.018) * uPointerStrength;
  float stir = 0.035 + 0.11 * uPointerSpeed;
  vec2 churn = vec2(snoise(vec3(toM * 16.0, uTime * 2.5)), snoise(vec3(toM * 16.0 + 9.3, uTime * 2.5)));
  vec2 pw = p + (normalize(toM + 1e-5) * stir + churn * 0.012 * (1.0 + 3.0 * uPointerSpeed)) * near;
  float dw = length(pw - C);
  vec2 dirW = (pw - C) / max(dw, 1e-4);

  // Pulses no longer draw rings. Each one is a surge of energy that swells
  // and fades, making the planet and its steam flare together.
  float surge = surgeOf(uPulseAge.x, uPulseStrength.x)
              + surgeOf(uPulseAge.y, uPulseStrength.y)
              + surgeOf(uPulseAge.z, uPulseStrength.z);

  vec3 light = vec3(0.0);

  // ---- The flat field, bent by passing waves. ----
  vec2 pb = p;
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
  float fieldLines = (minor * 0.08 + major * 0.2) * fade * energy + lift * minor * 0.15;
  vec3 fieldTint = mix(uColor, uColorB, smoothstep(-0.2, 0.6, p.y));
  light += fieldTint * fieldLines * (1.0 - inside);

  // ---- The rings, outside the planet. Pale at the front, brand color behind. ----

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

  // The surface drifts slowly on its own, like weather.
  float hs = fbm(nr * 2.1 + vec3(0.0, 0.0, uTime * 0.025));
  float land = smoothstep(-0.02, 0.12, hs);
  float surfaceLines = contour(hs * 9.0, 1.0) * smoothstep(0.0, 0.35, z);

  // How lit the surface is by the current surge.
  float hit = surge * 0.8;

  // Always there, but barely: enough to see it turning.
  vec3 surface = uColor * surfaceLines * 0.045 * (0.35 + ndl);
  // Lit by the pulse: lines in two hues, with land glowing faintly beneath.
  vec3 lineHue = mix(uColor, uColorB, land);
  surface += lineHue * surfaceLines * hit * (0.35 + 0.65 * ndl) * 0.9;
  surface += mix(uColor, uColorB, 0.5) * land * surge * 0.04;

  // Atmosphere: a thin limb that's brightest toward the sun, and flares when a ring crosses it.
  float fres = pow(1.0 - z, 4.0);
  float sunSide = smoothstep(-0.4, 0.9, dot(normalize(sp + 1e-4), normalize(sun.xy)));
  // The atmosphere breathes: its brightness shifts slowly around the limb.
  float breathe = 0.7 + 0.6 * (0.5 + 0.5 * snoise(vec3(dir * 2.6, uTime * 0.22)));
  vec3 limb = mix(uColor, uColorB, sunSide) * fres * (0.08 + 0.28 * sunSide) * breathe;
  limb += mix(uColorB, uColorC, 0.5) * fres * surge * 1.1;

  light += (surface + limb) * inside;

  // Haze just outside the limb: tight and bright, then wide and faint.
  float above = max(d - R, 0.0);
  float haze = exp(-above / 0.012) * 0.18 + exp(-above / 0.12) * 0.05;
  haze *= (1.0 - inside) * (0.5 + 0.5 * smoothstep(-0.6, 0.9, dot(dir, normalize(sun.xy)))) * breathe;
  haze *= 1.0 + 1.4 * surge;
  light += mix(uColorB, uColor, 0.4) * haze;

  // ---- Steam rising off the planet. ----
  // Wisps flow outward from the surface and curl as they rise. They're
  // ridged noise, so they read as thin streaks of vapor rather than fog.
  float rise = max(dw - R, 0.0);
  vec2 curl = vec2(snoise(vec3(p * 2.2, uTime * 0.12)), snoise(vec3(p * 2.2 + 4.7, uTime * 0.12)));
  vec3 sq = vec3(dirW * 3.2 + curl * 0.35, rise * 5.0 - uTime * 0.32);
  // Sharp ridges: high powers keep the wisps thin and crisp-edged.
  float wisp = pow(1.0 - abs(snoise(sq)), 7.0);
  float wisp2 = pow(1.0 - abs(snoise(sq * vec3(2.1, 2.1, 1.6) + 3.3)), 9.0);
  float plume = 0.45 + 0.55 * snoise(vec3(dir * 1.4, uTime * 0.07)); // where the steam is thickest
  float steam = (wisp * 0.9 + wisp2 * 0.55) * plume;
  steam *= smoothstep(0.0, 0.02, rise) * exp(-rise / 0.19);   // born at the surface, thins as it rises
  steam *= smoothstep(-0.35, 0.6, dir.y);                      // rises off the top, not the sides
  steam *= (1.0 - inside) * breathe;
  // Vivid color by density: the brand hue at the thin edges, the turned hue in
  // the body, and a pale hot core where wisps are densest.
  float dense = clamp(steam * 2.2, 0.0, 1.0);
  vec3 steamTint = mix(uColor, uColorB, smoothstep(0.15, 0.6, dense));
  steamTint = mix(steamTint, uColorC, smoothstep(0.7, 1.0, dense) * 0.7);
  // Rising steam shifts slowly from the turned hue back to the brand hue.
  steamTint = mix(steamTint, uColor, smoothstep(0.05, 0.3, rise) * 0.5);
  float steamGlow = 0.55 + 1.5 * surge;
  light += steamTint * steam * steamGlow;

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
