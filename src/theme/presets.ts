/** Example brand colors. Deliberately generic: try any hex in the picker. */
export const PRESETS = [
  { name: "Indigo", value: "#5b5bd6" },
  { name: "Emerald", value: "#10b981" },
  { name: "Coral", value: "#f2555a" },
  { name: "Amber", value: "#f5a524" },
  { name: "Sky", value: "#38bdf8" },
  { name: "Navy", value: "#1e3a8a" },
] as const;

export const DEFAULT_BRAND = PRESETS[0].value;
