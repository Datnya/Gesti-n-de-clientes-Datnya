import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contactInfo,
  encodeContact,
  exportRows,
  followUps,
  completedFollowUp,
  encodeProspectMeta,
  prospectMeta,
  prospectVisible,
} from "../src/lib/prospect-details.ts";
import { workbook } from "../src/lib/excel.ts";
const row = {
  id: "one",
  name: "Patricia",
  company: "APM Group",
  segment: "Consultoría empresarial",
  source: "LinkedIn",
  service: "Por definir",
  follow_on: "2027-01-10",
  stage: "Seguimiento",
  notes: "nota anterior",
};
test("El seguimiento aparece en su fecha y si vence pasa a hoy. Al completar queda en el historial", () => {
  assert.equal(followUps([row], "2026-12-18")[0].date, "2027-01-10");
  assert.equal(followUps([row], "2027-01-11")[0].date, "2027-01-11");
  const completed = { ...row, ...completedFollowUp(row, "2027-01-10") };
  assert.equal(completed.follow_on, null);
  assert.equal(followUps([completed], "2027-01-11")[0].completed, true);
  assert.equal(prospectMeta(completed.notes).notes, "nota anterior");
  const deleted = {
    ...completed,
    notes: encodeProspectMeta({
      ...prospectMeta(completed.notes),
      deleted: true,
    }),
  };
  assert.equal(prospectVisible(deleted), false);
  assert.equal(followUps([deleted], "2027-01-11").length, 0);
  assert.equal(exportRows([deleted]).length, 1);
});
test("Teléfono y correo se almacenan separados y el archivo Excel conserva el prefijo", () => {
  const info = {
    phone: "+51 999 000 111",
    email: "test@example.com",
    extra: "",
  };
  const record = { ...row, contact: encodeContact(info) };
  assert.equal(contactInfo(record.contact).phone, info.phone);
  assert.equal(contactInfo("test@example.com").email, info.email);
  const rows = exportRows([record]);
  assert.equal(rows[1][2], info.phone);
  assert.equal(rows[1][3], info.email);
  const xlsx = workbook(rows);
  assert.deepEqual([...xlsx.slice(0, 4)], [80, 75, 3, 4]);
  const text = new TextDecoder().decode(xlsx);
  assert.match(text, /<t xml:space="preserve">\+51 999 000 111<\/t>/);
  assert.match(text, /2027-01-10/);
});
