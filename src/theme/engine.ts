import {
  clampChroma,
  converter,
  formatHex,
  formatCss,
  parse,
  wcagContrast,
  type Oklch,
} from "culori";

/**
 * Theme engine: one brand color in, an accessible theme out.
 *
 * Everything is computed in OKLCH, where equal steps in lightness look
 * equally different to the eye (unlike HSL). That makes generated scales
 * feel even, and makes contrast predictable when we nudge a color.
 */

const toOklch = converter("oklch");

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Step = (typeof STEPS)[number];

/** Target lightness for each step. Hand-tuned, not linear: the mid-range gets more resolution. */
const LIGHTNESS: Record<Step, number> = {
  50: 0.97, 100: 0.93, 200: 0.87, 300: 0.79, 400: 0.71, 500: 0.63,
  600: 0.55, 700: 0.47, 800: 0.38, 900: 0.29, 950: 0.22,
};

/** Chroma tapers toward the extremes so light and dark steps don't go neon or muddy. */
const CHROMA_FACTOR: Record<Step, number> = {
  50: 0.18, 100: 0.32, 200: 0.55, 300: 0.78, 400: 0.94, 500: 1,
  600: 0.96, 700: 0.86, 800: 0.7, 900: 0.52, 950: 0.4,
};

export type Scale = Record<Step, Oklch>;

export interface ContrastCheck {
  label: string;
  ratio: number;
  min: number;
  pass: boolean;
}

export interface Theme {
  input: string;
  base: Oklch;
  scale: Scale;
  neutrals: Scale;
  tokens: Record<string, string>;
  checks: ContrastCheck[];
  /** True when the brand color had to be nudged to meet contrast. */
  adjusted: boolean;
}

const fmt = (c: Oklch) => formatCss(c) ?? "#000";
const hex = (c: Oklch) => formatHex(c) ?? "#000000";

/** Keep a color inside the sRGB gamut by reducing chroma, never by shifting hue. */
const inGamut = (c: Oklch): Oklch => clampChroma(c, "oklch") as Oklch;

export function parseColor(input: string): Oklch | null {
  const parsed = parse(input);
  if (!parsed) return null;
  const c = toOklch(parsed);
  return { mode: "oklch", l: c.l, c: c.c ?? 0, h: c.h ?? 0 };
}

export function buildScale(base: Oklch, chromaScale = 1): Scale {
  const scale = {} as Scale;
  for (const step of STEPS) {
    scale[step] = inGamut({
      mode: "oklch",
      l: LIGHTNESS[step],
      c: base.c * CHROMA_FACTOR[step] * chromaScale,
      h: base.h ?? 0,
    });
  }
  return scale;
}

/**
 * Move a color's lightness until it reaches `min` contrast against `against`.
 * Hue and chroma intent are kept; only lightness changes.
 */
export function ensureContrast(
  color: Oklch,
  against: Oklch,
  min: number,
  direction: "lighter" | "darker",
): { color: Oklch; changed: boolean } {
  let c = { ...color };
  let changed = false;
  const step = direction === "lighter" ? 0.01 : -0.01;
  for (let i = 0; i < 100 && wcagContrast(c, against) < min; i++) {
    c = inGamut({ ...c, l: Math.min(1, Math.max(0, c.l + step)) });
    changed = true;
  }
  return { color: c, changed };
}

/** The color with the better contrast on top of `bg`: near-white or near-black. */
function onColor(bg: Oklch): Oklch {
  const white: Oklch = { mode: "oklch", l: 0.99, c: 0, h: 0 };
  const black: Oklch = { mode: "oklch", l: 0.16, c: 0, h: 0 };
  return wcagContrast(white, bg) >= wcagContrast(black, bg) ? white : black;
}

/**
 * Create a dark theme from one brand color.
 * Neutrals are tinted with the brand hue at very low chroma, so the whole
 * UI feels related to the brand without looking colored.
 */
