import type { GoalRule } from "./goals.ts";
import { readReceivable, receivableIncome } from "./receivables.ts";
import { netReceipt, receiptDetails } from "./receipts.ts";
import { calculateSupport, chargeTotal, itemizedCharge } from "./annual.ts";
import { addMonths, parseDay } from "./dates.ts";
import type { CalendarEvent, Client, Data, Currency } from "./types";

// Store optional settings alongside the record under its existing owner policy.
// Legacy plain-text notes remain readable without a migration.
const prefix = "DM:1:";
export type Activity = "auto" | "active" | "inactive";

export type PaymentRule = {
  frequency: "monthly" | "yearly";
  amount: number;
  currency: Currency;
  category: string;
  end?: string;
  paid: Record<
    string,
    {
      date: string;
      title: string;
      currency: Currency;
      category: string;
      amount: number;
    }
  >;
};
type Settings = {
  activity?: Activity;
  months?: string[];
  rule?: PaymentRule;
  goal?: GoalRule;
  eventTime?: string;
};
export function encodeNotes(notes: string | null, settings: Settings) {
  if (
    !settings.months &&
    !settings.goal &&
    !settings.eventTime &&
    (!settings.activity || settings.activity === "auto") &&
    !notes?.startsWith(prefix)
  )
    return notes;
  return prefix + JSON.stringify({ notes: notes ?? null, ...settings });
}
export function readNotes(
  raw: string | null,
): Settings & { notes: string | null } {
  if (raw?.startsWith(prefix)) {
    try {
      const value = JSON.parse(raw.slice(prefix.length));
      if (
        value &&
        (value.notes === null || typeof value.notes === "string") &&
        (value.months === undefined ||
          (Array.isArray(value.months) &&
            value.months.every((m: unknown) => typeof m === "string")))
      )
        return {
          notes: value.notes,
          activity: value.activity,
          months: value.months,
          rule: value.rule,
          goal: value.goal,
          eventTime:
            typeof value.eventTime === "string" &&
            /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value.eventTime)
              ? value.eventTime
              : undefined,
        };
    } catch {
      /* preserve plain text */
    }
  }
  return { notes: raw ?? null };
}
export function activeClient(c: Client, data: Data, day: string) {
  const state = readNotes(c.notes).activity;
  if (state && state !== "auto") return state === "active";
  return data.renewals.some(
    (r) =>
      r.client_id === c.id &&
      r.due_date >= day &&
      (!r.first_purchased_on || r.first_purchased_on <= day),
  );
}
const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
export function matches(c: Client, q: string) {
  const term = normalize(q.trim());
  if (
    [c.company_name, c.contact_name, c.legal_name, c.phone, c.tax_id].some(
      (v) => normalize(v ?? "").includes(term),
    )
  )
    return true;
  const digits = term.replace(/\D/g, "");
  return (
    !!digits &&
    !/[^\d+() .-]/.test(term) &&
    [c.phone, c.tax_id].some((v) => v?.replace(/\D/g, "").includes(digits))
  );
}
export function monthEvents(
  events: CalendarEvent[],
  year: number,
  month: number,
) {
  return events.flatMap((e) => {
    const start = parseDay(e.event_date);
    const n = (year - start.getFullYear()) * 12 + month - start.getMonth();
    const { months, rule } = readNotes(e.notes);
    if (!months) return n === 0 ? [e] : [];
    if (n < 0 || (rule?.frequency === "yearly" && n % 12 !== 0)) return [];
    const event_date = addMonths(e.event_date, n);
    if (rule?.end && event_date > rule.end) return [];
    const snapshot = rule?.paid[event_date.slice(0, 7)];
    return [
      {
        ...e,
        title: snapshot?.title ?? e.title,
        event_date: snapshot?.date ?? event_date,
        completed: months.includes(event_date.slice(0, 7)),
      },
    ];
  });
}
export function toggleValues(e: CalendarEvent) {
  const { months, notes, rule } = readNotes(e.notes);
  if (!months) return { completed: !e.completed };
  const key = e.event_date.slice(0, 7);
  if (rule) {
    const paid = { ...rule.paid };
    if (months.includes(key)) delete paid[key];
    else
      paid[key] = {
        date: e.event_date,
        title: e.title,
        category: rule.category,
        amount: rule.amount,
        currency: rule.currency,
      };
    return {
      notes: encodeNotes(notes, {
        months: months.includes(key)
          ? months.filter((m) => m !== key)
          : [...months, key],
        rule: { ...rule, paid },
      }),
    };
  }
  return {
    notes: encodeNotes(notes, {
      months: months.includes(key)
        ? months.filter((m) => m !== key)
        : [...months, key],
    }),
  };
}
export function monthlyNet(data: Data, day: string) {
  const month = day.slice(0, 7);
  const inPeriod = (date?: string | null) =>
    date && date.startsWith(month) && date <= day;
  const cents = { PEN: 0, USD: 0 };
  function add(currency: Currency, amount: number) {
    cents[currency] += Math.round(amount * 100);
  }
  let pending = 0;
  // Ordinary service receipts live in finances. Annual receipts are recognized
  // on collection, with provider costs deducted once in the client's currency.
  for (const t of [
    ...data.transactions,
    ...receivableIncome(data.transactions),
  ]) {
    if (!inPeriod(t.occurred_on) || readReceivable(t)) continue;
    const receipt = t.kind === "income" ? receiptDetails(t.description) : null;
    if (receipt) {
      const net = netReceipt(receipt);
      add(t.currency, net.amount);
      if (net.pending) pending++;
      continue;
    }
    if (
      t.kind === "income" &&
      !/^(hosting|dominios?|hosting y dominios?)$/i.test(t.category.trim())
    )
      add(t.currency, Number(t.amount));
  }
  for (const b of data.annualBilling) {
    const total = chargeTotal(b, "charged");
    if (total == null) continue;
    if (!b.charged_on) {
      if (b.billing_year === Number(day.slice(0, 4))) pending++;
      continue;
    }
    if (!inPeriod(b.charged_on)) continue;
    if (b.cost_breakdown?.version === 2) {
      const net = calculateSupport(
        Number(total),
        { ...b.cost_breakdown, support: true },
        b.currency,
        "charged",
      );
      if (net.status === "ready") add(b.currency, net.amount);
      else pending++;
    } else if (itemizedCharge(b)) {
      add(b.currency, Number(b.charged_support ?? 0));
    } else {
      const providers = data.renewals.filter(
        (r) =>
          r.client_id === b.client_id &&
          ["hosting", "domain"].includes(r.kind) &&
          (!r.first_purchased_on ||
            +r.first_purchased_on.slice(0, 4) <= b.billing_year),
      );
      const paid = data.renewalPayments.filter(
        (p) =>
          providers.some((r) => r.id === p.renewal_id) &&
          (p.billing_year ?? +p.paid_on.slice(0, 4)) === b.billing_year,
      );
      if (
        !providers.length ||
        providers.some((r) => !paid.some((p) => p.renewal_id === r.id)) ||
        paid.some((p) => p.currency !== b.currency)
      )
        pending++;
      else
        add(
          b.currency,
          Number(total) -
            paid.reduce((sum, p) => sum + Number(p.provider_cost), 0),
        );
    }
  }
  return { PEN: cents.PEN / 100, USD: cents.USD / 100, pending };
}
