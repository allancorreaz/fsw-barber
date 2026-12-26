"use server";

import type { BookingStatus } from "@prisma/client";
import { ALL_STAFF, FRONT_DESK, assertBarbershopRole } from "@/app/_lib/access";
import { runAction, text } from "@/app/_lib/actions";
import { consumeSupplies } from "@/app/_lib/inventory";
import {
  findUsableConsumerSubscription,
  planCoverage,
} from "@/app/_lib/billing";
import { blockedByNoShow, freeSlots } from "@/app/_lib/booking-policy";
import { OPEN_BOOKING_TOLERANCE_MS } from "@/app/_lib/booking-rules";
import { localDateKey } from "@/app/_lib/format";
import { sendReceipt } from "@/app/_lib/receipt";
import { db } from "@/app/_lib/prisma";

const TRANSITIONS: Record<
  string,
  { to: BookingStatus; from: BookingStatus[]; message: string }
> = {
  confirm: {
    to: "CONFIRMED",
    from: ["REQUESTED"],
    message: "Agendamento confirmado.",
  },
  start: {
    to: "IN_PROGRESS",
    from: ["REQUESTED", "CONFIRMED"],
    message: "Atendimento iniciado.",
  },
  complete: {
    to: "COMPLETED",
    from: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"],
    message: "Atendimento concluído.",
  },
  no_show: {
    to: "NO_SHOW",
    from: ["REQUESTED", "CONFIRMED"],
    message: "Marcado como não compareceu.",
  },
  cancel: {
    to: "CANCELLED",
    from: ["REQUESTED", "CONFIRMED"],
    message: "Agendamento cancelado.",
  },
};

/** Carrega o agendamento garantindo que pertence à barbearia e que o barbeiro só mexe nos seus. */
async function loadScopedBooking(barbershopId: string, bookingId: string) {
  const { user, membership } = await assertBarbershopRole(
    barbershopId,
    ALL_STAFF,
  );
  const booking = await db.booking.findFirst({
    where: { id: bookingId, barbershopId },
    include: {
      professional: { select: { userId: true } },
      service: { select: { name: true } },
      payments: true,
    },
  });
  if (!booking) throw new Error("Agendamento não encontrado.");
  const isFrontDesk = user.memberships.some(
    (item) => item.barbershopId === barbershopId && item.role !== "BARBER",
  );
  if (
    !isFrontDesk &&
    membership.role === "BARBER" &&
    booking.professional?.userId !== user.id
  ) {
    throw new Error("Você só pode alterar os seus próprios atendimentos.");
  }
  return booking;
}

export async function updateBookingStatus(
  barbershopId: string,
  returnTo: string,
  form: FormData,
) {
  await runAction(returnTo, async () => {
    const transition = TRANSITIONS[text(form, "transition", 20)];
    if (!transition) throw new Error("Ação inválida.");
    const booking = await loadScopedBooking(
      barbershopId,
      text(form, "bookingId", 60),
    );
    if (!transition.from.includes(booking.status))
      throw new Error(
        "Esse agendamento não pode mudar para esse status agora.",
      );
    const { user } = await assertBarbershopRole(barbershopId, ALL_STAFF);
    await db.$transaction(async (tx) => {
      // Filtrar pelo status atual impede que um duplo clique baixe o estoque duas vezes.
      const changed = await tx.booking.updateMany({
        where: { id: booking.id, status: { in: transition.from } },
        data: { status: transition.to },
      });
      if (changed.count === 0)
        throw new Error("Esse agendamento já foi atualizado.");
      if (transition.to === "COMPLETED")
        await consumeSupplies(tx, booking, user.id);
    });
    if (transition.to === "COMPLETED") {
      const shop = await db.barbershop.findUnique({
        where: { id: barbershopId },
        select: { receiptEnabled: true, demoExpiresAt: true },
      });
      // Falha no e-mail não desfaz a conclusão do atendimento.
      if (shop?.receiptEnabled && !shop.demoExpiresAt)
        return sendReceipt(barbershopId, booking.id).then(
          () => `${transition.message} Comprovante enviado.`,
          (error: Error) =>
            `${transition.message} Comprovante não enviado: ${error.message}`,
        );
    }
    return transition.message;
  });
}

