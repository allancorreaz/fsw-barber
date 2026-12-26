"use server";

import { redirect } from "next/navigation";
import { runAction, text } from "@/app/_lib/actions";
import {
  createUserSession,
  getCurrentUser,
  hashPassword,
  verifyPassword,
} from "@/app/_lib/auth";
import { isStrongPassword, PASSWORD_HINT } from "@/app/_lib/password";
import { CHANGE_MIN_HOURS, canChange } from "@/app/_lib/booking-rules";
import {
  cancelConsumerSubscription,
  startServiceCheckout,
} from "@/app/_lib/checkout";
import { db } from "@/app/_lib/prisma";

const PATH = "/account";

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  return user;
}

export async function cancelMySubscription(form: FormData) {
  const user = await requireUser();
  await runAction(PATH, async () => {
    const sub = await db.consumerSubscription.findFirst({
      where: { id: text(form, "subscriptionId", 60), userId: user.id },
    });
    if (!sub) throw new Error("Assinatura não encontrada.");
    await cancelConsumerSubscription(sub.id);
    return "Renovação cancelada. Você continua com acesso até o fim do período pago.";
  });
}

export async function cancelMyBooking(form: FormData) {
  const user = await requireUser();
  await runAction(PATH, async () => {
    const booking = await db.booking.findFirst({
      where: { id: text(form, "bookingId", 60), userId: user.id },
    });
    if (!booking) throw new Error("Agendamento não encontrado.");
    if (!["REQUESTED", "CONFIRMED"].includes(booking.status))
      throw new Error("Este agendamento não pode mais ser cancelado.");
    if (!canChange(booking.date, new Date())) {
      throw new Error(
        `Cancelamentos online só até ${CHANGE_MIN_HOURS} horas antes. Fale com a barbearia.`,
      );
    }
    await db.booking.update({
      where: { id: booking.id },
      data: { status: "CANCELLED" },
    });
    return "Agendamento cancelado.";
  });
}

export async function payMyBooking(form: FormData) {
  const user = await requireUser();
  await runAction(PATH, async () => ({
    redirectTo: await startServiceCheckout(
      user.id,
      text(form, "bookingId", 60),
      text(form, "document", 20),
    ),
  }));
}

export async function reviewBooking(form: FormData) {
  const user = await requireUser();
  await runAction(PATH, async () => {
    const booking = await db.booking.findFirst({
      where: {
        id: text(form, "bookingId", 60),
        userId: user.id,
        status: "COMPLETED",
      },
      include: { review: true },
    });
    if (!booking)
      throw new Error("Só é possível avaliar atendimentos concluídos.");
    if (booking.review) throw new Error("Você já avaliou este atendimento.");
    const rating = Number(text(form, "rating", 1));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      throw new Error("Escolha de 1 a 5 estrelas.");
    await db.review.create({
      data: {
        bookingId: booking.id,
        userId: user.id,
        barbershopId: booking.barbershopId,
        rating,
        comment: text(form, "comment", 500) || null,
      },
    });
    return "Obrigado pela avaliação!";
  });
}

export async function changePassword(form: FormData) {
  const user = await requireUser();
  await runAction(PATH, async () => {
    const current = String(form.get("current") ?? "");
    const next = String(form.get("password") ?? "");
    const stored = await db.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (
      !stored?.passwordHash ||
      current.length > 128 ||
      !(await verifyPassword(current, stored.passwordHash))
    )
      throw new Error("A senha atual não confere.");
    if (!isStrongPassword(next)) throw new Error(PASSWORD_HINT);
    await db.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(next) },
    });
    // Derruba todas as sessões e abre uma nova só neste aparelho.
    await db.session.deleteMany({ where: { userId: user.id } });
    await createUserSession(user.id);
    return "Senha alterada. Os outros aparelhos foram desconectados.";
  });
}

/** Resposta do cliente a uma vaga oferecida pela barbearia. */
export async function answerOffer(form: FormData) {
  const user = await requireUser();
  await runAction(PATH, async () => {
    const accept = text(form, "answer", 3) === "yes";
    const result = await db.booking.updateMany({
      where: {
        id: text(form, "bookingId", 60),
        userId: user.id,
        status: "REQUESTED",
        offeredAt: { not: null },
        date: { gt: new Date() },
      },
      data: {
        status: accept ? "CONFIRMED" : "CANCELLED",
        offeredAt: null,
      },
    });
    if (!result.count) throw new Error("Essa oferta não está mais disponível.");
    return accept
      ? "Confirmado. Até lá!"
      : "Tudo bem, o horário foi liberado para outra pessoa.";
  });
}
