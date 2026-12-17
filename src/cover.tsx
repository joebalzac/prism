/**
 * Cover image composition for portfolios and social previews.
 * Run `npm run dev`, open /cover.html, and screenshot at 1600x1000.
 * It renders the real components and the real shader, so the cover never
 * drifts from the product.
 */
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles.css";
import "./cover.css";
import { SUGGESTED_PROMPTS, answer } from "./genui/agent";
import { Renderer } from "./genui/Renderer";
import Field from "./shader/Field";
import { applyTheme, createTheme, formatOklch } from "./theme/engine";
import { PRESETS } from "./theme/presets";

const brand = PRESETS[0].value;
const theme = createTheme(brand)!;
applyTheme(theme);

const prompt = SUGGESTED_PROMPTS[0];
const { summary, ui } = answer(prompt);

function Cover() {
  return (
    <MotionConfig reducedMotion="always">
      <div className="cover">
        <Field state="thinking" color={theme.tokens["--accent-hex"]} background={theme.tokens["--bg-hex"]} />

        <div className="cover-copy">
          <span className="cover-mark" aria-hidden />
          <h1>Prism</h1>
          <p>Generative UI, themed from one color, over a live shader.</p>
          <div className="cover-swatches">
            {PRESETS.map((p) => (
              <span
                key={p.value}
                className={p.value === brand ? "is-on" : undefined}
                style={{ background: p.value }}
              />
            ))}
          </div>
          <code>{formatOklch(theme.base)}</code>
        </div>

        <div className="cover-panel panel output">
          <header className="output-head">
            <span className="question">{prompt}</span>
            <div className="tabs">
              <span className="tab" aria-selected="true">Rendered</span>
              <span className="tab">JSON</span>
            </div>
          </header>
          <p className="summary">{summary}</p>
          <Renderer node={ui} />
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
