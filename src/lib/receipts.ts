import type { Currency, Transaction } from "./types";

export type ReceiptDetails = {
  title: string;
  development: number;
  packagePrice: number;
  hosting: number | null;
  domain: number | null;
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

export function groupedAmounts(
  transactions: { currency: Currency; amount: number }[],
) {
  const sums = new Map<Currency, number>();
  for (const { currency, amount } of transactions)
    sums.set(currency, (sums.get(currency) ?? 0) + Math.round(amount * 100));
  return [...sums].map(([currency, cents]) => ({
    currency,
    amount: cents / 100,
  }));
}

export function clientReceipts(transactions: Transaction[], clientId: string) {
  return transactions.filter(
    (t) => t.kind === "income" && t.client_id === clientId,
  );
}
