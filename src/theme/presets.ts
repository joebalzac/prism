import { clampChroma, formatHex } from "culori";

/**
 * Example brand colors, picked in OKLCH so each one sits near the edge of the
 * sRGB gamut at a lightness that glows on a dark background. Navy is
 * deliberately too dark, to show the engine lifting it until contrast passes.
 */
const oklch = (l: number, c: number, h: number) =>
  formatHex(clampChroma({ mode: "oklch", l, c, h }, "oklch")) ?? "#000000";

export const PRESETS = [
  { name: "Iris", value: oklch(0.6, 0.22, 282) },
  { name: "Aurora", value: oklch(0.8, 0.16, 168) },
  { name: "Coral", value: oklch(0.68, 0.2, 25) },
  { name: "Solar", value: oklch(0.83, 0.17, 78) },
  { name: "Glacier", value: oklch(0.76, 0.14, 228) },
  { name: "Orchid", value: oklch(0.67, 0.24, 328) },
  { name: "Navy", value: oklch(0.36, 0.14, 264) },
] as const;

export const DEFAULT_BRAND = PRESETS[0].value;
