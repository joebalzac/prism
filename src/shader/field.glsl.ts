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
 * Colored chalk dust rising off a dark planet, lit like a flashlight in a dark room.
 *
 * Everything is black except the dust. A soft beam falls on the top of the
 * planet; each pulse turns the beam up, and the pointer is a second flashlight
 * that lights the dust around it and shows the planet's surface underneath.
 * Thin clouds of dust in the brand's three glow colors curl up off the planet,
 * and micro particles hang in the beam, like dust in a ray of sunlight.
 */
export const fragmentShader = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uIntensity;       // 0 = idle, 1 = thinking
uniform vec3  uColor;           // brand hue, vivid
uniform vec3  uColorB;          // brand hue turned along the wheel, lighter
uniform vec3  uColorC;          // pale highlight
uniform vec3  uBg;              // background from the theme engine
uniform vec2  uPointer;         // 0..1 in canvas space
uniform float uPointerStrength; // eases in and out with movement
uniform vec2  uResolution;
uniform float uPixelRatio;
uniform vec3  uPulseAge;        // seconds since each of three pulses started
uniform vec3  uPulseStrength;   // 0 = slot unused
uniform float uSpin;            // planet rotation in radians; the pointer can fling it
uniform float uPointerSpeed;    // 0..1, how fast the pointer is moving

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

// One layer of chalk specks on a pixel grid, drifting upward.
// density 0..1 is the share of cells holding a speck; pick chooses its color.
float specks(vec2 fc, float size, float speed, float seed, float density, out float pick) {
  vec2 g = fc / (size * uPixelRatio) - vec2(0.0, uTime * speed);
  vec2 id = floor(g);
  vec2 f = fract(g);
  float h = hash(id + seed);
  vec2 at = vec2(hash(id + seed + 1.7), hash(id + seed + 3.1)) * 0.6 + 0.2;
  float dotShape = smoothstep(0.42, 0.0, length(f - at));
  float on = step(1.0 - density, h);
  // Brightness breathes slowly and only a little: powder, not glitter.
  float breathe = 0.88 + 0.12 * sin(uTime * (0.3 + h * 0.4) + h * 40.0);
  pick = hash(id + seed + 5.3);
  return dotShape * on * breathe;
}

// Micro particles floating in the light. Sizes are in CSS pixels: one soft,
// tiny point per cell, each wandering on its own path and at its own depth.
float micro(vec2 fc, float cell, float radius, vec2 drift, float seed, float density, out float pick) {
  vec2 g = (fc / uPixelRatio - drift * uTime) / cell;
  vec2 id = floor(g);
  float h = hash(id + seed);
  float k = hash(id + seed + 2.3);
  vec2 at = vec2(0.5) + 0.3 * vec2(
    sin(uTime * (0.15 + 0.2 * k) + h * 6.283 + k * 17.0),
    cos(uTime * (0.12 + 0.2 * h) + k * 6.283 + h * 23.0));
  float q = length(fract(g) - at) * cell / radius;
  pick = hash(id + seed + 5.3);
  float depth = 0.25 + 0.75 * k * k; // most are faint, a few are close to the light
  return exp(-q * q) * smoothstep(1.0 - density, 1.0 - density + 0.08, h) * depth;
}

