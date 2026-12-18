import { readReceivable, receivableIncome } from "./receivables.ts";
import type { Currency, Data, Transaction } from "./types";
import { readNotes } from "./workspace.ts";

export const categories = [
  "Soporte anual",
  "APM Group",
  "Página web",
  "Plataforma",
  "Software a medida",
  "Aplicativo",
  "Herramientas adicionales",
];
export type FinanceRow = Transaction & {
  schedule?: string;
  receivablePayment?: string;
};

// Each settled occurrence lives with its rule, so a single save updates both views.
// Keep a snapshot per month so later edits cannot reprice past expenses.
export function financeRows(data: Data, period: string, day: string) {
  const rows: FinanceRow[] = [
    ...data.transactions.filter((t) => !readReceivable(t)),
    ...receivableIncome(data.transactions),
  ];
  for (const event of data.events) {
    const { rule } = readNotes(event.notes);
    if (!rule) continue;
    for (const payment of Object.values(rule.paid)) {
      rows.push({
        id: event.id + "-" + payment.date,
        owner_id: event.owner_id,
        created_at: event.created_at,
        schedule: event.id,
        client_id: event.client_id,
        description: payment.title,
        occurred_on: payment.date,
        amount: payment.amount,
        currency: payment.currency,
        category: payment.category,
        kind: "expense",
      });
    }
  }
  return rows
    .filter((t) => t.occurred_on.startsWith(period) && t.occurred_on <= day)
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
}
export function periodTotals(rows: Transaction[], currency: Currency) {
  let income = 0,
    expense = 0,
    count = 0;
  for (const row of rows) {
    if (row.currency !== currency) continue;
    const cents = Math.round(Number(row.amount) * 100);
    if (row.kind === "income") income += cents;
    else expense += cents;
    count++;
  }
  return {
    income: income / 100,
    expense: expense / 100,
    balance: (income - expense) / 100,
    count,
  };
}
export function annualStats(
  rows: Transaction[],
  currency: Currency,
  year: number,
  day: string,
) {
  const months = Array.from({ length: 12 }, (_, index) => {
    const key = String(index + 1).padStart(2, "0");
    const period = year + "-" + key;
    const items = rows.filter(
      (t) => t.occurred_on.startsWith(period) && t.occurred_on <= day,
    );
    return { key, period, index, ...periodTotals(items, currency) };
  });
  const active = months.filter((m) => m.count > 0);
  function extremes(field: "income" | "expense", low = false) {
    const values = active.map((m) => m[field]);
    const v = low ? Math.min(...values) : Math.max(...values);
    return active.filter((m) => m[field] === v);
  }
  return {
    months,
    high: extremes("income"),
    low: extremes("income", true),
    spending: extremes("expense"),
    max: Math.max(1, ...months.flatMap((m) => [m.income, m.expense])),
  };
}
