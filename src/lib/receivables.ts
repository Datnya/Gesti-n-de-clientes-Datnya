import type { Transaction } from "./types";

export const pendingCategory = "Pendiente a cobrar";
const prefix = "DM:receivable:1:";

export type ReceivableDetails = {
  type: "loan" | "client";
  debtor: string;
  concept: string;
};

export const encodeReceivable = (details: ReceivableDetails) =>
  prefix + JSON.stringify(details);

export function readReceivable(item: Transaction): ReceivableDetails | null {
  if (
    item.kind !== "income" ||
    item.category !== pendingCategory ||
    !item.description?.startsWith(prefix)
  )
    return null;
  try {
    const value = JSON.parse(item.description.slice(prefix.length));
    if (
      (value?.type === "loan" || value?.type === "client") &&
      typeof value.debtor === "string" &&
      value.debtor &&
      typeof value.concept === "string"
    )
      return value;
  } catch {
    // Plain descriptions can be used in ordinary movements.
  }
  return null;
}

export function settlement(details: ReceivableDetails, receivedOn: string) {
  const category =
    details.type === "loan" ? "Devolución de préstamo" : "Pago de cliente";
  return {
    category,
    description: [details.concept || category, details.debtor].join(" · "),
    occurred_on: receivedOn,
  };
}

export type PendingReceivable = {
  item: Transaction;
  details: ReceivableDetails;
};

export function listReceivables(
  transactions: Transaction[],
): PendingReceivable[] {
  return transactions
    .flatMap((item) => {
      const details = readReceivable(item);
      return details ? [{ item, details }] : [];
    })
    .sort((a, b) => a.item.occurred_on.localeCompare(b.item.occurred_on));
}
