import test from "node:test";
import assert from "node:assert/strict";
import { serviceCosts, annualYears } from "../src/lib/annual.ts";
import { credentialHtml, credentialText } from "../src/lib/credentials.ts";
const hosting = {
  id: "h",
  kind: "hosting",
  client_id: "x",
  due_date: "2027-10-09",
  first_purchased_on: "2026-10-09",
  provider_cost: 200,
  currency: "PEN",
};
const p = {
  renewal_id: "h",
  paid_on: "2026-10-09",
  billing_year: 2026,
  provider_cost: 100,
  currency: "PEN",
};
test("El vencimiento no crea años, el pago sí", () => {
  assert.deepEqual(
    annualYears([hosting], [p], [{ billing_year: 2027, quoted_total: 55 }]),
    [2026],
  );
  assert.deepEqual(
    annualYears(
      [hosting],
      [p, { ...p, billing_year: 2027, paid_on: "2027-10-09" }],
      [],
    ),
    [2027, 2026],
  );
  assert.deepEqual(
    annualYears([hosting], [p], [{ billing_year: 2027, charged_total: 50 }]),
    [2027, 2026],
  );
});
test("No se confunde una renovación con la compra inicial", () => {
  const renewal = {
    ...p,
    billing_year: 2027,
    paid_on: "2027-10-09",
    provider_cost: 190,
  };
  assert.equal(serviceCosts(hosting, [renewal], [], [hosting]).initial, null);
  const costs = serviceCosts(hosting, [renewal, p], [], [hosting]);
  assert.equal(costs.initial.amount, 100);
  assert.equal(costs.renewal.amount, 200);
});
test("El costo del dominio puede provenir del balance, sin sumar servicios distintos", () => {
  const domain = { ...hosting, id: "d", kind: "domain" };
  const bills = [
    {
      billing_year: 2026,
      client_id: "x",
      cost_breakdown: { domain: { paid: 12, currency: "USD" } },
    },
  ];
  assert.deepEqual(serviceCosts(domain, [], bills, [domain, hosting]).initial, {
    amount: 12,
    currency: "USD",
  });
  assert.equal(
    serviceCosts(domain, [], bills, [domain, { ...domain, id: "other" }])
      .initial,
    null,
  );
});
test("Copiar todo omite servicio y notas, preserva el texto y escapa HTML", () => {
  const c = {
    service: "cPanel",
    login_email: "test@example.com",
    username: "usuario",
    login_url: "https://example.com/cpanel",
    notes: "privado",
  };
  assert.equal(
    credentialText(c, "a<&>"),
    "Correo: test@example.com\nUsuario: usuario\nContraseña: a<&>\nhttps://example.com/cpanel",
  );
  assert.ok(credentialHtml(c, "a<&>").includes("a&lt;&amp;&gt;"));
  assert.equal(credentialText({ username: "A" }, ""), "Usuario: A");
});