vec3 chalk(float pick) {
  // Mostly brand hue and its turned partner, with a few pale specks.
  return pick < 0.46 ? uColor : pick < 0.86 ? uColorB : uColorC;
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
  vec2 m = vec2((uPointer.x - 0.5) * aspect, uPointer.y - 0.5);
  vec2 fc = gl_FragCoord.xy;

  // The planet: low and large, so only its upper half shows.
  float R = min(0.66, 0.12 + aspect * 0.42);
  vec2 C = vec2(0.0, -0.5 - R * 0.1);
  vec2 fromC = p - C;
  float d = length(fromC);
  vec2 dir = fromC / max(d, 1e-4);
  float aa = fwidth(d);
  float inside = 1.0 - smoothstep(R - aa, R + aa, d);

  float surge = surgeOf(uPulseAge.x, uPulseStrength.x)
              + surgeOf(uPulseAge.y, uPulseStrength.y)
              + surgeOf(uPulseAge.z, uPulseStrength.z);

  // ---- Light. A soft beam on the planet's crown, and the pointer's flashlight. ----
  vec2 beamC = C + vec2(0.0, R + 0.06);
  vec2 tb = (p - beamC) * vec2(0.7, 1.0);
  float beam = exp(-dot(tb, tb) / 0.3);
  vec2 tm = p - m;
  float torch = exp(-dot(tm, tm) / 0.022) * uPointerStrength;
  float lit = beam * (0.55 + 0.2 * uIntensity + 1.3 * surge) + torch * 1.8;

  // The pointer parts the dust as it moves, like a hand through chalk.
  float near = exp(-dot(tm, tm) / 0.018) * uPointerStrength;
  vec2 churn = vec2(snoise(vec3(tm * 16.0, uTime * 2.5)), snoise(vec3(tm * 16.0 + 9.3, uTime * 2.5)));
  vec2 pw = p + (normalize(tm + 1e-5) * (0.03 + 0.09 * uPointerSpeed) + churn * 0.01) * near;
  float dw = length(pw - C);
  vec2 dirW = (pw - C) / max(dw, 1e-4);

  vec3 light = vec3(0.0);

  // ---- The dust cloud: where the specks live. ----
  float rise = max(dw - R, 0.0);
  float edgeDist = dw - R; // negative just inside the rim
  vec2 curl = vec2(snoise(vec3(p * 2.0, uTime * 0.1)), snoise(vec3(p * 2.0 + 4.7, uTime * 0.1)));
  vec3 sq = vec3(dirW * 3.0 + curl * 0.4, rise * 4.0 - uTime * 0.22);
  float cloud = pow(1.0 - abs(snoise(sq)), 3.0) * 0.8 + pow(1.0 - abs(snoise(sq * 2.1 + 3.3)), 4.0) * 0.4;
  cloud *= 0.45 + 0.55 * snoise(vec3(dirW * 1.4, uTime * 0.06)); // thicker in some places
  cloud *= exp(-rise / 0.2);                                     // thins as it rises
  // A dense layer hugging the surface, so the dust sits right on the planet.
  cloud += exp(-rise / 0.035) * (0.55 + 0.45 * snoise(vec3(dirW * 6.0, uTime * 0.15)));
  cloud *= smoothstep(-0.35, 0.6, dirW.y);                       // rises off the top, not the sides
  // It spills a hair over the rim instead of stopping short of it.
  cloud *= smoothstep(-0.025, 0.0, edgeDist);
  cloud = clamp(cloud, 0.0, 1.0);

  // Fine dust keeps to the heart of each cloud, with a rare larger mote.
  float pickA, pickB;
  float body = smoothstep(0.06, 0.6, cloud);
  float fine = specks(fc, 2.0, 4.5, 0.0, body * 0.6, pickA);
  float motes = specks(fc, 4.0, 2.0, 17.0, body * 0.05, pickB);
  light += (chalk(pickA) * fine * 0.95 + chalk(pickB) * motes * 0.7) * lit;
  // The chalky haze between the specks, in the same colors.
  vec3 hazeTint = mix(uColor, uColorB, smoothstep(0.2, 0.8, cloud));
  light += hazeTint * cloud * lit * 0.15;

  // ---- Micro particles: they fill the light itself, not just the clouds. ----
  // They gather where the beam is strongest and drift in loose, uneven currents.
  float air = smoothstep(-0.35, 0.75, snoise(vec3(p * 2.2 + curl * 0.35, uTime * 0.05)));
  float shaft = exp(-dot(tb, tb) / 0.075);
  float glow = clamp(shaft + torch, 0.0, 1.0) * smoothstep(-0.025, 0.0, edgeDist);
  float fill = air * glow * 0.9;
  vec2 fcW = fc + (pw - p) * uResolution.y * uPixelRatio; // the pointer parts these too
  float pickC, pickD, pickE;
  float m1 = micro(fcW, 3.6, 0.5, vec2(0.5, 2.5), 31.0, fill, pickC);
  float m2 = micro(fcW, 5.5, 0.6, vec2(-0.8, 3.5), 47.0, fill * 0.8, pickD);
  float m3 = micro(fcW, 14.0, 0.85, vec2(1.0, 5.0), 63.0, fill * 0.4, pickE);
  light += (chalk(pickC) * m1 + chalk(pickD) * m2 + chalk(pickE) * m3) * lit * (0.35 + 0.65 * glow) * 1.8;

  // ---- The planet: black, except where light falls on it. ----
  vec2 sp = fromC / R;
  float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
  vec3 n = vec3(sp, z);
  float cs = cos(uSpin), ss = sin(uSpin);
  vec3 nr = vec3(cs * n.x + ss * n.z, n.y, -ss * n.x + cs * n.z);
  float tilt = 0.42, ct = cos(tilt), st = sin(tilt);
  nr = vec3(nr.x, ct * nr.y - st * nr.z, st * nr.y + ct * nr.z);
  float hs = fbm(nr * 2.1 + vec3(0.0, 0.0, uTime * 0.025));
  float lines = contour(hs * 9.0, 1.0) * smoothstep(0.0, 0.35, z);

  // The flashlight shows the surface turning under it; pulses hint at it.
  float onSurface = torch * 0.55 + beam * surge * 0.12;
  light += mix(uColor, uColorB, smoothstep(-0.02, 0.12, hs)) * lines * onSurface * inside;
  // A thin rim where the light catches the edge.
  float fres = pow(1.0 - z, 5.0);
  light += mix(uColorB, uColorC, 0.4) * fres * (beam * (0.25 + 0.9 * surge) + torch) * 0.6 * inside;

  // ---- Compose. Pure dark, light tone-mapped on top, a hair of dither. ----
  vec3 base = mix(uBg * 0.7, uBg * 0.35, inside);
  vec3 col = base + (1.0 - exp(-light * 1.3));
  col += (hash(fc + fract(uTime) * 61.0) - 0.5) / 400.0;

  gl_FragColor = vec4(col, 1.0);
}
`;