export function createTheme(input: string): Theme | null {
  const base = parseColor(input);
  if (!base) return null;

  const scale = buildScale(base);
  const neutrals = buildScale({ ...base, c: Math.min(base.c, 0.12) }, 0.12);

  const bg: Oklch = { mode: "oklch", l: 0.145, c: Math.min(base.c, 0.1) * 0.06, h: base.h };
  const surface: Oklch = { ...bg, l: 0.19 };
  const text = neutrals[50];
  const muted = neutrals[400];

  // The accent is the user's color, unless it can't be seen on the background.
  const accent = ensureContrast(inGamut(base), bg, 3, "lighter");
  // Text in the accent color needs the stricter 4.5:1.
  const accentText = ensureContrast(accent.color, bg, 4.5, "lighter");
  // Buttons need their label readable too. If neither white nor black reaches
  // 4.5:1 on the accent, nudge the button fill away from the label color.
  let accentFg = onColor(accent.color);
  let solid = accent.color;
  if (wcagContrast(accentFg, solid) < 4.5) {
    const isLightLabel = accentFg.l > 0.5;
    solid = ensureContrast(solid, accentFg, 4.5, isLightLabel ? "darker" : "lighter").color;
    accentFg = onColor(solid);
  }

  const tokens: Record<string, string> = {
    "--bg": fmt(bg),
    "--surface": fmt(surface),
    "--surface-raised": fmt({ ...surface, l: 0.23 }),
    "--border": fmt({ ...neutrals[800], l: 0.28 }),
    "--border-strong": fmt(neutrals[700]),
    "--text": fmt(text),
    "--text-muted": fmt(muted),
    "--text-faint": fmt(neutrals[600]),
    "--accent": fmt(accent.color),
    "--accent-solid": fmt(solid),
    "--accent-fg": fmt(accentFg),
    "--accent-text": fmt(accentText.color),
    "--accent-subtle": fmt({ ...scale[900], l: 0.26 }),
    "--accent-border": fmt({ ...scale[700], l: 0.42 }),
    // Raw values for the shader, which takes sRGB hex.
    "--accent-hex": hex(accent.color),
    "--bg-hex": hex(bg),
  };

  const checks: ContrastCheck[] = [
    { label: "Text on background", ratio: wcagContrast(text, bg), min: 4.5 },
    { label: "Muted text on background", ratio: wcagContrast(muted, bg), min: 4.5 },
    { label: "Accent text on background", ratio: wcagContrast(accentText.color, bg), min: 4.5 },
    { label: "Label on accent button", ratio: wcagContrast(accentFg, solid), min: 4.5 },
    { label: "Accent on background (UI)", ratio: wcagContrast(accent.color, bg), min: 3 },
  ].map((c) => ({ ...c, pass: c.ratio >= c.min }));

  return {
    input,
    base,
    scale,
    neutrals,
    tokens,
    checks,
    adjusted: accent.changed || accentText.changed || solid !== accent.color,
  };
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement) {
  for (const [name, value] of Object.entries(theme.tokens)) {
    root.style.setProperty(name, value);
  }
}

export const formatOklch = (c: Oklch) =>
  `oklch(${(c.l * 100).toFixed(1)}% ${c.c.toFixed(3)} ${(c.h ?? 0).toFixed(0)})`;

export const toHex = hex;

/**
 * Colors for light, not for surfaces. A glow on a dark background reads as
 * richer when it's near the edge of the gamut, so each of these asks for more
 * chroma than sRGB can show and lets clampChroma find the most vivid fit.
 * - a: the brand hue, at an emissive lightness
 * - b: turned 48° along the hue wheel and lifted, for depth and gradients
 * - c: a pale highlight, for the brightest edges
 */
export function glowPalette(input: string) {
  const base = parseColor(input);
  if (!base) return { a: input, b: input, c: "#ffffff" };
  const h = base.h ?? 0;
  // Near-grey brands stay near-grey: only boost colors that have a hue to begin with.
  const vivid = base.c < 0.03 ? base.c : 0.4;
  const a = inGamut({ mode: "oklch", l: Math.min(0.78, Math.max(0.62, base.l)), c: vivid, h });
  const b = inGamut({ mode: "oklch", l: Math.min(0.84, Math.max(0.7, base.l + 0.1)), c: vivid, h: h + 48 });
  const c = inGamut({ mode: "oklch", l: 0.93, c: Math.min(base.c, 0.08), h: h - 24 });
  return { a: hex(a), b: hex(b), c: hex(c) };
}
