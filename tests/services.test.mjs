import test from "node:test";
import assert from "node:assert/strict";
import {
  firstDue,
  presetFor,
  serviceNotes,
  renewalSetup,
  readService,
  historicalReceipt,
} from "../src/lib/services.ts";
import { serviceCosts, annualYears } from "../src/lib/annual.ts";
import { monthlyNet } from "../src/lib/workspace.ts";
import { financeRows } from "../src/lib/finance.ts";
const service = {
  kind: "hosting",
  label: "Plan Running",
  currency: "PEN",
  billing_months: 12,
  first_purchased_on: "2026-01-02",
  due_date: "2027-01-02",
};
test("Running distingue la tarifa inicial del costo de renovar y respeta montos existentes", () => {
  assert.deepEqual(presetFor(), { plan: true, initial: 69.62, renewal: 100 });
  assert.equal(presetFor({ ...service, provider_cost: 99 }).renewal, 99);
  assert.equal(presetFor({ ...service, label: "Plan Ronin" }).plan, false);
  assert.equal(serviceCosts(service, [], [], [service]).initialPaid, false);
});
test("El vencimiento es un periodo exacto y admite meses cortos", () => {
  assert.equal(firstDue("2026-01-02", 12), "2027-01-02");
  assert.equal(firstDue("2024-02-29", 12), "2025-02-28");
  assert.equal(firstDue("2026-01-31", 1), "2026-02-28");
  assert.equal(firstDue("", 12), "");
});
test("El cobro anterior no se contabiliza en Finanzas ni crea el año de la renovación", () => {
  const form = new FormData();
  for (const [k, v] of Object.entries({
    initial_cost: "69.62",
    initial_paid: "on",
    client_paid: "on",
    received_on: "2026-01-03",
    received_amount: "180",
  }))
    form.set(k, v);
  const notes = serviceNotes("15 correos", renewalSetup(form));
  const r = { ...service, notes };
  assert.equal(readService(notes).notes, "15 correos");
  assert.equal(historicalReceipt([r], 2026).date, "2026-01-03");
  assert.equal(serviceCosts(r, [], [], [r]).initialPaid, true);
  assert.deepEqual(annualYears([r], [], []), [2026]);
  const data = {
    transactions: [],
    events: [],
    renewals: [r],
    annualBilling: [],
  };
  assert.deepEqual(financeRows(data, "2026", "2026-12-17"), []);
  assert.equal(monthlyNet(data, "2026-01-04").PEN, 0);
});
