import { readReceivable, receivableIncome } from "./receivables.ts";
import type { Transaction } from "./types";

export type ReceiptDetails = {
  title: string;
  development: number;
  packagePrice: number;
  hosting: number | null;
  domain: number | null;
  billed?: { hosting: number; domain: number };
};

const prefix = "DM:receipt:1:";

export const receiptDescription = (receipt: ReceiptDetails) =>
  prefix + JSON.stringify(receipt);

export function receiptDetails(description: string): ReceiptDetails | null {
  if (!description?.startsWith(prefix)) return null;
  try {
    const value = JSON.parse(description.slice(prefix.length));
    if (
      typeof value?.title === "string" &&
      [value.development, value.packagePrice].every(
        (amount) => Number.isFinite(amount) && amount >= 0,
      ) &&
      [value.hosting, value.domain].every(
        (amount) => amount === null || (Number.isFinite(amount) && amount >= 0),
      )
    ) {
      return value;
    }
  } catch {
    // Older movements can still be read as plain descriptions.
  }
  return null;
}

export const movementTitle = (description: string) =>
  receiptDetails(description)?.title ?? description;

export function netReceipt(receipt: ReceiptDetails) {
  if (!receipt.packagePrice)
    return { amount: receipt.development, pending: false };
  if (receipt.hosting === null || receipt.domain === null)
    return { amount: receipt.development, pending: true };
  return {
    amount:
      receipt.development +
      receipt.packagePrice -
      receipt.hosting -
      receipt.domain,
    pending: false,
  };
}

export type ChargeLine = {
  label: string;
  amount: number | null;
  derived?: boolean;
  grouped?: boolean;
};

export function packageLines(
  total: number,
  hosting: number | null,
  domain: number | null,
  derived: boolean,
): ChargeLine[] {
  const cents = (amount: number) => Math.round(amount * 100);
  if (total <= 0) return [];
  if (
    hosting == null ||
    domain == null ||
    cents(hosting) + cents(domain) > cents(total)
  )
    return [
      { label: "Soporte, hosting y dominio", amount: total, grouped: true },
    ];
  const support = (cents(total) - cents(hosting) - cents(domain)) / 100;
  return [
    { label: "Hosting", amount: hosting, derived },
    { label: "Dominio", amount: domain, derived },
    { label: "Soporte técnico", amount: support, derived },
  ].filter((line) => line.amount > 0);
}

export function clientReceipts(transactions: Transaction[], clientId: string) {
  return [...transactions, ...receivableIncome(transactions)].filter(
    (t) =>
      t.kind === "income" && t.client_id === clientId && !readReceivable(t),
  );
}
