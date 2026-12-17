import { STEPS, toHex, type Theme } from "../theme/engine";

export function TokensPanel({ theme }: { theme: Theme }) {
  return (
    <section className="panel tokens" aria-labelledby="tokens-title">
      <header className="panel-head">
        <div>
          <h2 id="tokens-title">One color in, a theme out</h2>
          <p>
            The scale is generated in OKLCH, so each step looks evenly spaced. Hue stays fixed at{" "}
            {(theme.base.h ?? 0).toFixed(0)}°; only lightness is nudged until every pairing passes WCAG
            contrast.
          </p>
        </div>
        {theme.adjusted && <span className="badge">Adjusted for contrast</span>}
      </header>

      <ol className="scale" aria-label="Generated color scale">
        {STEPS.map((step) => {
          const c = theme.scale[step];
          return (
            <li key={step}>
              <span className="chip" style={{ background: toHex(c) }} />
              <span className="step">{step}</span>
              <span className="oklch">
                L {(c.l * 100).toFixed(0)}
                <br />C {c.c.toFixed(3).replace(/^0/, "")}
              </span>
            </li>
          );
        })}
      </ol>

      <table className="checks">
        <caption className="sr-only">Contrast checks</caption>
        <thead>
          <tr>
            <th scope="col">Pairing</th>
            <th scope="col" className="num">Ratio</th>
            <th scope="col" className="num">Needs</th>
            <th scope="col" className="num">Result</th>
          </tr>
        </thead>
        <tbody>
          {theme.checks.map((c) => (
            <tr key={c.label}>
              <td>{c.label}</td>
              <td className="num">{c.ratio.toFixed(2)}:1</td>
              <td className="num muted">{c.min}:1</td>
              <td className={`num ${c.pass ? "pass" : "fail"}`}>{c.pass ? "Pass" : "Fail"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
