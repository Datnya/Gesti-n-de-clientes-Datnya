import type { Transaction, Currency } from "./types";

export const pendingCategory = "Pendiente a cobrar";
const prefix = "DM:receivable:1:";

export type ReceivableDetails = {
  type: "loan" | "client";
  debtor: string;
  concept: string;
  payments?: ReceivablePayment[];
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
      return details && Number(item.amount) > 0 ? [{ item, details }] : [];
    })
    .sort((a, b) => a.item.occurred_on.localeCompare(b.item.occurred_on));
}

export type ReceivablePayment = {
  id: string;
  date: string;
  amount: number;
  currency: Currency;
  description: string;
  category: string;
  client_id: string | null;
};
export type ReceivableIncome = Transaction & { receivablePayment: string };

export function receivableIncome(
  transactions: Transaction[],
): ReceivableIncome[] {
  return transactions.flatMap((item) =>
    (readReceivable(item)?.payments ?? []).map((payment) => ({
      id: item.id + "-" + payment.id,
      owner_id: item.owner_id,
      client_id: payment.client_id,
      kind: "income" as const,
      category: payment.category,
      description: payment.description,
      amount: payment.amount,
      currency: payment.currency,
      occurred_on: payment.date,
      created_at: item.created_at,
      receivablePayment: item.id,
    })),
  );
}

export function collectAmount(
  item: Transaction,
  receivedOn: string,
  amount: number,
  paymentId: string,
) {
  const details = readReceivable(item);
  const remaining = Math.round(Number(item.amount) * 100),
    paid = Math.round(amount * 100);
  if (!details || !Number.isFinite(paid) || paid <= 0 || paid > remaining)
    return null;
  if (paid === remaining && !details.payments?.length)
    return settlement(details, receivedOn);
  const receipt = settlement(details, receivedOn);
  const payment = {
    id: paymentId,
    date: receivedOn,
    amount: paid / 100,
    currency: item.currency,
    description: receipt.description,
    category: receipt.category,
    client_id: item.client_id,
  };
  return {
    amount: (remaining - paid) / 100,
    description: encodeReceivable({
      ...details,
      payments: [...(details.payments ?? []), payment],
    }),
  };
}