/** Registra que o serviço avulso foi pago no balcão (dinheiro, maquininha, Pix direto). */
export async function markServicePaid(
  barbershopId: string,
  returnTo: string,
  form: FormData,
) {
  await runAction(returnTo, async () => {
    const booking = await loadScopedBooking(
      barbershopId,
      text(form, "bookingId", 60),
    );
    if (booking.coveredByPlan)
      throw new Error("Este atendimento já está incluso no plano.");
    if (booking.payments.some((payment) => payment.status === "CONFIRMED"))
      throw new Error("Este atendimento já está pago.");
    const method = ["dinheiro", "cartao", "pix"].includes(
      text(form, "method", 20),
    )
      ? text(form, "method", 20)
      : "presencial";
    const pending = booking.payments.find(
      (payment) => payment.status === "PENDING",
    );
    const data = {
      status: "CONFIRMED" as const,
      method,
      gateway: "manual",
      paidAt: new Date(),
    };
    if (pending)
      await db.billingPayment.update({ where: { id: pending.id }, data });
    else
      await db.billingPayment.create({
        data: {
          ...data,
          purpose: "SERVICE",
          amount: booking.priceAtBooking ?? 0,
          description: booking.service.name,
          bookingId: booking.id,
          barbershopId,
          userId: booking.userId,
        },
      });
    return "Pagamento registrado.";
  });
}

