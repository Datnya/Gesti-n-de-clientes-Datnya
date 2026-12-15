import { test } from "node:test";
import assert from "node:assert/strict";
import { draftTemplate, normalizeLinkedIn, isFollowUpDue, qualificationScore } from "../src/lib/prospects.ts";

test("un mismo perfil tiene la misma URL aunque cambie el dominio regional o el seguimiento", () => {
  const expected = "https://www.linkedin.com/in/datnya-monz%C3%B3n";
  assert.equal(normalizeLinkedIn("https://pe.linkedin.com/in/Datnya-Monzón/?trk=search"), expected);
  assert.equal(normalizeLinkedIn("linkedin.com/in/datnya-monz%C3%B3n"), expected);
  assert.throws(() => normalizeLinkedIn("https://linkedin.com.example.com/in/datnya"));
  assert.throws(() => normalizeLinkedIn("https://linkedin.com/in/perfil%2Ffalso"));
  assert.equal(normalizeLinkedIn(""), null);
});

test("incluye hoy y vencidos, excluye oportunidades cerradas o descartadas", () => {
  const date = "2026-12-14";
  assert.equal(isFollowUpDue({ stage: "Seguimiento", follow_on: date }, date), true);
  assert.equal(isFollowUpDue({ stage: "Primera interacción", follow_on: "2026-12-13" }, date), true);
  for (const stage of ["Servicio cerrado", "Descartado"]) {
    assert.equal(isFollowUpDue({ stage, follow_on: date }, date), false);
  }
  assert.equal(isFollowUpDue({ follow_on: "2026-12-15" }, date), false);
  assert.equal(isFollowUpDue({}, date), false);
});

test("los registros anteriores arrancan sin calificación y cada criterio agrega un punto", () => {
  assert.equal(qualificationScore({}), 0);
  assert.equal(qualificationScore({ target_fit: true, need_confirmed: false, decision_access: true }), 2);
  assert.equal(qualificationScore({
    target_fit: true, need_confirmed: true, decision_access: true, recurring_potential: true,
  }), 4);
});


test("genera borradores locales según el servicio y el detalle escrito", () => {
  const text = draftTemplate("intro", {
    company: "Consultora Ejemplo", service: "Automatización de procesos", signal: "Nota interna",
  }, "su publicación sobre mejoras operativas.");
  assert.match(text, /Consultora Ejemplo/);
  assert.match(text, /automatizar tareas repetitivas/);
  assert.match(text, /su publicación sobre mejoras operativas\./);
  assert.doesNotMatch(text, /Nota interna|\.\./);
  assert.match(draftTemplate("intro", { segment: "Agencia" }), /Colaboro con agencias/);
  assert.match(draftTemplate("follow", {}), /Retomo mi mensaje anterior/);
});
