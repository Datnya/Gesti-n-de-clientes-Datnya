import test from "node:test";
import assert from "node:assert/strict";
import { financeRows, annualStats, periodTotals } from "../src/lib/finance.ts";
import {
  toggleValues,
  monthEvents,
  encodeNotes,
  readNotes,
} from "../src/lib/workspace.ts";
const day = "2026-12-17";
const make = (date, amount, kind = "income", currency = "PEN") => ({
  occurred_on: date,
  amount,
  kind,
  currency,
});
const transactions = [
  make("2026-10-01", 500),
  make("2026-10-02", 50, "expense"),
  make("2026-09-30", 800),
  make("2026-09-11", 120, "expense"),
  make("2026-08-03", 100, "income", "USD"),
  make("2026-12-30", 2000),
  make("2025-09-01", 50),
];
test("Mes, año y estadísticas usan las mismas operaciones sin mezclar monedas ni fechas futuras", () => {
  const data = { transactions, events: [] };
  const october = financeRows(data, "2026-10", day);
  assert.deepEqual(periodTotals(october, "PEN"), {
    income: 500,
    expense: 50,
    balance: 450,
    count: 2,
  });
  const rows = financeRows(data, "2026", day);
  assert.equal(periodTotals(rows, "PEN").balance, 1130);
  const stats = annualStats(rows, "PEN", 2026, day);
  assert.equal(stats.high[0].key, "09");
  assert.equal(stats.low[0].key, "10");
  assert.equal(stats.spending[0].key, "09");
  assert.equal(annualStats(rows, "USD", 2026, day).high[0].key, "08");
  assert.equal(annualStats([], "PEN", 2026, day).low.length, 0);
});
const schedule = (frequency) => ({
  id: "a",
  event_date: "2026-10-02",
  title: "Luz",
  notes: encodeNotes(null, {
    months: [],
    rule: {
      category: "Casa",
      frequency,
      currency: "PEN",
      amount: 75.5,
      paid: {},
    },
  }),
});
test("Al marcar un gasto se añade una única vez al periodo y se conserva el importe al cambiar la serie", () => {
  const e = schedule("monthly");
  const rows = () =>
    financeRows({ transactions: [], events: [e] }, "2026", day);
  assert.equal(rows().length, 0);
  const nov = () => monthEvents([e], 2026, 10)[0];
  assert.equal(nov().event_date, "2026-11-02");
  Object.assign(e, toggleValues(nov()));
  assert.equal(nov().completed, true);
  assert.equal(monthEvents([e], 2026, 11)[0].completed, false);
  const meta = readNotes(e.notes);
  meta.rule.amount = 90;
  e.notes = encodeNotes(null, meta);
  assert.equal(periodTotals(rows(), "PEN").expense, 75.5);
  Object.assign(e, toggleValues(nov()));
  assert.equal(rows().length, 0);
});
test("Repetición anual, 29 de febrero y fin de serie", () => {
  const e = { ...schedule("yearly"), event_date: "2024-02-29" };
  assert.equal(monthEvents([e], 2024, 2).length, 0);
  assert.equal(monthEvents([e], 2025, 1)[0].event_date, "2025-02-28");
  assert.equal(monthEvents([e], 2028, 1)[0].event_date, "2028-02-29");
  const meta = readNotes(e.notes);
  meta.rule.end = "2025-12-31";
  e.notes = encodeNotes(null, meta);
  assert.equal(monthEvents([e], 2026, 1).length, 0);
});
