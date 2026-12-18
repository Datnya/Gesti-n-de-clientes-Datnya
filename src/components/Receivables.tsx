import { Check, Pencil, Plus } from "lucide-react";
import { money, prettyDate, today } from "../lib/dates";
import { readReceivable, type PendingReceivable } from "../lib/receivables";
import type { Client, Transaction } from "../lib/types";

export function Receivables({
  pending,
  day,
  busy,
  onAdd,
  onEdit,
  onCollect,
}: {
  pending: PendingReceivable[];
  day: string;
  busy: boolean;
  onAdd: () => void;
  onEdit: (item: Transaction) => void;
  onCollect: (item: Transaction) => void;
}) {
  return (
    <section className="panel receivables">
      <header className="receivables-header">
        <h2>Pendientes a cobrar</h2>
        <button className="button subtle small" onClick={onAdd}>
          <Plus size={15} /> Agregar pendiente
        </button>
      </header>
      {!pending.length && (
        <p className="muted-small">Aún no tienes pendientes a cobrar.</p>
      )}
      <ul>
        {pending.map(({ item, details }) => (
          <li key={item.id}>
            <div className="receivable-person">
              <strong>{details.debtor}</strong>
              <span>
                {details.type === "loan" ? "Préstamo" : "Pago de cliente"}
                {details.concept && " · " + details.concept}
              </span>
            </div>
            <div className="receivable-date">
              <time dateTime={item.occurred_on}>
                {prettyDate(item.occurred_on)}
              </time>
              {item.occurred_on <= day && (
                <span className={item.occurred_on < day ? "overdue" : ""}>
                  {item.occurred_on < day ? "Vencido" : "Vence hoy"}
                </span>
              )}
            </div>
            <strong className="receivable-amount">
              {money(Number(item.amount), item.currency)}
              {!!details.payments?.length && (
                <small className="receivable-paid">
                  Recibido:{" "}
                  {money(
                    details.payments.reduce((sum, p) => sum + p.amount, 0),
                    item.currency,
                  )}
                </small>
              )}
            </strong>
            <div className="receivable-actions">
              <button
                className="icon-button"
                aria-label={"Editar pendiente de " + details.debtor}
                onClick={() => onEdit(item)}
                disabled={busy}
              >
                <Pencil size={15} />
              </button>
              <button
                className="button subtle small"
                onClick={() => onCollect(item)}
                disabled={busy}
              >
                <Check size={15} /> Registrar abono o pago
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ReceivableFields({
  item,
  clients,
}: {
  item?: Transaction;
  clients: Client[];
}) {
  const details = item && readReceivable(item);
  return (
    <div className="form-grid">
      <label className="field">
        <span>Tipo</span>
        <select name="receivable_type" defaultValue={details?.type ?? "loan"}>
          <option value="loan">Préstamo</option>
          <option value="client">Pago de cliente</option>
        </select>
      </label>
      <label className="field">
        <span>Cliente registrado</span>
        <select name="client_id" defaultValue={item?.client_id ?? ""}>
          <option value="">Sin vincular</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.company_name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Persona o empresa que debe el pago</span>
        <input
          name="debtor"
          defaultValue={details?.debtor}
          placeholder="Nombre si no vinculaste un cliente"
        />
      </label>
      <label className="field">
        <span>Concepto</span>
        <input
          name="concept"
          defaultValue={details?.concept}
          placeholder="Ej. Saldo del servicio de diciembre"
        />
      </label>
      <label className="field">
        <span>
          Monto pendiente <b>*</b>
        </span>
        <input
          required
          type="number"
          min=".01"
          max="9999999999.99"
          step=".01"
          name="amount"
          defaultValue={item?.amount}
        />
      </label>
      <label className="field">
        <span>Moneda</span>
        {!!details?.payments?.length && (
          <input
            type="hidden"
            name="currency"
            value={item?.currency ?? "PEN"}
          />
        )}
        <select
          name="currency"
          disabled={!!details?.payments?.length}
          defaultValue={item?.currency ?? "PEN"}
        >
          <option value="PEN">Soles (PEN)</option>
          <option value="USD">Dólares (USD)</option>
        </select>
      </label>
      <label className="field">
        <span>
          Fecha acordada de pago <b>*</b>
        </span>
        <input
          name="due_on"
          type="date"
          min="2000-01-01"
          max="2100-12-31"
          defaultValue={item?.occurred_on}
          required
        />
      </label>
    </div>
  );
}

export function CollectionFields({ item }: { item: Transaction }) {
  const details = readReceivable(item);
  if (!details) return null;
  return (
    <>
      <p className="setup-costs">
        <strong>
          {details.debtor} · {money(Number(item.amount), item.currency)}
        </strong>
        {details.concept && <span>{details.concept}</span>}
      </p>
      <label className="field">
        <span>
          Importe recibido <b>*</b>
        </span>
        <input
          name="received_amount"
          type="number"
          min=".01"
          max={Number(item.amount)}
          step=".01"
          defaultValue={item.amount}
          required
        />
      </label>
      <label className="field">
        <span>
          Fecha real del pago <b>*</b>
        </span>
        <input
          name="received_on"
          required
          type="date"
          min="2000-01-01"
          max={today()}
        />
      </label>
      <p className="form-hint">
        El importe entrará a Finanzas en la fecha real del abono. El saldo
        restante seguirá como pendiente.
      </p>
    </>
  );
}
