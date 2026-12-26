import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { CalendarEvent } from "@/app/_lib/ics";
import { db } from "@/app/_lib/prisma";

export const newCalendarToken = () => randomBytes(24).toString("base64url");

/** Agendamentos dos últimos 30 dias em diante, no formato do calendário. */
export async function calendarEvents(
  where: Prisma.BookingWhereInput,
  forStaff: boolean,
): Promise<CalendarEvent[]> {
  const bookings = await db.booking.findMany({
    where: {
      ...where,
      date: { gte: new Date(Date.now() - 30 * 86_400_000) },
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
    },
    include: {
      user: { select: { name: true } },
      service: { select: { name: true, durationMinutes: true } },
      professional: { select: { name: true } },
      barbershop: { select: { name: true, address: true } },
    },
    orderBy: { date: "asc" },
    take: 500,
  });
  return bookings.map((b) => ({
    id: b.id,
    start: b.date,
    minutes: b.durationMinutes ?? b.service.durationMinutes,
    title: forStaff
      ? `${b.service.name} · ${b.user.name}`
      : `${b.service.name} · ${b.barbershop.name}`,
    location: `${b.barbershop.name}, ${b.barbershop.address}`,
    description: [
      b.professional ? `Com ${b.professional.name}` : "",
      b.status === "REQUESTED" ? "Aguardando confirmação" : "",
    ]
      .filter(Boolean)
      .join(". "),
  }));
}
