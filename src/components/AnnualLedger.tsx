import { Pencil, Plus, Trash2 } from "lucide-react";
import { chargeTotal, itemizedCharge } from "../lib/annual";
import { money, prettyDate } from "../lib/dates";
import {
  movementTitle,
  packageLines,
  receiptDetails,
  type ChargeLine,
} from "../lib/receipts";
import { readService } from "../lib/services";
import type {
  AnnualBilling,
  Currency,
  Renewal,
  Transaction,
} from "../lib/types";

type Entry = {
  id: string;
  date: string | null;
  year: number;
  currency: Currency;
  lines: ChargeLine[];
  edit?: () => void;
  label: string;
  serviceOnly?: boolean;
  empty?: boolean;
};

function legacyLines(item: AnnualBilling): ChargeLine[] {
  if (itemizedCharge(item) && !item.cost_breakdown) {
    return [
      { label: "Hosting", amount: item.charged_hosting },
      { label: "Dominio", amount: item.charged_domain },
      { label: "Soporte técnico", amount: item.charged_support },
    ].filter((line) => line.amount != null);
  }
  const total = chargeTotal(item, "charged");
  const breakdown = item.cost_breakdown;
  if (total == null || !breakdown)
    return [{ label: "Cobro de servicio", amount: total }];
  const paid = (kind: "hosting" | "domain") => {
    const cost = breakdown[kind];
    return !cost
      ? 0
      : cost.currency === item.currency
        ? cost.paid
        : cost.paid_client_currency;
  };
  if (breakdown.support)
    return packageLines(total, paid("hosting"), paid("domain"), true);
  return [
    {
      label:
        breakdown.hosting && breakdown.domain
          ? "Hosting y dominio"
          : breakdown.domain
            ? "Dominio"
            : breakdown.hosting
              ? "Hosting"
              : "Cobro de servicio",
      amount: total,
    },
  ];
}

export function ReceiptHistory({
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
  onAdd: () => void;
  onEdit: (item: Transaction) => void;
  onLegacy: (item: AnnualBilling) => void;
  onService: (service: Renewal) => void;
  onDelete: (
    year: number,
    items: Transaction[],
    legacy: AnnualBilling[],
  ) => void;
}) {
  const recorded: Entry[] = receipts.map((item) => {
    const details = receiptDetails(item.description);
    const label = movementTitle(item.description);
    const lines: ChargeLine[] = details
      ? [
          ...(details.development
            ? [{ label, amount: details.development }]
            : []),
          ...packageLines(
            details.packagePrice,
            details.billed?.hosting ?? details.hosting,
            details.billed?.domain ?? details.domain,
            !details.billed,
          ),
        ]
      : [{ label, amount: Number(item.amount) }];
    return {
      id: item.id,
      date: item.occurred_on,
      year: Number(item.occurred_on.slice(0, 4)),
      currency: item.currency,
      lines,
      edit: "receivablePayment" in item ? undefined : () => onEdit(item),
      label,
    };
  });
  const old: Entry[] = billing.map((item) => ({
    id: item.id,
    date: item.charged_on,
    year: item.charged_on
      ? Number(item.charged_on.slice(0, 4))
      : item.billing_year,
    currency: item.currency,
    lines: legacyLines(item),
    empty: chargeTotal(item, "charged") == null,
    edit: () => onLegacy(item),
    label: "cobro de servicio",
  }));
  const imported: Entry[] = renewals.flatMap((service) => {
    const receipt = readService(service.notes).setup.receipt;
    if (!receipt) return [];
    const label =
      service.kind === "domain" ? "Dominio · " + service.label : service.label;
    return [
      {
        id: service.id,
        date: receipt.date,
        year: Number(receipt.date.slice(0, 4)),
        currency: receipt.currency,
        lines: [{ label, amount: receipt.amount ?? null }],
        edit: () => onService(service),
        label,
        serviceOnly: true,
      },
    ];
  });
  const entries = [...recorded, ...old, ...imported].sort(
    (a, b) => b.year - a.year || (b.date ?? "").localeCompare(a.date ?? ""),
  );
  const years = [...new Set(entries.map((entry) => entry.year))];
  return (
    <div className="receipt-history">
      <div className="receipt-actions">
        <button className="button subtle small" onClick={onAdd}>
          <Plus size={15} /> Registrar cobro
        </button>
      </div>
      {!entries.length && (
        <p className="muted-small">Aún no hay cobros registrados.</p>
      )}
      {years.map((year) => {
        const items = recorded.filter(
          (entry) => entry.year === year && entry.edit,
        );
        const legacy = old.filter((entry) => entry.year === year);
        return (
          <section className="receipt-year" key={year}>
            <header>
              <h4>
                {year}
                {!entries.some(
                  (entry) => entry.year === year && !entry.empty,
                ) && <small> · Sin cobros</small>}
              </h4>
              {!!(items.length || legacy.length) && (
                <button
                  className="icon-button"
                  title={"Eliminar cobros de " + year}
                  aria-label={"Eliminar cobros de " + year}
                  onClick={() =>
                    onDelete(
                      year,
                      receipts.filter((item) =>
                        items.some((entry) => entry.id === item.id),
                      ),
                      billing.filter((item) =>
                        legacy.some((entry) => entry.id === item.id),
                      ),
                    )
                  }
                >
                  <Trash2 size={15} />
                </button>
              )}
            </header>
            {entries
              .filter((entry) => entry.year === year && !entry.empty)
              .map((entry) => (
                <section className="receipt-entry" key={entry.id}>
                  <div className="receipt-date">
                    {entry.date ? (
                      <time dateTime={entry.date}>
                        {prettyDate(entry.date)}
                      </time>
                    ) : (
                      <span>Fecha de cobro pendiente</span>
                    )}
                    {entry.edit && (
                      <button
                        className="icon-button"
                        aria-label={"Editar " + entry.label}
                        onClick={entry.edit}
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                  </div>
                  <ul>
                    {entry.lines.map((line) => (
                      <li key={line.label}>
                        <span>
                          {line.label}
                          {line.derived && (
                            <small>Según costos registrados</small>
                          )}
                          {line.grouped && <small>Desglose pendiente</small>}
                          {entry.serviceOnly && (
                            <small>Registrado en el servicio</small>
                          )}
                        </span>
                        <strong>
                          {line.amount == null
                            ? "Sin importe"
                            : money(line.amount, entry.currency)}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
          </section>
        );
      })}
    </div>
  );
}
