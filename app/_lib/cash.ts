import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/app/_lib/prisma";

type Client = Prisma.TransactionClient | typeof db;
const cents = (value: unknown) => Math.round(Number(value ?? 0) * 100);

/** Tudo que entrou desde a abertura, por forma de pagamento, e o dinheiro esperado na gaveta. */
export async function cashSummary(
  session: {
    id: string;
    barbershopId: string;
    openedAt: Date;
    closedAt: Date | null;
    openingAmount: unknown;
  },
  client: Client = db,
) {
  const window = { gte: session.openedAt, lte: session.closedAt ?? new Date() };
  const [payments, sales, entries] = await Promise.all([
    client.billingPayment.groupBy({
      by: ["method"],
      where: {
        barbershopId: session.barbershopId,
        status: "CONFIRMED",
        purpose: { in: ["SERVICE", "CONSUMER_PLAN"] },
        paidAt: window,
      },
      _sum: { amount: true },
    }),
    client.sale.groupBy({
      by: ["method"],
      where: {
        barbershopId: session.barbershopId,
        cancelledAt: null,
        createdAt: window,
      },
      _sum: { total: true },
    }),
    client.cashEntry.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const byMethod = new Map<string, number>();
  const add = (method: string | null, value: unknown) =>
    byMethod.set(
      method ?? "outros",
      (byMethod.get(method ?? "outros") ?? 0) + cents(value),
    );
  for (const row of payments) add(row.method, row._sum.amount);
  for (const row of sales) add(row.method, row._sum.total);
  const sum = (type: string) =>
    entries
      .filter((entry) => entry.type === type)
      .reduce((total, entry) => total + cents(entry.amount), 0);
  const cash = byMethod.get("dinheiro") ?? 0;
  const inflow = sum("ENTRADA");
  const outflow = sum("SAIDA");
  return {
    entries,
    byMethod: [...byMethod].map(([method, value]) => ({
      method,
      total: value / 100,
    })),
    cash: cash / 100,
    inflow: inflow / 100,
    outflow: outflow / 100,
    expected: (cents(session.openingAmount) + cash + inflow - outflow) / 100,
  };
}
