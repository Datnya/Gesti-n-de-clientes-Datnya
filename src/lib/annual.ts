import { presetFor, readService } from "./services.ts";
import type {
  AnnualBilling,
  AnnualCostBreakdown,
  Currency,
  Renewal,
  RenewalPayment,
} from "./types";

export const billingServices = ["hosting", "domain", "support"] as const;
export type BillingService = (typeof billingServices)[number];

export function itemizedCharge(billing: AnnualBilling | undefined) {
  return Boolean(
    billing &&
    billingServices.some(
      (service) =>
        (billing[`quoted_${service}`] !== null &&
          billing[`quoted_${service}`] !== undefined) ||
        (billing[`charged_${service}`] !== null &&
          billing[`charged_${service}`] !== undefined),
    ),
  );
}

export function chargeTotal(
  billing: AnnualBilling | undefined,
  mode: "quoted" | "charged",
) {
  if (!billing) return null;
  if (billing.cost_breakdown?.version === 2) return billing[`${mode}_total`];
  if (!itemizedCharge(billing)) return billing[`${mode}_total`];
  const amounts = billingServices.map(
    (service) => billing[`${mode}_${service}`],
  );
  return amounts.every((amount) => amount === null || amount === undefined)
    ? null
    : amounts.reduce<number>((total, amount) => total + Number(amount ?? 0), 0);
}

export function calculateSupport(
  total: number | null,
  breakdown: AnnualCostBreakdown,
  clientCurrency: Currency,
  mode: "quoted" | "charged",
) {
  if (!breakdown.support) return { status: "excluded" as const };
  if (total === null) return { status: "missing_total" as const };
  let providerTotal = 0;
  for (const service of ["hosting", "domain"] as const) {
    const cost = breakdown[service];
    if (!cost) continue;
    const original = mode === "quoted" ? cost.estimated : cost.paid;
    if (original === null) return { status: "missing_cost" as const, service };
    const equivalent =
      mode === "quoted"
        ? cost.estimated_client_currency
        : cost.paid_client_currency;
    if (cost.currency !== clientCurrency && equivalent === null)
      return { status: "missing_equivalent" as const, service };
    providerTotal +=
      cost.currency === clientCurrency ? original : Number(equivalent);
  }
  return {
    status: "ready" as const,
    amount: Math.round((total - providerTotal) * 100) / 100,
  };
}

export const paymentYear = (payment: RenewalPayment) =>
  payment.billing_year ?? Number(payment.paid_on.slice(0, 4));

export function annualYears(
  renewals: Renewal[],
  payments: RenewalPayment[],
  billing: AnnualBilling[],
) {
  const years = new Set<number>();
  for (const item of billing) {
    if (
      chargeTotal(item, "charged") != null ||
      item.cost_breakdown?.hosting?.paid != null ||
      item.cost_breakdown?.domain?.paid != null
    )
      years.add(item.billing_year);
  }
  payments.forEach((p) => years.add(paymentYear(p)));
  const current = new Date().getFullYear();
  for (const r of renewals) {
    const paidOn = readService(r.notes).setup.receipt?.date;
    if (paidOn) years.add(Number(paidOn.slice(0, 4)));
    const first = Number(r.first_purchased_on?.slice(0, 4));
    if (first && first <= current) years.add(first);
  }
  return [...years].filter((y) => y >= 2000 && y <= 2100).sort((a, b) => b - a);
}

export function serviceCosts(
  r: Renewal,
  history: RenewalPayment[],
  billing: AnnualBilling[],
  services: Renewal[],
) {
  const kind = r.kind;
  const payments = history
    .filter((p) => p.renewal_id === r.id)
    .sort(
      (a, b) =>
        paymentYear(a) - paymentYear(b) || a.paid_on.localeCompare(b.paid_on),
    );
  const bills =
    (kind === "hosting" || kind === "domain") &&
    services.filter((s) => s.kind === kind).length === 1
      ? billing
          .filter(
            (b) =>
              b.client_id === r.client_id &&
              b.cost_breakdown?.[kind]?.paid != null,
          )
          .sort((a, b) => a.billing_year - b.billing_year)
      : [];
  const firstYear = r.first_purchased_on
    ? Number(r.first_purchased_on.slice(0, 4))
    : Math.min(
        bills[0]?.billing_year ?? Infinity,
        payments[0] ? paymentYear(payments[0]) : Infinity,
      );
  const first = payments.find((p) => paymentYear(p) === firstYear);
  const annualCost =
    kind === "hosting" || kind === "domain"
      ? bills.find((b) => b.billing_year === firstYear)?.cost_breakdown?.[kind]
      : null;
  const preset = presetFor(r);
  const paid = readService(r.notes).setup.initialPaid;
  const initial = first
    ? { amount: Number(first.provider_cost), currency: first.currency }
    : annualCost?.paid != null
      ? { amount: Number(annualCost.paid), currency: annualCost.currency }
      : preset.initial != null
        ? { amount: preset.initial, currency: r.currency }
        : null;
  const renewal =
    preset.renewal != null
      ? { amount: Number(preset.renewal), currency: r.currency }
      : null;
  return {
    initial,
    renewal,
    initialPaid: Boolean(first || annualCost?.paid != null || paid),
  };
}

export function annualBreakdown(
  year: number,
  renewals: Renewal[],
  payments: RenewalPayment[],
) {
  const costs = renewals
    .filter(
      (renewal) => renewal.kind === "hosting" || renewal.kind === "domain",
    )
    .map((renewal) => {
      const history = payments.filter(
        (payment) =>
          payment.renewal_id === renewal.id && paymentYear(payment) === year,
      );
      const dueThisYear = Number(renewal.due_date.slice(0, 4)) === year;
      const firstYear = renewal.first_purchased_on
        ? Number(renewal.first_purchased_on.slice(0, 4))
        : year;
      const active =
        history.length > 0 ||
        dueThisYear ||
        (renewal.billing_months === 12 &&
          renewal.first_purchased_on !== null &&
          firstYear <= year &&
          year <= Number(renewal.due_date.slice(0, 4)));
      const sameCurrency = history.every(
        (payment) => payment.currency === history[0]?.currency,
      );
      const estimatedCost = dueThisYear
        ? renewal.provider_cost
        : history.length &&
            sameCurrency &&
            history.every((payment) => payment.quoted_provider_cost !== null)
          ? history.reduce(
              (sum, payment) => sum + Number(payment.quoted_provider_cost),
              0,
            )
          : null;
      const estimatedCurrency = dueThisYear
        ? renewal.currency
        : (history[0]?.currency ?? renewal.currency);
      return {
        renewal,
        history,
        dueThisYear,
        active,
        estimatedCost,
        estimatedCurrency,
      };
    })
    .filter((item) => item.active);

  return { costs };
}
