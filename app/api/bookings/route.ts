import {
  ACTIVE_BOOKING_MESSAGE,
  OPEN_BOOKING_TOLERANCE_MS,
  slotsFromWindows,
} from "@/app/_lib/booking-rules";
import { localDateKey } from "@/app/_lib/format";
import { readJson } from "@/app/_lib/body";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/app/_lib/prisma";
import { getCurrentUser } from "@/app/_lib/auth";
import {
  computePlatformState,
  findUsableConsumerSubscription,
  planCoverage,
} from "@/app/_lib/billing";

type BookingPayload = {
  serviceId?: unknown;
  professionalId?: unknown;
  dateTime?: unknown;
};
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
const TZ = "America/Sao_Paulo";
const ACTIVE_BOOKING_STATUSES = [
  "REQUESTED",
  "CONFIRMED",
  "IN_PROGRESS",
] as const;

function localDateRange(date: string) {
  const start = new Date(`${date}T00:00:00.000-03:00`);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}
function isValidDate(date: string) {
  if (!datePattern.test(date)) return false;
  const [year, month, day] = date.split("-").map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}
function formatTime(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
const openBookingsOf = (userId: string, barbershopId: string) => ({
  userId,
  barbershopId,
  status: { in: [...ACTIVE_BOOKING_STATUSES] },
  date: { gt: new Date(Date.now() - OPEN_BOOKING_TOLERANCE_MS) },
});
function overlaps(start: Date, end: Date, otherStart: Date, otherEnd: Date) {
  return start < otherEnd && end > otherStart;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json(
      { error: "Entre na sua conta para consultar os horários." },
      { status: 401 },
    );
  const url = new URL(request.url);
  const serviceId = (url.searchParams.get("serviceId") ?? "").replaceAll(
    "\u0000",
    "",
  );
  const date = url.searchParams.get("date") ?? "";
  if (!serviceId || (date && !isValidDate(date)))
    return NextResponse.json(
      { error: "Informe um serviço e uma data válidos." },
      { status: 400 },
    );

  try {
    const service = await db.barbershopService.findFirst({
      where: { id: serviceId, active: true },
      select: { id: true, barbershopId: true, durationMinutes: true },
    });
    if (!service)
      return NextResponse.json(
        { error: "O serviço selecionado não está disponível." },
        { status: 404 },
      );
    const subscription = await findUsableConsumerSubscription(
      user.id,
      service.barbershopId,
    );
    if (!subscription)
      return NextResponse.json(
        {
          error:
            "Assine um plano desta barbearia para ver os horários e agendar.",
        },
        { status: 403 },
      );

    const offersService = {
      barbershopId: service.barbershopId,
      active: true,
      services: { some: { serviceId } },
    };
    // Sem data: devolve só os dias que o barbeiro já abriu.
    if (!date) {
      const [open, activeBookings, passes] = await Promise.all([
        db.agendaRelease.findMany({
          where: {
            day: { gte: localDateKey() },
            professional: offersService,
          },
          select: { day: true },
          distinct: ["day"],
          orderBy: { day: "asc" },
          take: 90,
        }),
        db.booking.count({
          where: openBookingsOf(user.id, service.barbershopId),
        }),
        db.extraBookingPass.count({
          where: {
            userId: user.id,
            barbershopId: service.barbershopId,
            usedAt: null,
          },
        }),
      ]);
      return NextResponse.json(
        {
          days: open.map((item) => item.day),
          blocked:
            activeBookings > 0 && passes === 0 ? ACTIVE_BOOKING_MESSAGE : null,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const { start, end } = localDateRange(date);
    const professionals = await db.professional.findMany({
      where: offersService,
      include: {
        releases: { where: { day: date } },
        timeOff: { where: { startsAt: { lt: end }, endsAt: { gt: start } } },
        bookings: {
          where: {
            date: { gte: start, lt: end },
            status: { in: [...ACTIVE_BOOKING_STATUSES] },
          },
          include: { service: { select: { durationMinutes: true } } },
        },
      },
      orderBy: { name: "asc" },
    });

    const now = new Date();
    const result = professionals.map((professional) => {
      const availableSlots = slotsFromWindows(
        professional.releases,
        service.durationMinutes,
      ).filter((slot) => {
        const slotStart = new Date(`${date}T${slot}:00-03:00`);
        const slotEnd = new Date(
          slotStart.getTime() + service.durationMinutes * 60_000,
        );
        if (slotStart <= now) return false;
        if (
          professional.timeOff.some((period) =>
            overlaps(slotStart, slotEnd, period.startsAt, period.endsAt),
          )
        )
          return false;
        return !professional.bookings.some((booking) => {
          const bookingEnd = new Date(
            booking.date.getTime() +
              (booking.durationMinutes ?? booking.service.durationMinutes) *
                60_000,
          );
          return overlaps(slotStart, slotEnd, booking.date, bookingEnd);
        });
      });
      return {
        id: professional.id,
        name: professional.name,
        availableSlots,
      };
    });
    return NextResponse.json(
      { professionals: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Booking availability lookup failed:", error);
    return NextResponse.json(
      { error: "Não foi possível consultar os horários." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json(
      { error: "Entre na sua conta para solicitar um agendamento." },
      { status: 401 },
    );
  let payload: BookingPayload;
  try {
    payload = (await readJson(request)) as BookingPayload;
  } catch {
    return NextResponse.json(
      { error: "Corpo da solicitação inválido." },
      { status: 400 },
    );
  }

  const serviceId =
    typeof payload.serviceId === "string" ? payload.serviceId : "";
  const professionalId =
    typeof payload.professionalId === "string" ? payload.professionalId : "";
  const dateTime = typeof payload.dateTime === "string" ? payload.dateTime : "";
  if (!serviceId || !professionalId)
    return NextResponse.json(
      { error: "Selecione um serviço e profissional válidos." },
      { status: 400 },
    );
  if (!dateTimePattern.test(dateTime) || !isValidDate(dateTime.slice(0, 10))) {
    return NextResponse.json(
      { error: "Selecione uma data e horário válidos." },
      { status: 400 },
    );
  }
  const bookingDate = new Date(`${dateTime}:00-03:00`);
  if (Number.isNaN(bookingDate.getTime()) || bookingDate <= new Date())
    return NextResponse.json(
      { error: "Escolha uma data e horário futuros." },
      { status: 400 },
    );

  try {
    const booking = await db.$transaction(
      async (transaction) => {
        const service = await transaction.barbershopService.findFirst({
          where: { id: serviceId, active: true },
          select: {
            id: true,
            barbershopId: true,
            price: true,
            durationMinutes: true,
          },
        });
        if (!service) return { error: "SERVICE_NOT_FOUND" as const };

        const saas = await transaction.saasSubscription.findUnique({
          where: { barbershopId: service.barbershopId },
          select: { status: true, currentPeriodEnd: true },
        });
        if (saas && computePlatformState(saas) === "suspended")
          return { error: "BARBERSHOP_UNAVAILABLE" as const };

        // Regra do negócio: só agenda quem tem plano ativo nesta barbearia.
        const subscription = await findUsableConsumerSubscription(
          user.id,
          service.barbershopId,
          transaction,
        );
        if (!subscription) return { error: "SUBSCRIPTION_REQUIRED" as const };
        const coverage = await planCoverage(
          transaction,
          subscription,
          serviceId,
        );

        const professional = await transaction.professional.findFirst({
          where: {
            id: professionalId,
            barbershopId: service.barbershopId,
            active: true,
            services: { some: { serviceId } },
          },
          select: { id: true },
        });
        if (!professional)
          return { error: "PROFESSIONAL_NOT_AVAILABLE" as const };

        const releases = await transaction.agendaRelease.findMany({
          where: { professionalId, day: dateTime.slice(0, 10) },
        });
        const released = slotsFromWindows(
          releases,
          service.durationMinutes,
        ).includes(formatTime(bookingDate));
        if (!released) return { error: "NOT_RELEASED" as const };

        const bookingEnd = new Date(
          bookingDate.getTime() + service.durationMinutes * 60_000,
        );
        const timeOff = await transaction.professionalTimeOff.findFirst({
          where: {
            professionalId,
            startsAt: { lt: bookingEnd },
            endsAt: { gt: bookingDate },
          },
          select: { id: true },
        });
        if (timeOff) return { error: "TIME_OFF" as const };

        const sameDayBookings = await transaction.booking.findMany({
          where: {
            professionalId,
            date: {
              gte: new Date(bookingDate.getTime() - 8 * 60 * 60_000),
              lt: bookingEnd,
            },
            status: { in: [...ACTIVE_BOOKING_STATUSES] },
          },
          select: {
            id: true,
            date: true,
            durationMinutes: true,
            service: { select: { durationMinutes: true } },
          },
        });
        const conflict = sameDayBookings.some((existing) => {
          const existingEnd = new Date(
            existing.date.getTime() +
              (existing.durationMinutes ?? existing.service.durationMinutes) *
                60_000,
          );
          return overlaps(bookingDate, bookingEnd, existing.date, existingEnd);
        });
        if (conflict) return { error: "SLOT_TAKEN" as const };

        // Um agendamento em aberto por cliente; outro só com a liberação do dono.
        const activeBookings = await transaction.booking.count({
          where: openBookingsOf(user.id, service.barbershopId),
        });
        if (activeBookings > 0) {
          const pass = await transaction.extraBookingPass.findFirst({
            where: {
              userId: user.id,
              barbershopId: service.barbershopId,
              usedAt: null,
            },
          });
          if (!pass) return { error: "ACTIVE_BOOKING" as const };
          await transaction.extraBookingPass.update({
            where: { id: pass.id },
            data: { usedAt: new Date() },
          });
        }

        const created = await transaction.booking.create({
          data: {
            userId: user.id,
            serviceId,
            professionalId,
            date: bookingDate,
            barbershopId: service.barbershopId,
            consumerSubscriptionId: subscription.id,
            coveredByPlan: coverage.covered,
            status: "REQUESTED",
            priceAtBooking: service.price,
            durationMinutes: service.durationMinutes,
          },
          select: {
            id: true,
            date: true,
            coveredByPlan: true,
            priceAtBooking: true,
          },
        });
        return { booking: created };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if ("error" in booking) {
      const errors: Record<string, readonly [number, string]> = {
        SERVICE_NOT_FOUND: [404, "Serviço não encontrado ou inativo."],
        PROFESSIONAL_NOT_AVAILABLE: [
          400,
          "Esse profissional não realiza o serviço selecionado.",
        ],
        NOT_RELEASED: [400, "Esse horário não foi liberado pelo barbeiro."],
        ACTIVE_BOOKING: [409, ACTIVE_BOOKING_MESSAGE],
        TIME_OFF: [409, "O profissional não está disponível nesse período."],
        SLOT_TAKEN: [409, "Esse horário já foi ocupado. Escolha outro."],
        SUBSCRIPTION_REQUIRED: [
          403,
          "Assine um plano desta barbearia para agendar.",
        ],
        BARBERSHOP_UNAVAILABLE: [
          409,
          "Esta barbearia está temporariamente indisponível para agendamentos.",
        ],
      };
      const errorCode = booking.error;
      if (!errorCode || !Object.hasOwn(errors, errorCode))
        return NextResponse.json(
          {
            error: "Não foi possível validar a disponibilidade do agendamento.",
          },
          { status: 500 },
        );
      const [status, message] = errors[errorCode];
      return NextResponse.json({ error: message }, { status });
    }
    const created = booking.booking;
    const amountDue = created.coveredByPlan
      ? 0
      : Number(created.priceAtBooking ?? 0);
    return NextResponse.json(
      {
        message: created.coveredByPlan
          ? "Agendamento solicitado! Este serviço está incluso no seu plano."
          : `Agendamento solicitado! Este serviço não está coberto pelo seu plano e custa ${amountDue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}, pago à parte.`,
        bookingId: created.id,
        amountDue,
      },
      { status: 201 },
    );
  } catch (error) {
    if ((error as { code?: string }).code === "P2034") {
      return NextResponse.json(
        {
          error:
            "Houve uma disputa por esse horário. Atualize a disponibilidade e tente novamente.",
        },
        { status: 409 },
      );
    }
    console.error("Booking creation failed:", error);
    return NextResponse.json(
      {
        error:
          "Não foi possível concluir o agendamento. Tente novamente mais tarde.",
      },
      { status: 500 },
    );
  }
}
