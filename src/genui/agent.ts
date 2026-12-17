import {
  ACCOUNTS,
  MONTHLY_BUDGET,
  avalanche,
  minimumsOnly,
  monthLabel,
  monthlyInterest,
  totalBalance,
  usd,
  weightedApr,
} from "../data/accounts";
import type { StreamEvent, UINode } from "./schema";

/**
 * A mock agent. In production this is a model returning the same JSON:
 * the UI can't tell the difference, which is the point. Both sides agree
 * on one contract, so design work can start before the backend exists.
 */

export const SUGGESTED_PROMPTS = [
  "How do I pay off my cards fastest?",
  "Where am I paying the most interest?",
  "Show me all my accounts",
] as const;

interface Answer {
  summary: string;
  ui: UINode;
}

let uid = 0;
const id = (prefix: string) => `${prefix}_${++uid}`;

function payoffPlan(): Answer {
  const plan = avalanche();
  const baseline = minimumsOnly();
  const saved = baseline.totalInterest - plan.totalInterest;
  const sooner = baseline.months - plan.months;
  const cards = ACCOUNTS.filter((a) => a.type === "credit_card");
  const highest = [...ACCOUNTS].sort((a, b) => b.apr - a.apr)[0];

  return {
    summary: `With ${usd(MONTHLY_BUDGET)} a month, paying the highest APR first clears your cards fastest and costs the least in interest.`,
    ui: {
      id: id("stack"),
      type: "stack",
      props: { gap: "md" },
      children: [
        {
          id: id("grid"),
          type: "grid",
          props: { columns: 3 },
          children: [
            { id: id("stat"), type: "stat", props: { label: "Total debt", value: usd(totalBalance()), detail: `${ACCOUNTS.length} accounts` } },
            { id: id("stat"), type: "stat", props: { label: "Weighted APR", value: `${weightedApr().toFixed(1)}%`, detail: "By balance" } },
            { id: id("stat"), type: "stat", props: { label: "Debt-free", value: monthLabel(plan.months), detail: `${plan.months} months`, tone: "accent" } },
          ],
        },
        {
          id: id("bars"),
          type: "bars",
          props: {
            title: "Credit card APR",
            unit: "percent",
            data: cards.map((c) => ({ label: c.name, value: c.apr })).sort((a, b) => b.value - a.value),
            highlight: highest.name,
          },
        },
        {
          id: id("timeline"),
          type: "timeline",
          props: {
            title: "Payoff order, highest APR first",
            items: plan.order.map((o) => {
              const acc = ACCOUNTS.find((a) => a.id === o.id)!;
              return { label: o.name, date: monthLabel(o.month), detail: `${acc.apr}% APR` };
            }),
          },
        },
        {
          id: id("callout"),
          type: "callout",
          props: {
            tone: "success",
            title: `Saves ${usd(saved)} in interest`,
            body: `Compared with paying only the minimums, you're debt-free ${sooner} months sooner. Highest APR first also beats smallest balance first, because every extra dollar goes where it costs the most.`,
          },
        },
      ],
    },
  };
}

function interestBreakdown(): Answer {
  const rows = ACCOUNTS.map((a) => ({ label: a.name, value: monthlyInterest(a) })).sort(
    (a, b) => b.value - a.value,
  );
  const total = rows.reduce((s, r) => s + r.value, 0);
  const top = rows[0];
  const topAccount = ACCOUNTS.find((a) => a.name === top.label)!;
  const largest = [...ACCOUNTS].sort((a, b) => b.balance - a.balance)[0];

  return {
    summary: `You're paying about ${usd(total)} in interest this month. ${top.label} costs the most.`,
    ui: {
      id: id("stack"),
      type: "stack",
      props: { gap: "md" },
      children: [
        {
          id: id("grid"),
          type: "grid",
          props: { columns: 2 },
          children: [
            { id: id("stat"), type: "stat", props: { label: "Interest this month", value: usd(total), detail: `Across ${ACCOUNTS.length} accounts`, tone: "warning" } },
            { id: id("stat"), type: "stat", props: { label: "Interest per year", value: usd(total * 12), detail: "At current balances" } },
          ],
        },
        {
          id: id("bars"),
          type: "bars",
          props: { title: "Monthly interest by account", unit: "usd", data: rows, highlight: top.label },
        },
        {
          id: id("callout"),
          type: "callout",
          props: {
            tone: "warning",
            title: "Balance isn't the whole story",
            body: `${topAccount.name} costs ${usd(top.value)} a month on a ${usd(topAccount.balance)} balance. That's more than your ${largest.name}, which is ${(largest.balance / topAccount.balance).toFixed(1)}x larger. Rate matters more than size.`,
          },
        },
      ],
    },
  };
}

function allAccounts(): Answer {
  return {
    summary: `Here are your ${ACCOUNTS.length} connected accounts, ${usd(totalBalance())} in total.`,
    ui: {
      id: id("stack"),
      type: "stack",
      props: { gap: "md" },
      children: [
        {
          id: id("accounts"),
          type: "accounts",
          props: {
            title: "Connected accounts",
            rows: ACCOUNTS.map(({ name, type, balance, apr }) => ({ name, type, balance, apr })),
          },
        },
        // Deliberately unknown: shows the renderer falling back safely.
        { id: id("x"), type: "sparkline", props: {} },
      ],
    },
  };
}

export function answer(prompt: string): Answer {
  const p = prompt.toLowerCase();
  if (p.includes("interest") || p.includes("cost")) return interestBreakdown();
  if (p.includes("account") || p.includes("show") || p.includes("list")) return allAccounts();
  return payoffPlan();
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

/**
 * Stream an answer the way a model would: think, stream a sentence token by
 * token, then send UI nodes one at a time, parents before children.
 */
export async function* streamAnswer(
  prompt: string,
  signal: AbortSignal,
  speed = 1,
): AsyncGenerator<StreamEvent> {
  const { summary, ui } = answer(prompt);

  yield { type: "status", status: "thinking" };
  await sleep(900 / speed, signal);

  yield { type: "status", status: "streaming" };
  for (const token of summary.split(/(?<= )/)) {
    await sleep(28 / speed, signal);
    yield { type: "text", value: token };
  }

  const walk = function* (node: UINode, parentId: string | null): Generator<StreamEvent> {
    const { children, ...rest } = node;
    yield { type: "node", parentId, node: rest };
    for (const child of children ?? []) yield* walk(child, node.id);
  };

  for (const event of walk(ui, null)) {
    await sleep(170 / speed, signal);
    yield event;
  }

  yield { type: "status", status: "done" };
}
