import test from "node:test";
import assert from "node:assert/strict";
import { agendaEvents, goalUpdate } from "../src/lib/goals.ts";
import { encodeNotes } from "../src/lib/workspace.ts";
const old = {
  id: "task",
  title: "Enviar propuesta",
  event_date: "2026-12-17",
  notes: "",
  completed: false,
};
const dates = (event, day, month = 11, year = 2026) =>
  agendaEvents([event], year, month, day);
const onDay = (event, day) =>
  dates(
    event,
    day,
    Number(day.slice(5, 7)) - 1,
    Number(day.slice(0, 4)),
  ).filter((e) => e.event_date === day);
function series(frequency, start = "2026-12-17", weekday = 4) {
  return {
    ...old,
    event_date: start,
    notes: encodeNotes(null, { goal: { frequency, weekday, completions: {} } }),
  };
}
test("Los objetivos antiguos pasan a hoy y la marca se conserva en la fecha real", () => {
  const target = dates(old, "2026-12-18")[0];
  assert.equal(target.event_date, "2026-12-18");
  assert.equal(target.scheduledOn, "2026-12-17");
  const persisted = { ...old, ...goalUpdate(old, target, "2026-12-18") };
  const visible = dates(persisted, "2026-12-19")[0];
  assert.equal(visible.event_date, "2026-12-18");
  assert.equal(visible.completed, true);
  const reopened = {
    ...persisted,
    ...goalUpdate(persisted, visible, "2026-12-19"),
  };
  assert.equal(dates(reopened, "2026-12-19")[0].event_date, "2026-12-19");
  assert.equal(
    dates({ ...old, completed: true }, "2026-12-18")[0].event_date,
    "2026-12-17",
  );
});
test("El pendiente cruza meses y años sin multiplicarse", () => {
  assert.equal(dates(old, "2027-01-01").length, 0);
  assert.equal(onDay(old, "2027-01-01")[0].event_date, "2027-01-01");
  const daily = series("daily");
  assert.equal(onDay(daily, "2026-12-18").length, 1);
  const completed = {
    ...daily,
    ...goalUpdate(daily, onDay(daily, "2026-12-18")[0], "2026-12-18"),
  };
  assert.equal(onDay(completed, "2026-12-18")[0].completed, true);
  assert.equal(
    dates(completed, "2026-12-19").find((e) => e.event_date === "2026-12-18")
      .completed,
    true,
  );
  assert.equal(onDay(completed, "2026-12-19")[0].completed, false);
});
test("Una serie semanal en jueves conserva el día de realización y repite el jueves siguiente", () => {
  const weekly = series("weekly", "2026-12-17", 4);
  let rows = dates(weekly, "2026-12-18");
  assert.deepEqual(
    rows.map((e) => e.event_date),
    ["2026-12-18", "2026-12-24", "2026-12-31"],
  );
  const done = { ...weekly, ...goalUpdate(weekly, rows[0], "2026-12-18") };
  rows = dates(done, "2026-12-19");
  assert.deepEqual(
    rows.map((e) => [e.event_date, e.completed]),
    [
      ["2026-12-18", true],
      ["2026-12-24", false],
      ["2026-12-31", false],
    ],
  );
});
test("La repetición mensual usa el último día si falta la fecha original", () => {
  const monthly = series("monthly", "2026-12-31");
  assert.equal(
    dates(monthly, "2026-12-18", 1, 2027)[0].event_date,
    "2027-02-28",
  );
  assert.equal(
    dates(monthly, "2026-12-18", 2, 2027)[0].event_date,
    "2027-03-31",
  );
});
test("Una serie de gastos conserva su fecha original y sus marcas por periodo", () => {
  const expense = {
    ...old,
    notes: encodeNotes(null, {
      months: [],
      rule: {
        frequency: "monthly",
        currency: "PEN",
        category: "Servicios",
        amount: 20,
        paid: {},
      },
    }),
  };
  const visible = dates(expense, "2026-12-18")[0];
  assert.equal(visible.event_date, "2026-12-17");
  const paid = { ...expense, ...goalUpdate(expense, visible, "2026-12-18") };
  assert.equal(dates(paid, "2026-12-18")[0].completed, true);
});
