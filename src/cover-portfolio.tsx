/**
 * Portfolio cover (1200x630, rendered at 4x): the live Prism hero in a window
 * on a soft gradient, matching the other covers on josephbalzac.com.
 * Run `npm run dev` and open /cover-portfolio.html.
 */
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles.css";
import "./cover-portfolio.css";
import { SUGGESTED_PROMPTS } from "./genui/agent";
import Field from "./shader/Field";
import { applyTheme, createTheme, glowPalette } from "./theme/engine";
import { PRESETS } from "./theme/presets";

const brand = PRESETS[0].value;
const theme = createTheme(brand)!;
applyTheme(theme);

/** Same gem as the live swatches, flattened into one background for a still. */
const gem = (hex: string) => {
  const g = glowPalette(hex);
  return `radial-gradient(circle at 32% 28%, ${g.c} 0 14%, transparent 46%), radial-gradient(circle at 70% 78%, ${g.b}, transparent 62%), linear-gradient(150deg, ${g.a}, ${hex} 70%)`;
};

function Cover() {
  return (
    <MotionConfig reducedMotion="always">
      <div className="pc">
        <div className="pc-window">
          <Field
            state="thinking"
            color={theme.tokens["--accent-hex"]}
            background={theme.tokens["--bg-hex"]}
            maxDpr={4}
            freezePulseAt={1.05}
          />
          <div className="pc-nav">
            <span className="wordmark">
              <span className="mark" aria-hidden />
              Prism
            </span>
            <span className="pc-swatches">
              {PRESETS.map((p) => (
                <span
                  key={p.value}
                  className={p.value === brand ? "is-on" : undefined}
                  style={{ background: gem(p.value) }}
                />
              ))}
            </span>
          </div>
          <div className="pc-hero">
            <span className="eyebrow">Open source · v0.1</span>
            <h1>Interfaces that assemble themselves.</h1>
            <div className="prompt-bar">
              <input value="" placeholder="Ask about the sandbox accounts…" readOnly />
              <span className="btn-primary">Ask</span>
            </div>
            <div className="pc-chips">
              {SUGGESTED_PROMPTS.slice(0, 2).map((p) => (
                <span key={p} className="suggestion">{p}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Cover />
  </StrictMode>,
);
