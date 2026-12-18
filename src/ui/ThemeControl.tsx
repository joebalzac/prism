import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { glowPalette } from "../theme/engine";
import { PRESETS } from "../theme/presets";

interface Props {
  value: string;
  onChange: (hex: string) => void;
}

const HEX = /^#?[0-9a-f]{6}$/i;

/** Each swatch previews the light the shader will make from it, not just the flat color. */
const swatchStyle = (hex: string) => {
  const g = glowPalette(hex);
  return { "--sw": hex, "--sw-a": g.a, "--sw-b": g.b, "--sw-c": g.c } as CSSProperties;
};

export function ThemeControl({ value, onChange }: Props) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  const commit = (v: string) => {
    if (HEX.test(v)) onChange(v.startsWith("#") ? v : `#${v}`);
  };

  return (
    <div className="theme-control" role="group" aria-label="Brand color">
      <div className="swatches">
        {PRESETS.map((p) => (
          <button
            key={p.value}
            type="button"
            className="swatch"
            style={swatchStyle(p.value)}
            aria-label={`Use ${p.name}`}
            aria-pressed={value.toLowerCase() === p.value}
            onClick={() => onChange(p.value)}
          />
        ))}
      </div>
      <label className="hex-input">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Pick any brand color"
        />
        <input
          type="text"
          value={draft}
          spellCheck={false}
          maxLength={7}
          onChange={(e) => {
            setDraft(e.target.value);
            commit(e.target.value);
          }}
          aria-label="Brand color hex"
        />
      </label>
    </div>
  );
}
