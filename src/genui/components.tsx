import type { ReactNode } from "react";
import { motion } from "motion/react";
import type { z } from "zod";
import type {
  AccountsProps,
  BarsProps,
  CalloutProps,
  GridProps,
  StackProps,
  StatProps,
  TimelineProps,
} from "./schema";
import { usd } from "../data/accounts";

type P<S extends z.ZodTypeAny> = z.infer<S> & { children?: ReactNode };

export function Stack({ gap, children }: P<typeof StackProps>) {
  return <div className={`g-stack g-gap-${gap}`}>{children}</div>;
}

export function Grid({ columns, children }: P<typeof GridProps>) {
  return (
    <div className="g-grid" style={{ "--cols": columns } as React.CSSProperties}>
      {children}
    </div>
  );
}

export function Stat({ label, value, detail, tone }: P<typeof StatProps>) {
  return (
    <div className={`g-card g-stat g-tone-${tone}`}>
      <span className="g-label">{label}</span>
      <span className="g-stat-value">{value}</span>
      {detail && <span className="g-detail">{detail}</span>}
    </div>
  );
}

const formatValue = (unit: "percent" | "usd", v: number) =>
  unit === "percent" ? `${v.toFixed(1)}%` : usd(v);

export function Bars({ title, unit, data, highlight }: P<typeof BarsProps>) {
  const max = Math.max(...data.map((d) => d.value));
  const summary = data.map((d) => `${d.label}: ${formatValue(unit, d.value)}`).join(", ");
  return (
    <figure className="g-card g-bars">
      <figcaption className="g-title">{title}</figcaption>
      <ul aria-label={summary}>
        {data.map((d, i) => {
          const isHighlight = d.label === highlight;
          return (
            <li key={d.label} className={isHighlight ? "is-highlight" : undefined}>
              <span className="g-bar-label">{d.label}</span>
              <span className="g-bar-track" aria-hidden>
                <motion.span
                  className="g-bar-fill"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: d.value / max }}
                  transition={{ type: "spring", stiffness: 140, damping: 22, delay: i * 0.05 }}
                />
              </span>
              <span className="g-bar-value">{formatValue(unit, d.value)}</span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

export function Timeline({ title, items }: P<typeof TimelineProps>) {
  return (
    <div className="g-card g-timeline">
      <span className="g-title">{title}</span>
      <ol>
        {items.map((item, i) => (
          <motion.li
            key={item.label}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.08, duration: 0.3 }}
          >
            <span className="g-dot" aria-hidden />
            <div>
              <span className="g-tl-label">{item.label}</span>
              {item.detail && <span className="g-detail">{item.detail}</span>}
            </div>
            <time className="g-tl-date">{item.date}</time>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

export function Callout({ tone, title, body }: P<typeof CalloutProps>) {
  return (
    <div className={`g-callout g-callout-${tone}`} role="note">
      <span className="g-callout-title">{title}</span>
      <p>{body}</p>
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = {
  credit_card: "Credit card",
  auto_loan: "Auto loan",
  student_loan: "Student loan",
};

export function Accounts({ title, rows }: P<typeof AccountsProps>) {
  return (
    <div className="g-card g-accounts">
      <span className="g-title">{title}</span>
      <table>
        <thead>
          <tr>
            <th scope="col">Account</th>
            <th scope="col">Type</th>
            <th scope="col" className="num">Balance</th>
            <th scope="col" className="num">APR</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td>{r.name}</td>
              <td className="muted">{TYPE_LABEL[r.type] ?? r.type}</td>
              <td className="num">{usd(r.balance)}</td>
              <td className="num">{r.apr.toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shown for a node type the registry doesn't know. The rest of the UI keeps rendering. */
export function Unknown({ type }: { type: string }) {
  return <div className="g-fallback">Unsupported component: <code>{type}</code></div>;
}

/** Shown when a node's props fail validation. */
export function Invalid({ type, issues }: { type: string; issues: string }) {
  return (
    <div className="g-fallback">
      <code>{type}</code> received invalid props: {issues}
    </div>
  );
}
