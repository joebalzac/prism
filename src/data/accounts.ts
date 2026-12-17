/**
 * Sandbox data shaped like a liability-data API response.
 * Every value here is made up.
 */

export type AccountType = "credit_card" | "auto_loan" | "student_loan";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  apr: number; // percent
  minimum: number; // monthly
}

export const ACCOUNTS: Account[] = [
  { id: "acc_1", name: "Travel Rewards Card", type: "credit_card", balance: 4820, apr: 27.9, minimum: 120 },
  { id: "acc_2", name: "Everyday Cash Card", type: "credit_card", balance: 2310, apr: 22.4, minimum: 60 },
  { id: "acc_3", name: "Store Card", type: "credit_card", balance: 860, apr: 31.2, minimum: 35 },
  { id: "acc_4", name: "Auto Loan", type: "auto_loan", balance: 14200, apr: 6.9, minimum: 350 },
  { id: "acc_5", name: "Student Loan", type: "student_loan", balance: 21500, apr: 5.5, minimum: 240 },
];

export const MONTHLY_BUDGET = 1600;
const START = new Date(2027, 0, 1);

export const totalBalance = (accounts = ACCOUNTS) =>
  accounts.reduce((sum, a) => sum + a.balance, 0);

/** APR weighted by balance: what the average dollar of debt costs. */
export const weightedApr = (accounts = ACCOUNTS) =>
  accounts.reduce((sum, a) => sum + a.apr * a.balance, 0) / totalBalance(accounts);

export const monthlyInterest = (a: Account) => (a.balance * a.apr) / 100 / 12;

export interface PayoffResult {
  months: number;
  totalInterest: number;
  order: { id: string; name: string; month: number }[];
}

/**
 * Simulate paying every minimum, then putting the rest of the budget
 * toward one account at a time, in the given priority order.
 */
export function simulate(
  priority: (a: Account, b: Account) => number,
  monthlyBudget = MONTHLY_BUDGET,
): PayoffResult {
  const accounts = ACCOUNTS.map((a) => ({ ...a }));
  const order: PayoffResult["order"] = [];
  let totalInterest = 0;
  let month = 0;

  while (accounts.some((a) => a.balance > 0.01) && month < 600) {
    month++;
    for (const a of accounts) {
      if (a.balance <= 0) continue;
      const interest = monthlyInterest(a);
      a.balance += interest;
      totalInterest += interest;
    }

    let budget = monthlyBudget;
    for (const a of accounts) {
      if (a.balance <= 0) continue;
      const pay = Math.min(a.minimum, a.balance);
      a.balance -= pay;
      budget -= pay;
    }

    const targets = accounts.filter((a) => a.balance > 0).sort(priority);
    for (const a of targets) {
      if (budget <= 0) break;
      const pay = Math.min(budget, a.balance);
      a.balance -= pay;
      budget -= pay;
    }

    for (const a of accounts) {
      if (a.balance <= 0.01 && !order.some((o) => o.id === a.id)) {
        a.balance = 0;
        order.push({ id: a.id, name: a.name, month });
      }
    }
  }

  return { months: month, totalInterest, order };
}

export const avalanche = () => simulate((a, b) => b.apr - a.apr);
export const snowball = () => simulate((a, b) => a.balance - b.balance);
/** The baseline most people are on: minimums only, nothing extra. */
export const minimumsOnly = () =>
  simulate(() => 0, ACCOUNTS.reduce((sum, a) => sum + a.minimum, 0));

export function monthLabel(offset: number) {
  const d = new Date(START);
  d.setMonth(d.getMonth() + offset);
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export const usd = (n: number, digits = 0) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
