import { addMonths } from "./dates.ts";
import type { Currency, Renewal } from "./types";

export const running = { name: "Plan Running", first: 69.62, renewal: 100 };
export const isRunning = (name: string) =>
  /^(plan\s+)?running$/i.test(name.trim());
export function firstDue(first: string, months: number) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(first) ||
    Number(first.slice(0, 4)) < 1000 ||
    !months
  )
    return "";
  return addMonths(first, months);
}
export type Setup = {
  initial?: number;
  initialPaid?: boolean;
  receipt?: { date: string; amount?: number; currency: Currency };
};
const prefix = "DM:service:1:";
export function serviceNotes(notes: string | null, setup: Setup) {
  if (setup.initial == null && !setup.receipt && !notes?.startsWith(prefix))
    return notes;
  return prefix + JSON.stringify({ notes, setup });
}
export function readService(raw?: string | null): {
  notes: string | null;
  setup: Setup;
} {
  if (raw?.startsWith(prefix)) {
    try {
      const data = JSON.parse(raw.slice(prefix.length));
      if (
        data?.setup &&
        (data.notes === null || typeof data.notes === "string")
      )
        return data;
    } catch {
      /* Preserve original notes */
    }
  }
  return { notes: raw ?? null, setup: {} };
}
export function presetFor(r?: Renewal) {
  const meta = readService(r?.notes).setup;
  const plan =
    !r ||
    (r.kind === "hosting" &&
      isRunning(r.label ?? "") &&
      r.currency === "PEN" &&
      r.billing_months === 12);
  return {
    plan,
    initial: meta.initial ?? (plan ? running.first : undefined),
    renewal: r?.provider_cost ?? (plan ? running.renewal : undefined),
  };
}
export function renewalSetup(form: FormData): Setup {
  const number = (key: string) =>
    form.get(key) ? Number(form.get(key)) : undefined;
  const initial = number("initial_cost");
  return {
    initial,
    initialPaid: initial != null && form.has("initial_paid"),
    receipt: form.has("client_paid")
      ? {
          date: String(form.get("received_on")),
          amount: number("received_amount"),
          currency: form.get("received_currency") === "USD" ? "USD" : "PEN",
        }
      : undefined,
  };
}

export function historicalReceipt(renewals: Renewal[], year: number) {
  const receipts = renewals
    .map((r) => readService(r.notes).setup.receipt)
    .filter((r) => r && Number(r.date.slice(0, 4)) === year);
  return receipts.length === 1 ? receipts[0] : undefined;
}
