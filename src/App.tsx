import { MotionConfig } from "motion/react";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { useGenerativeUI } from "./genui/useGenerativeUI";
import type { FieldState } from "./shader/Field";

// Three.js is most of the bundle. Load it after the content so text paints first.
const Field = lazy(() => import("./shader/Field"));
import { applyTheme, createTheme } from "./theme/engine";
import { DEFAULT_BRAND } from "./theme/presets";
import { Output, PromptBar } from "./ui/Assistant";
import { ThemeControl } from "./ui/ThemeControl";
import { TokensPanel } from "./ui/TokensPanel";

export const REPO_URL = "https://github.com/joebalzac/prism";

const PILLARS = [
  {
    title: "Generative UI",
    body: "JSON streams in as patches. A registry maps each type to a validated component, and unknown types fall back safely.",
    file: "src/genui/",
  },
  {
    title: "Theme engine",
    body: "One brand color becomes an OKLCH scale and semantic tokens, with contrast enforced by adjusting lightness.",
    file: "src/theme/engine.ts",
  },
  {
    title: "Shader field",
    body: "Contour lines of domain-warped noise. State, pointer and brand color reach the GPU as uniforms, never as re-renders.",
    file: "src/shader/",
  },
];

const MOTION = [
  { tool: "Motion", use: "Every UI transition here: nodes entering, bars growing, tabs.", verdict: "Used" },
  { tool: "Custom GLSL", use: "The hero. It's brand-defining and driven by live state and theme.", verdict: "Used" },
  { tool: "Rive", use: "Interactive, designer-owned animations with states, like an onboarding mascot.", verdict: "Next" },
  { tool: "Lottie", use: "Exported After Effects playback. Can't follow theme tokens or live data.", verdict: "Skipped" },
];

export default function App() {
  const [brand, setBrand] = useState<string>(DEFAULT_BRAND);
  const theme = useMemo(() => createTheme(brand), [brand]);
  const ui = useGenerativeUI();

  useEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);

  const fieldState: FieldState =
    ui.status === "thinking" || ui.status === "streaming" ? "thinking" : ui.status === "done" ? "done" : "idle";

  if (!theme) return null;

  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#main">Skip to content</a>

      <header className="nav">
        <a className="wordmark" href="#top" aria-label="Prism home">
          <span className="mark" aria-hidden />
          Prism
        </a>
        <div className="nav-right">
          <ThemeControl value={brand} onChange={setBrand} />
          <a className="nav-link" href={REPO_URL} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </header>

      <section className="hero" id="top">
        <Suspense fallback={<div className="field field-fallback" aria-hidden />}>
          <Field state={fieldState} color={theme.tokens["--accent-hex"]} background={theme.tokens["--bg-hex"]} />
        </Suspense>
        <div className="hero-inner">
          <span className="eyebrow">Open source · v0.1</span>
          <h1>Interfaces that assemble themselves.</h1>
          <p className="lede">
            A generative UI kit. JSON in, on-brand components out, themed from a single color and
            rendered over a live shader. Change the brand color above and everything follows.
          </p>
          <PromptBar ui={ui} />
        </div>
      </section>

      <main id="main" className="content">
        <Output ui={ui} />

        <TokensPanel theme={theme} />

        <section className="panel" aria-labelledby="built-title">
          <header className="panel-head">
            <div>
              <h2 id="built-title">How it's built</h2>
              <p>Three small systems with one contract between them: tokens.</p>
            </div>
          </header>
          <div className="pillars">
            {PILLARS.map((p) => (
              <article key={p.title} className="pillar">
                <h3>{p.title}</h3>
                <p>{p.body}</p>
                <code>{p.file}</code>
              </article>
            ))}
          </div>

          <h3 className="sub">Motion tooling</h3>
          <table className="checks motion-table">
            <thead>
              <tr>
                <th scope="col">Tool</th>
                <th scope="col">Where it fits</th>
                <th scope="col" className="num">Here</th>
              </tr>
            </thead>
            <tbody>
              {MOTION.map((m) => (
                <tr key={m.tool}>
                  <td>{m.tool}</td>
                  <td className="muted">{m.use}</td>
                  <td className="num">{m.verdict}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>

      <footer className="footer">
        <span>Built by Joseph Balzac. Sandbox data only.</span>
        <a href={REPO_URL} target="_blank" rel="noreferrer">MIT licensed on GitHub</a>
      </footer>
    </MotionConfig>
  );
}
