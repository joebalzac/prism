import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { SUGGESTED_PROMPTS } from "../genui/agent";
import { Renderer } from "../genui/Renderer";
import type { useGenerativeUI } from "../genui/useGenerativeUI";

type GenUI = ReturnType<typeof useGenerativeUI>;

export function PromptBar({ ui }: { ui: GenUI }) {
  const [value, setValue] = useState("");
  const busy = ui.status === "thinking" || ui.status === "streaming";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const prompt = value.trim() || SUGGESTED_PROMPTS[0];
    ui.run(prompt);
    setValue("");
  };

  return (
    <div className="prompt">
      <form onSubmit={submit} className="prompt-bar">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ask about the sandbox accounts…"
          aria-label="Ask a question"
        />
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Working" : "Ask"}
        </button>
      </form>
      <div className="suggestions" aria-label="Suggested prompts">
        {SUGGESTED_PROMPTS.map((p) => (
          <button key={p} type="button" className="suggestion" onClick={() => ui.run(p)} disabled={busy}>
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Output({ ui }: { ui: GenUI }) {
  const [view, setView] = useState<"ui" | "json">("ui");

  if (ui.status === "idle") {
    return (
      <section className="panel output is-empty" aria-live="polite">
        <p>Pick a prompt. The answer streams in as JSON and renders with registered components only.</p>
      </section>
    );
  }

  return (
    <section className="panel output" aria-live="polite" aria-busy={ui.status !== "done"}>
      <header className="output-head">
        <span className="question">{ui.prompt}</span>
        <div className="tabs" role="tablist" aria-label="Output view">
          {(["ui", "json"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              className="tab"
              onClick={() => setView(v)}
            >
              {v === "ui" ? "Rendered" : "JSON"}
            </button>
          ))}
        </div>
      </header>

      <AnimatePresence mode="wait">
        {ui.status === "thinking" ? (
          <motion.div
            key="thinking"
            className="thinking"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <span className="pulse" aria-hidden />
            Thinking
          </motion.div>
        ) : (
          <motion.p key="text" className="summary" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {ui.text}
          </motion.p>
        )}
      </AnimatePresence>

      {view === "ui" ? (
        ui.tree && <Renderer key={ui.tree.id} node={ui.tree} />
      ) : (
        <pre className="json">
          <code>{ui.tree ? JSON.stringify(ui.tree, null, 2) : "// waiting for the first node"}</code>
        </pre>
      )}
    </section>
  );
}