export async function resendReceipt(
  barbershopId: string,
  returnTo: string,
  form: FormData,
) {
  await runAction(returnTo, async () => {
    const booking = await loadScopedBooking(
      barbershopId,
      text(form, "bookingId", 60),
    );
    await sendReceipt(barbershopId, booking.id);
    return "Comprovante enviado.";
  });
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const MAX_DAYS_PER_OPENING = 60;

/** O barbeiro abre a própria agenda; proprietário e gerente abrem a de qualquer um. */
async function agendaProfessional(barbershopId: string, id: string) {
  const { user } = await assertBarbershopRole(barbershopId, ALL_STAFF);
  const professional = await db.professional.findFirst({
    where: { id, barbershopId },
    include: { workingHours: { where: { active: true } } },
  });
  if (!professional) throw new Error("Profissional não encontrado.");
  const manages = user.memberships.some(
    (item) =>
      item.barbershopId === barbershopId &&
      (item.role === "OWNER" || item.role === "MANAGER"),
  );
  if (!manages && professional.userId !== user.id)
    throw new Error("Você só pode abrir ou fechar a sua própria agenda.");
  return professional;
}

export async function openAgenda(barbershopId: string, form: FormData) {
  await runAction(`/dashboard/${barbershopId}/agenda`, async () => {
    const professional = await agendaProfessional(
      barbershopId,
      text(form, "professionalId", 60),
    );
    const from = text(form, "from", 10);
    const to = text(form, "to", 10) || from;
    const start = text(form, "start", 5);
    const end = text(form, "end", 5);
    if (!DAY.test(from) || !DAY.test(to) || from < localDateKey() || to < from)
      throw new Error("Informe um período válido, de hoje em diante.");
    if ((start || end) && !(TIME.test(start) && TIME.test(end) && start < end))
      throw new Error("Informe o início e o fim, ou deixe os dois em branco.");

    const rows: Array<{
      professionalId: string;
      day: string;
      startTime: string;
      endTime: string;
    }> = [];
    const first = Date.parse(`${from}T12:00:00Z`);
    const last = Date.parse(`${to}T12:00:00Z`);
    if (Number.isNaN(first) || Number.isNaN(last))
      throw new Error("Data inválida.");
    if ((last - first) / 86_400_000 >= MAX_DAYS_PER_OPENING)
      throw new Error(`Abra no máximo ${MAX_DAYS_PER_OPENING} dias por vez.`);
    for (let at = first; at <= last; at += 86_400_000) {
      const date = new Date(at);
      const day = date.toISOString().slice(0, 10);
      const windows = start
        ? [{ startTime: start, endTime: end }]
        : professional.workingHours.filter(
            (hours) => hours.weekDay === date.getUTCDay(),
          );
      for (const { startTime, endTime } of windows)
        rows.push({
          professionalId: professional.id,
          day,
          startTime,
          endTime,
        });
    }
    if (rows.length === 0)
      throw new Error(
        "Não há jornada nesses dias. Informe o início e o fim do horário.",
      );
    await db.$transaction(
      rows.map((row) =>
        db.agendaRelease.upsert({
          where: {
            professionalId_day_startTime: {
              professionalId: row.professionalId,
              day: row.day,
              startTime: row.startTime,
            },
          },
          create: row,
          update: { endTime: row.endTime },
        }),
      ),
    );
    return "Agenda aberta. Os clientes já veem esses horários.";
  });
}

export async function closeAgenda(barbershopId: string, releaseId: string) {
  await runAction(`/dashboard/${barbershopId}/agenda`, async () => {
    const release = await db.agendaRelease.findFirst({
      where: { id: releaseId, professional: { barbershopId } },
    });
    if (!release) throw new Error("Horário não encontrado.");
    await agendaProfessional(barbershopId, release.professionalId);
    await db.agendaRelease.delete({ where: { id: release.id } });
    return "Horário fechado. Agendamentos já marcados continuam valendo.";
  });
}

export async function removeFromWaitlist(barbershopId: string, id: string) {
  await runAction(`/dashboard/${barbershopId}/agenda`, async () => {
    await assertBarbershopRole(barbershopId, FRONT_DESK);
    await db.waitlistEntry.deleteMany({ where: { id, barbershopId } });
    return "Removido da lista de espera.";
  });
}

/**
 * Coloca um cliente da lista de espera em um horário livre. O horário fica
 * reservado até ele responder em Minha conta se pode vir.
 */
export async function offerSlot(
  barbershopId: string,
  entryId: string,
  form: FormData,
) {
  await runAction(`/dashboard/${barbershopId}/agenda`, async () => {
    const { user } = await assertBarbershopRole(barbershopId, FRONT_DESK);
    const isOwner = user.memberships.some(
      (item) => item.barbershopId === barbershopId && item.role === "OWNER",
    );
    const [professionalId, time] = text(form, "slot", 80).split("|");
    await db.$transaction(
      async (tx) => {
        const entry = await tx.waitlistEntry.findFirst({
          where: { id: entryId, barbershopId },
        });
        if (!entry) throw new Error("Essa pessoa já saiu da lista.");
        const service = await tx.barbershopService.findFirst({
          where: { id: entry.serviceId, barbershopId, active: true },
        });
        if (!service) throw new Error("O serviço não está mais disponível.");
        const free = await freeSlots(service, entry.day, tx);
        if (
          !free.some(
            (slot) =>
              slot.professionalId === professionalId && slot.time === time,
          )
        )
          throw new Error("Esse horário não está mais livre.");

        const subscription = await findUsableConsumerSubscription(
          entry.userId,
          barbershopId,
          tx,
        );
        if (
          !subscription ||
          entry.day > localDateKey(subscription.currentPeriodEnd!)
        )
          throw new Error("O plano desse cliente não cobre essa data.");
        const shop = await tx.barbershop.findUniqueOrThrow({
          where: { id: barbershopId },
          select: { noShowLimit: true },
        });
        if (
          await blockedByNoShow(
            entry.userId,
            barbershopId,
            shop.noShowLimit,
            tx,
          )
        )
          throw new Error("Cliente bloqueado por faltas.");
        const open = await tx.booking.count({
          where: {
            userId: entry.userId,
            barbershopId,
            status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
            date: { gt: new Date(Date.now() - OPEN_BOOKING_TOLERANCE_MS) },
          },
        });
        // Segundo horário em aberto é decisão exclusiva do proprietário.
        if (open > 0 && !isOwner)
          throw new Error(
            "Esse cliente já tem um horário. Só o proprietário pode oferecer outro.",
          );

        const coverage = await planCoverage(tx, subscription, service.id);
        await tx.booking.create({
          data: {
            userId: entry.userId,
            barbershopId,
            serviceId: service.id,
            professionalId,
            date: new Date(`${entry.day}T${time}:00-03:00`),
            consumerSubscriptionId: subscription.id,
            coveredByPlan: coverage.covered,
            status: "REQUESTED",
            offeredAt: new Date(),
            priceAtBooking: service.price,
            durationMinutes: service.durationMinutes,
          },
        });
        await tx.waitlistEntry.delete({ where: { id: entry.id } });
      },
      { isolationLevel: "Serializable" },
    );
    return "Horário reservado. Avise o cliente para confirmar em Minha conta.";
  });
}
