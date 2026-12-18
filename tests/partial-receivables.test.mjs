import { test } from "node:test";
import assert from "node:assert/strict";
import {
  collectAmount,
  encodeReceivable,
  pendingCategory,
  listReceivables,
  receivableIncome,
} from "../src/lib/receivables.ts";
import { monthlyNet } from "../src/lib/workspace.ts";
import { financeRows, periodTotals } from "../src/lib/finance.ts";
import { clientReceipts } from "../src/lib/receipts.ts";
test("Los abonos suman al mes del cobro y reducen el saldo sin duplicar ingresos", () => {
  const initial = {
    id: "one",
    owner_id: "demo",
    client_id: "client",
    kind: "income",
    description: encodeReceivable({
      type: "loan",
      debtor: "Andrea",
      concept: "Préstamo",
    }),
    amount: 300,
    currency: "PEN",
    category: pendingCategory,
    occurred_on: "2027-01-10",
  };
  const first = {
    ...initial,
    ...collectAmount(initial, "2026-12-18", 150, "part1"),
  };
  assert.equal(first.amount, 150);
  assert.equal(listReceivables([first])[0].item.amount, 150);
  assert.equal(collectAmount(first, "2026-12-18", 151, "excess"), null);
  const data = {
    transactions: [first],
    events: [],
    annualBilling: [],
    renewals: [],
    renewalPayments: [],
  };
  assert.equal(monthlyNet(data, "2026-12-18").PEN, 150);
  assert.equal(
    periodTotals(financeRows(data, "2026-12", "2026-12-18"), "PEN").balance,
    150,
  );
  assert.equal(clientReceipts(data.transactions, "client").length, 1);
  const final = {
    ...first,
    ...collectAmount(first, "2027-01-10", 150, "part2"),
  };
  assert.equal(final.amount, 0);
  assert.equal(listReceivables([final]).length, 0);
  assert.equal(receivableIncome([final]).length, 2);
  assert.equal(
    monthlyNet({ ...data, transactions: [final] }, "2027-01-10").PEN,
    150,
  );
  assert.equal(
    monthlyNet({ ...data, transactions: [final] }, "2026-12-18").PEN,
    150,
  );
});
