import test from "node:test";
import assert from "node:assert/strict";
import {
  matches,
  monthEvents,
  monthlyNet,
  activeClient,
  readNotes,
  encodeNotes,
  toggleValues,
} from "../src/lib/workspace.ts";

const client = {
  id: "a",
  company_name: "Sol",
  contact_name: "María",
  tax_id: "2045689",
  phone: "+51 983-245-120",
  notes: "datos",
};
const data = {
  renewals: [
    { client_id: "a", due_date: "2026-12-17" },
    { client_id: "a", due_date: "2026-12-16" },
  ],
  annualBilling: [],
  transactions: [],
  renewalPayments: [],
};
const day = "2026-12-17";
test("Directorio y estados sin duplicar clientes", () => {
  for (const q of ["maria", "sol", "98324", "2045"])
    assert.ok(matches(client, q));
  assert.equal(matches(client, "000"), false);
  assert.ok(activeClient(client, data, day));
  assert.ok(!activeClient(client, data, "2026-12-18"));
  for (const activity of ["active", "inactive"]) {
    const notes = encodeNotes(client.notes, { activity });
    assert.equal(readNotes(notes).notes, "datos");
    assert.equal(
      activeClient({ ...client, notes }, data, "2026-12-18"),
      activity === "active",
    );
  }
});
test("El día 2 se repite sin compartir la marca entre meses", () => {
  const e = {
    event_date: "2026-12-02",
    notes: encodeNotes("luz y agua", { months: [] }),
  };
  assert.deepEqual(monthEvents([e], 2026, 10), []);
  const jan = monthEvents([e], 2027, 0)[0];
  assert.equal(jan.event_date, "2027-01-02");
  Object.assign(e, toggleValues(jan));
  assert.equal(monthEvents([e], 2026, 11)[0].completed, false);
  const paid = monthEvents([e], 2027, 0)[0];
  assert.equal(paid.completed, true);
  assert.equal(monthEvents([e], 2027, 1)[0].completed, false);
  Object.assign(e, toggleValues(paid));
  assert.equal(monthEvents([e], 2027, 0)[0].completed, false);
  assert.equal(readNotes(e.notes).notes, "luz y agua");
});
test("El día 31 vuelve en marzo y se respeta el año bisiesto", () => {
  const e = {
    event_date: "2026-01-31",
    notes: encodeNotes(null, { months: [] }),
  };
  assert.equal(monthEvents([e], 2027, 1)[0].event_date, "2027-02-28");
  assert.equal(monthEvents([e], 2028, 1)[0].event_date, "2028-02-29");
  assert.equal(monthEvents([e], 2028, 2)[0].event_date, "2028-03-31");
  assert.deepEqual(monthEvents([{ ...e, notes: "tarea" }], 2028, 2), []);
  assert.deepEqual(toggleValues({ completed: true, notes: null }), {
    completed: false,
  });
});
const annual = {
  currency: "PEN",
  charged_on: day,
  charged_total: 350,
  billing_year: 2026,
  cost_breakdown: {
    version: 2,
    support: true,
    hosting: { currency: "USD", paid: 40, paid_client_currency: 150 },
    domain: { currency: "PEN", paid: 50 },
  },
};
test("El mes suma cobros reales y resta una sola vez el costo de proveedores", () => {
  const t = {
    currency: "PEN",
    category: "Software",
    amount: 500,
    kind: "income",
    occurred_on: day,
  };
  const transactions = [
    t,
    { ...t, currency: "USD" },
    { ...t, category: "Hosting y dominios", kind: "expense" },
    { ...t, category: "Dominio" },
    { ...t, occurred_on: "2026-12-18" },
    { ...t, occurred_on: "2026-11-01" },
  ];
  assert.deepEqual(
    monthlyNet({ ...data, annualBilling: [annual], transactions }, day),
    { PEN: 650, USD: 500, pending: 0 },
  );
});
test("Se avisa si falta un costo o una fecha en el cobro", () => {
  const incomplete = {
    ...annual,
    cost_breakdown: {
      ...annual.cost_breakdown,
      domain: { currency: "PEN", paid: null },
    },
  };
  assert.deepEqual(
    monthlyNet(
      { ...data, annualBilling: [incomplete, { ...annual, charged_on: null }] },
      day,
    ),
    { PEN: 0, USD: 0, pending: 2 },
  );
});
