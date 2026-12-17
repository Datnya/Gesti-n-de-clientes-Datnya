import test from "node:test";
import assert from "node:assert/strict";
import { financeRows, periodTotals } from "../src/lib/finance.ts";
import { monthlyNet } from "../src/lib/workspace.ts";
import { clientReceipts } from "../src/lib/receipts.ts";
import {
  pendingCategory,
  encodeReceivable,
  readReceivable,
  listReceivables,
  settlement,
} from "../src/lib/receivables.ts";

test("El saldo pendiente no cuenta como ingreso hasta confirmar la fecha real del pago", () => {
  const details = {
    debtor: "APM Group",
    type: "client",
    concept: "Saldo del servicio",
  };
  const base = { kind: "income", currency: "PEN", client_id: "apm" };
  const paid = {
    ...base,
    id: "initial",
    amount: 1000,
    category: "APM Group",
    description: "Abono",
    occurred_on: "2026-11-30",
  };
  const pending = {
    ...base,
    id: "balance",
    amount: 500,
    category: pendingCategory,
    description: encodeReceivable(details),
    occurred_on: "2026-12-10",
  };
  const data = {
    transactions: [paid, pending],
    renewals: [],
    renewalPayments: [],
    annualBilling: [],
    events: [],
  };
  assert.equal(monthlyNet(data, "2026-12-17").PEN, 0);
  assert.equal(
    periodTotals(financeRows(data, "2026-12", "2026-12-17"), "PEN").income,
    0,
  );
  assert.equal(clientReceipts(data.transactions, "apm").length, 1);
  assert.deepEqual(listReceivables(data.transactions), [
    { item: pending, details },
  ]);

  const collected = { ...pending, ...settlement(details, "2026-12-12") };
  const updated = { ...data, transactions: [paid, collected] };
  assert.equal(readReceivable(collected), null);
  assert.deepEqual(listReceivables(updated.transactions), []);
  assert.equal(collected.id, pending.id);
  assert.equal(monthlyNet(updated, "2026-12-17").PEN, 500);
  assert.equal(
    periodTotals(financeRows(updated, "2026", "2026-12-17"), "PEN").income,
    1500,
  );
  assert.equal(clientReceipts(updated.transactions, "apm").length, 2);
});
