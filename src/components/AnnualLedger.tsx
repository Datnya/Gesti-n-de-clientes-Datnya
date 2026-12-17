import { Pencil, Plus, Trash2 } from "lucide-react";
import { calculateSupport, chargeTotal } from "../lib/annual";
import { money, prettyDate } from "../lib/dates";
import { groupedAmounts, movementTitle, receiptDetails } from "../lib/receipts";
import { readService } from "../lib/services";
import type { AnnualBilling, Renewal, Transaction } from "../lib/types";

export function AnnualLedger({
  renewals,
  billing,
  receipts,
  onAdd,
  onEdit,
  onLegacy,
  onService,
  onDelete,
}: {
  renewals: Renewal[];
  billing: AnnualBilling[];
  receipts: Transaction[];
  onAdd: (year?: number) => void;
  onEdit: (item: Transaction) => void;
  onLegacy: (item: AnnualBilling) => void;
  onService: (service: Renewal) => void;
  onDelete: (
    year: number,
    items: Transaction[],
    legacy: AnnualBilling[],
  ) => void;
}) {
  const imported = renewals.flatMap((service) => {
    const receipt = readService(service.notes).setup.receipt;
    return receipt ? [{ receipt, service }] : [];
  });
  const years = [
    ...new Set([
      ...receipts.map((r) => Number(r.occurred_on.slice(0, 4))),
      ...billing.map((b) => b.billing_year),
      ...imported.map(({ receipt }) => Number(receipt.date.slice(0, 4))),
    ]),
  ].sort((a, b) => b - a);
  return (
    <div className="receipt-history">
      <div className="receipt-actions">
        <button className="button subtle small" onClick={() => onAdd()}>
          <Plus size={15} /> Registrar cobro
        </button>
      </div>
      {!years.length && (
        <p className="muted-small">Aún no hay cobros registrados.</p>
      )}
      {years.map((year) => {
        const items = receipts
          .filter((t) => Number(t.occurred_on.slice(0, 4)) === year)
          .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
        const legacy = billing.filter((b) => b.billing_year === year);
        const amounts = groupedAmounts([
          ...items,
          ...legacy.flatMap((b) => {
            const amount = chargeTotal(b, "charged");
            return amount === null
              ? []
              : [{ amount: Number(amount), currency: b.currency }];
          }),
        ]);
        return (
          <section className="receipt-year" key={year}>
            <header>
              <div>
                <h4>{year}</h4>
                <span>
                  {amounts
                    .map((row) => money(row.amount, row.currency))
                    .join(" · ")}
                </span>
              </div>
              <button className="small-add" onClick={() => onAdd(year)}>
                <Plus size={14} /> Agregar cobro
              </button>
              {!!(items.length || legacy.length) && (
                <button
                  className="icon-button"
                  title={"Eliminar cobros de " + year}
                  aria-label={"Eliminar cobros de " + year}
                  onClick={() => onDelete(year, items, legacy)}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </header>
            <div className="receipt-grid">
              {items.map((item) => {
                const details = receiptDetails(item.description);
                return (
                  <article className="receipt-card" key={item.id}>
                    <header>
                      <div>
                        <strong>{movementTitle(item.description)}</strong>
                        <small>{prettyDate(item.occurred_on)}</small>
                      </div>
                      <button
                        className="icon-button"
                        aria-label={"Editar " + movementTitle(item.description)}
                        onClick={() => onEdit(item)}
                      >
                        <Pencil size={15} />
                      </button>
                    </header>
                    {details && (
                      <dl>
                        {!!details.development && (
                          <>
                            <dt>Desarrollo</dt>
                            <dd>{money(details.development, item.currency)}</dd>
                          </>
                        )}
                        {!!details.packagePrice && (
                          <>
                            <dt>Paquete anual</dt>
                            <dd>
                              {money(details.packagePrice, item.currency)}
                            </dd>
                          </>
                        )}
                      </dl>
                    )}
                    <dl className="receipt-total">
                      <dt>Total cobrado</dt>
                      <dd>{money(Number(item.amount), item.currency)}</dd>
                    </dl>
                    {!!details?.packagePrice && (
                      <p className="receipt-cost-note">
                        Hosting{" "}
                        {details.hosting === null
                          ? "pendiente"
                          : money(details.hosting, item.currency)}{" "}
                        · Dominio{" "}
                        {details.domain === null
                          ? "pendiente"
                          : money(details.domain, item.currency)}
                        {details.hosting !== null &&
                          details.domain !== null && (
                            <strong>
                              Soporte neto{" "}
                              {money(
                                details.packagePrice -
                                  details.hosting -
                                  details.domain,
                                item.currency,
                              )}
                            </strong>
                          )}
                      </p>
                    )}
                  </article>
                );
              })}
              {legacy.map((item) => {
                const total = chargeTotal(item, "charged");
                const breakdown = item.cost_breakdown;
                const support = breakdown?.support
                  ? calculateSupport(total, breakdown, item.currency, "charged")
                  : null;
                return (
                  <article className="receipt-card" key={item.id}>
                    <header>
                      <div>
                        <strong>Balance anual registrado</strong>
                        <small>
                          {item.charged_on
                            ? prettyDate(item.charged_on)
                            : "Fecha de cobro pendiente"}
                        </small>
                      </div>
                      <button
                        className="icon-button"
                        aria-label="Editar balance anterior"
                        onClick={() => onLegacy(item)}
                      >
                        <Pencil size={15} />
                      </button>
                    </header>
                    <dl className="receipt-total">
                      <dt>Total cobrado</dt>
                      <dd>
                        {total == null
                          ? "Sin cobro"
                          : money(total, item.currency)}
                      </dd>
                    </dl>
                    {breakdown && (
                      <p className="receipt-cost-note">
                        {["hosting", "domain"].map((kind) => {
                          const cost = breakdown[kind as "hosting" | "domain"];
                          return cost?.paid != null ? (
                            <span key={kind}>
                              {kind === "hosting" ? "Hosting" : "Dominio"}{" "}
                              {money(cost.paid, cost.currency)}{" "}
                            </span>
                          ) : null;
                        })}
                        {support?.status === "ready" && (
                          <strong>
                            Soporte neto {money(support.amount, item.currency)}
                          </strong>
                        )}
                      </p>
                    )}
                  </article>
                );
              })}
              {imported
                .filter(
                  ({ receipt }) => Number(receipt.date.slice(0, 4)) === year,
                )
                .map(({ receipt, service }) => (
                  <article className="receipt-card" key={service.id}>
                    <header>
                      <div>
                        <strong>{service.label}</strong>
                        <small>
                          Cobro anterior · {prettyDate(receipt.date)}
                        </small>
                      </div>
                      <button
                        className="icon-button"
                        aria-label="Editar cobro anterior del servicio"
                        onClick={() => onService(service)}
                      >
                        <Pencil size={15} />
                      </button>
                    </header>
                    {receipt.amount != null && (
                      <dl className="receipt-total">
                        <dt>Importe recibido · solo en ficha</dt>
                        <dd>{money(receipt.amount, receipt.currency)}</dd>
                      </dl>
                    )}
                  </article>
                ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
