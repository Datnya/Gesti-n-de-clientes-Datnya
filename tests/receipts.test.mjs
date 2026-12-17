import assert from "node:assert/strict";
import test from "node:test";
import {
  receiptDescription,
  movementTitle,
  packageLines,
} from "../src/lib/receipts.ts";
import { financeRows, periodTotals } from "../src/lib/finance.ts";
import { monthlyNet } from "../src/lib/workspace.ts";

const details = {
  title: "Página web",
  development: 450,
  packagePrice: 160,
  hosting: 69.62,
  domain: 40,
};
const payment = {
  id: "example",
  description: receiptDescription(details),
  amount: 610,
  kind: "income",
  category: "Cobro de cliente",
  currency: "PEN",
  occurred_on: "2026-11-15",
  created_at: "2026-12-17",
};
const data = {
  transactions: [payment],
  renewals: [],
  renewalPayments: [],
  annualBilling: [],
  events: [],
};

test("La fecha real, no la fecha de creación, determina el ingreso del mes", () => {
  assert.equal(monthlyNet(data, "2026-12-17").PEN, 0);
  assert.equal(monthlyNet(data, "2026-11-30").PEN, 500.38);
  assert.equal(
    periodTotals(financeRows(data, "2026-11", "2026-12-17"), "PEN").income,
    610,
  );
  assert.equal(financeRows(data, "2026-12", "2026-12-17").length, 0);
  assert.equal(movementTitle(payment.description), "Página web");
});

test("Los datos faltantes del paquete no inflan el ingreso neto", () => {
  const incomplete = {
    ...payment,
    description: receiptDescription({ ...details, domain: null }),
  };
  assert.deepEqual(
    monthlyNet({ ...data, transactions: [incomplete] }, "2026-11-30"),
    { PEN: 450, USD: 0, pending: 1 },
  );
});

test("Divide el paquete sin duplicar el total y conserva el importe cuando falta el desglose", () => {
  assert.deepEqual(
    packageLines(160, 70, 40, false).map(({ label, amount }) => [
      label,
      amount,
    ]),
    [
      ["Hosting", 70],
      ["Dominio", 40],
      ["Soporte técnico", 50],
    ],
  );
  assert.deepEqual(packageLines(160, null, 40, true), [
    { label: "Soporte, hosting y dominio", amount: 160, grouped: true },
  ]);
});
