/** Regras de agendamento que precisam consultar o banco. */
import type { Prisma } from "@prisma/client";
import { respectsNotice, slotsFromWindows } from "@/app/_lib/booking-rules";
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

/** Horários ainda livres em um dia, por profissional que faz o serviço. */
export async function freeSlots(
  service: { id: string; barbershopId: string; durationMinutes: number },
  day: string,
  tx: Tx = db,
) {
  const start = new Date(`${day}T00:00:00-03:00`);
  const end = new Date(start.getTime() + 24 * 3600_000);
  const professionals = await tx.professional.findMany({
    where: {
      barbershopId: service.barbershopId,
      active: true,
      services: { some: { serviceId: service.id } },
    },
    include: {
      releases: { where: { day } },
      timeOff: { where: { startsAt: { lt: end }, endsAt: { gt: start } } },
      bookings: {
        where: {
          date: { gte: start, lt: end },
          status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
        },
        include: { service: { select: { durationMinutes: true } } },
      },
    },
    orderBy: { name: "asc" },
  });
  const now = new Date();
  return professionals.flatMap((professional) =>
    slotsFromWindows(professional.releases, service.durationMinutes)
      .filter((time) => {
        const from = new Date(`${day}T${time}:00-03:00`);
        const to = new Date(from.getTime() + service.durationMinutes * 60_000);
        if (!respectsNotice(from, now, 0)) return false;
        if (
          professional.timeOff.some(
            (period) => from < period.endsAt && to > period.startsAt,
          )
        )
          return false;
        return !professional.bookings.some((booking) => {
          const until = new Date(
            booking.date.getTime() +
              (booking.durationMinutes ?? booking.service.durationMinutes) *
                60_000,
          );
          return from < until && to > booking.date;
        });
      })
      .map((time) => ({
        professionalId: professional.id,
        professionalName: professional.name,
        time,
      })),
  );
}
