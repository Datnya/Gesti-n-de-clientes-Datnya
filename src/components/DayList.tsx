import {
  agendaKey,
  lastPlannedDate,
  recurrenceLabel,
  type AgendaEvent,
} from "../lib/goals";
import {
  CalendarDays,
  Check,
  Pencil,
  Plus,
  Repeat2,
  Wallet,
} from "lucide-react";
import type { Data, Renewal, Transaction } from "../lib/types";
import { money, prettyDate, today } from "../lib/dates";
import { followUpTitle, type FollowUp } from "../lib/prospect-details";
import type { PendingReceivable } from "../lib/receivables";
import { readNotes } from "../lib/workspace";
type Props = {
  date: string;
  receivables: PendingReceivable[];
  followUps: FollowUp[];
  openProspect: (id: string) => void;
  completeFollowUp: (item: FollowUp) => void;
  collect: (item: Transaction) => void;
  data: Data;
  events: AgendaEvent[];
  busy: boolean;
  add: () => void;
  edit: (e: AgendaEvent) => void;
  toggle: (e: AgendaEvent) => void;
  pay: (r: Renewal) => void;
  open: (r: Renewal) => void;
};
export function DayList({
  date,
  data,
  events,
  receivables,
  followUps,
  openProspect,
  completeFollowUp,
  collect,
  busy,
  add,
  edit,
  toggle,
  pay,
  open,
}: Props) {
  const items = events
    .filter((e) => e.event_date === date)
    .sort((a, b) => Number(a.completed) - Number(b.completed));
  const due = data.renewals.filter((r) => r.due_date === date);
  const total =
    items.length + due.length + receivables.length + followUps.length;
  const done =
    items.filter((e) => e.completed).length +
    followUps.filter((f) => f.completed).length;
  const company = (id: string | null) =>
    data.clients.find((c) => c.id === id)?.company_name;
  return (
    <section className="panel day-list">
      <div className="day-heading">
        <div>
          <span className="day-kicker">
            {date === today() ? "Hoy" : "Agenda"}
          </span>
          <h2>
            {prettyDate(date, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </h2>
        </div>
        <button className="button primary" onClick={add}>
          <Plus size={16} />
          Nuevo objetivo
        </button>
      </div>
      {!!total && (
        <div className="progress-line">
          <progress max={total} value={done} />
          {done} de {total} completados
        </div>
      )}
      {followUps.map((f) => (
        <div
          key={f.id}
          className={"goal-row" + (f.completed ? " is-done" : "")}
        >
          <button
            type="button"
            className="goal-check"
            role="checkbox"
            aria-label={followUpTitle(f)}
            aria-checked={f.completed}
            disabled={busy || f.completed}
            onClick={() => completeFollowUp(f)}
          >
            {f.completed && <Check size={15} />}
          </button>
          <button
            type="button"
            className="goal-name"
            onClick={() => openProspect(f.prospect.id)}
          >
            <span>{followUpTitle(f)}</span>
            <small>
              {[f.appointment?.time, f.prospect.company, f.action]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </button>
          <button
            type="button"
            className="small-add"
            onClick={() => openProspect(f.prospect.id)}
          >
            Ver ficha
          </button>
        </div>
      ))}
      {receivables.map(({ item, details }) => (
        <div className="goal-row receivable-goal" key={item.id}>
          <Wallet size={19} aria-hidden />
          <div className="goal-name">
            <span>Cobrar a {details.debtor}</span>
            <small>
              {money(Number(item.amount), item.currency)}
              {details.concept && " · " + details.concept}
            </small>
          </div>
          <button
            className="small-add"
            onClick={() => collect(item)}
            disabled={busy}
          >
            Registrar cobro
          </button>
        </div>
      ))}
      {due.map((r) => (
        <div className="goal-row due-row" key={r.id}>
          <CalendarDays size={19} />
          <button className="goal-name" onClick={() => open(r)}>
            {r.label}
            <small>Vencimiento · {company(r.client_id)}</small>
          </button>
          <button className="small-add" onClick={() => pay(r)}>
            Registrar pago
          </button>
        </div>
      ))}
      {items.map((e) => {
        const info = readNotes(e.notes);
        const repeat = recurrenceLabel(e);
        const planned = lastPlannedDate(e, date);
        const amount = info.rule?.paid[e.event_date.slice(0, 7)] ?? info.rule;
        return (
          <div
            key={agendaKey(e)}
            className={"goal-row" + (e.completed ? " is-done" : "")}
          >
            <button
              className="goal-check"
              role="checkbox"
              aria-label={e.title}
              aria-checked={e.completed}
              disabled={busy}
              onClick={() => toggle(e)}
            >
              {e.completed && <Check size={15} />}
            </button>
            <button
              className="goal-name"
              onClick={() => toggle(e)}
              disabled={busy}
            >
              <span>{e.title}</span>
              <small>
                {(info.months || repeat) && <Repeat2 size={13} />}
                {[
                  info.months
                    ? info.rule?.frequency === "yearly"
                      ? "Gasto anual"
                      : "Gasto mensual"
                    : {
                        task: "Objetivo",
                        deadline: "Entrega",
                        meeting: "Reunión",
                      }[e.kind],
                  info.eventTime,
                  repeat,
                  planned && "Reprogramado del " + prettyDate(planned),
                  amount && money(amount.amount, amount.currency),
                  company(e.client_id),
                  info.notes,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </button>
            <button
              className="icon-button"
              title={
                info.months
                  ? "Editar pago recurrente"
                  : repeat
                    ? "Editar serie de objetivos"
                    : "Editar objetivo"
              }
              onClick={() => edit(e)}
            >
              <Pencil size={15} />
            </button>
          </div>
        );
      })}
      {!total && (
        <div className="free-day">
          <CalendarDays size={26} />
          Sin pendientes para este día
        </div>
      )}
    </section>
  );
}
