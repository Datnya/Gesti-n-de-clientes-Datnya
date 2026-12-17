import { useState } from "react";
import { annualBreakdown, serviceCosts } from "../lib/annual";
import { money, today } from "../lib/dates";
import { receiptDetails } from "../lib/receipts";
import { readService } from "../lib/services";
import type {
  AnnualBilling,
  Currency,
  Renewal,
  RenewalPayment,
  Transaction,
} from "../lib/types";

export function ClientReceiptForm({
  item,
  renewals,
  payments,
  billing,
}: {
  item?: Transaction;
  renewals: Renewal[];
  payments: RenewalPayment[];
  billing: AnnualBilling[];
}) {
  const receipt = item && receiptDetails(item.description);
  const [date, setDate] = useState(item?.occurred_on ?? "");
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? "PEN");
  const [packagePrice, setPackagePrice] = useState(
    String(receipt?.packagePrice || ""),
  );
  const [hosting, setHosting] = useState(String(receipt?.hosting ?? ""));
  const [domain, setDomain] = useState(String(receipt?.domain ?? ""));
  const { costs } = annualBreakdown(
    Number(date.slice(0, 4)),
    renewals,
    payments,
  );
  const references = costs.flatMap(
    ({ renewal, history, estimatedCost, estimatedCurrency }) => {
      if (history.length)
        return history.map((p) => ({
          id: p.id,
          kind: renewal.kind,
          label: renewal.label,
          amount: Number(p.provider_cost),
          currency: p.currency,
          paid: true,
        }));
      if (renewal.first_purchased_on?.slice(0, 4) === date.slice(0, 4)) {
        const { initial, initialPaid } = serviceCosts(
          renewal,
          payments,
          billing,
          renewals,
        );
        const setup = readService(renewal.notes).setup;
        if (initial)
          return [
            {
              id: renewal.id,
              kind: renewal.kind,
              label: renewal.label,
              ...initial,
              paid: initialPaid || Boolean(setup.initialPaid),
            },
          ];
      }
      return estimatedCost == null
        ? []
        : [
            {
              id: renewal.id,
              kind: renewal.kind,
              label: renewal.label,
              amount: estimatedCost,
              currency: estimatedCurrency,
              paid: false,
            },
          ];
    },
  );
  const paidCosts = references.filter(
    (ref) => ref.paid && ref.currency === currency,
  );
  return (
    <>
      <div className="form-grid">
        <label className="field">
          <span>
            Servicio <b>*</b>
          </span>
          <input
            name="receipt_title"
            required
            defaultValue={receipt?.title ?? item?.description}
            placeholder="Ej. Diseño y desarrollo de página web"
          />
        </label>
        <label className="field">
          <span>
            Fecha real del cobro <b>*</b>
          </span>
          <input
            name="occurred_on"
            type="date"
            min="2000-01-01"
            max={today()}
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Moneda</span>
          <select
            name="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
          >
            <option value="PEN">Soles (PEN)</option>
            <option value="USD">Dólares (USD)</option>
          </select>
        </label>
        <label className="field">
          <span>Desarrollo cobrado</span>
          <input
            name="development"
            type="number"
            min="0"
            step=".01"
            defaultValue={receipt?.development ?? item?.amount}
            placeholder="0,00"
          />
        </label>
        <label className="field receipt-full">
          <span>Paquete anual cobrado · Soporte, hosting y dominio</span>
          <input
            name="package_price"
            type="number"
            min="0"
            step=".01"
            value={packagePrice}
            onChange={(e) => setPackagePrice(e.target.value)}
            placeholder="0,00"
          />
        </label>
      </div>
      {Number(packagePrice) > 0 && (
        <div className="setup-costs">
          <strong>Desglose de lo cobrado al cliente</strong>
          <div className="form-grid">
            <label className="field">
              <span>Hosting cobrado · {currency}</span>
              <input
                name="billed_hosting"
                type="number"
                min="0"
                step=".01"
                defaultValue={receipt?.billed?.hosting}
              />
            </label>
            <label className="field">
              <span>Dominio cobrado · {currency}</span>
              <input
                name="billed_domain"
                type="number"
                min="0"
                step=".01"
                defaultValue={receipt?.billed?.domain}
              />
            </label>
          </div>
          <p>
            El resto del paquete se muestra como soporte técnico. Si dejas ambos
            campos vacíos, se usa el costo registrado cuando esté disponible.
          </p>
          <strong>Costos que pagaste a proveedores</strong>
          {references.map((ref) => (
            <div key={ref.id}>
              {ref.label} · {money(ref.amount, ref.currency)}{" "}
              {ref.paid ? "pagado" : "estimado"}
            </div>
          ))}
          {!!paidCosts.length && (
            <button
              type="button"
              className="small-add"
              onClick={() => {
                for (const [kind, set] of [
                  ["hosting", setHosting],
                  ["domain", setDomain],
                ] as const) {
                  const matching = paidCosts.filter((ref) => ref.kind === kind);
                  if (matching.length)
                    set(
                      String(
                        Math.round(
                          matching.reduce((sum, ref) => sum + ref.amount, 0) *
                            100,
                        ) / 100,
                      ),
                    );
                }
              }}
            >
              Usar costos pagados de la ficha
            </button>
          )}
          <div className="form-grid">
            <label className="field">
              <span>Hosting pagado · {currency}</span>
              <input
                name="hosting_cost"
                type="number"
                min="0"
                step=".01"
                value={hosting}
                onChange={(e) => setHosting(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Dominio pagado · {currency}</span>
              <input
                name="domain_cost"
                type="number"
                min="0"
                step=".01"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
              />
            </label>
          </div>
          <p>
            Usa 0 si ese costo no aplica. Si falta un importe, el neto del
            paquete queda pendiente.
          </p>
        </div>
      )}
      <p className="form-hint">
        El cobro se suma a Finanzas en la fecha que indiques.
      </p>
    </>
  );
}
