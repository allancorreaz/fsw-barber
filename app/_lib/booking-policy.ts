/** Regras de agendamento que precisam consultar o banco. */
import type { Prisma } from "@prisma/client";
import { db } from "@/app/_lib/prisma";

type Tx = Prisma.TransactionClient | typeof db;

/** Pedido sem confirmação dentro do prazo da barbearia é cancelado e devolve o horário. */
export async function expireStaleRequests(barbershopId: string, tx: Tx = db) {
  const shop = await tx.barbershop.findUnique({
    where: { id: barbershopId },
    select: { requestExpiryHours: true },
  });
  if (!shop?.requestExpiryHours) return;
  await tx.booking.updateMany({
    where: {
      barbershopId,
      status: "REQUESTED",
      updatedAt: {
        lt: new Date(Date.now() - shop.requestExpiryHours * 3600_000),
      },
      // Quem já pagou não perde o horário.
      payments: { none: { status: "CONFIRMED" } },
    },
    data: {
      status: "CANCELLED",
      internalNotes: "Cancelado automaticamente: sem confirmação no prazo.",
    },
  });
}

/** Cliente atingiu o limite de faltas desde o último perdão do proprietário? */
export async function blockedByNoShow(
  userId: string,
  barbershopId: string,
  limit: number,
  tx: Tx = db,
) {
  if (limit <= 0) return false;
  const reset = await tx.noShowReset.findFirst({
    where: { userId, barbershopId },
    orderBy: { createdAt: "desc" },
  });
  const missed = await tx.booking.count({
    where: {
      userId,
      barbershopId,
      status: "NO_SHOW",
      ...(reset ? { date: { gt: reset.createdAt } } : {}),
    },
  });
  return missed >= limit;
}
