"use server";

import {
  FRONT_DESK,
  MANAGEMENT,
  OWNER_ONLY,
  assertBarbershopRole,
} from "@/app/_lib/access";
import { runAction, text } from "@/app/_lib/actions";
import { activateManualConsumerSubscription } from "@/app/_lib/billing";
import {
  cancelConsumerSubscription,
  syncConsumerSubscription,
} from "@/app/_lib/checkout";
import { db } from "@/app/_lib/prisma";

export async function addManualSubscriber(
  barbershopId: string,
  form: FormData,
) {
  await runAction(`/dashboard/${barbershopId}/subscribers`, async () => {
    await assertBarbershopRole(barbershopId, FRONT_DESK);
    const email = text(form, "email", 200).toLowerCase();
    const months = Number(text(form, "months", 2));
    if (!Number.isInteger(months) || months < 1 || months > 12)
      throw new Error("Escolha de 1 a 12 meses.");
    const user = await db.user.findUnique({
      where: { email },
      select: { id: true, name: true },
    });
    if (!user)
      throw new Error(
        "Nenhum cliente com esse e-mail. Peça para ele criar a conta na plataforma primeiro.",
      );
    await activateManualConsumerSubscription({
      barbershopId,
      userId: user.id,
      planId: text(form, "planId", 60),
      months,
      method: ["pix", "dinheiro", "cartao"].includes(text(form, "method", 12))
        ? text(form, "method", 12)
        : undefined,
    });
    return `Plano ativado para ${user.name}.`;
  });
}

export async function cancelSubscriber(barbershopId: string, form: FormData) {
  await runAction(`/dashboard/${barbershopId}/subscribers`, async () => {
    await assertBarbershopRole(barbershopId, MANAGEMENT);
    const sub = await db.consumerSubscription.findFirst({
      where: { id: text(form, "subscriptionId", 60), barbershopId },
    });
    if (!sub) throw new Error("Assinatura não encontrada.");
    await cancelConsumerSubscription(sub.id);
    return "Renovação cancelada. O cliente mantém o acesso até o fim do período já pago.";
  });
}

export async function refreshSubscriber(barbershopId: string, form: FormData) {
  await runAction(`/dashboard/${barbershopId}/subscribers`, async () => {
    await assertBarbershopRole(barbershopId, FRONT_DESK);
    const sub = await db.consumerSubscription.findFirst({
      where: { id: text(form, "subscriptionId", 60), barbershopId },
    });
    if (!sub) throw new Error("Assinatura não encontrada.");
    await syncConsumerSubscription(sub.id);
    return "Status atualizado com o provedor de pagamento.";
  });
}

/** Só o proprietário libera um agendamento a mais para um cliente (uso único). */
export async function toggleExtraBooking(barbershopId: string, form: FormData) {
  await runAction(`/dashboard/${barbershopId}/subscribers`, async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY);
    const userId = text(form, "userId", 60);
    const subscriber = await db.consumerSubscription.findFirst({
      where: { barbershopId, userId },
      select: { id: true },
    });
    if (!subscriber) throw new Error("Cliente não encontrado.");
    const removed = await db.extraBookingPass.deleteMany({
      where: { barbershopId, userId, usedAt: null },
    });
    if (removed.count) return "Liberação extra retirada.";
    await db.extraBookingPass.create({ data: { barbershopId, userId } });
    return "Liberado: o cliente pode marcar um atendimento a mais.";
  });
}

/** Só o proprietário perdoa as faltas e desbloqueia o cliente. */
export async function forgiveNoShows(barbershopId: string, form: FormData) {
  await runAction(`/dashboard/${barbershopId}/subscribers`, async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY);
    const userId = text(form, "userId", 60);
    const subscriber = await db.consumerSubscription.findFirst({
      where: { barbershopId, userId },
      select: { id: true },
    });
    if (!subscriber) throw new Error("Cliente não encontrado.");
    await db.noShowReset.create({ data: { barbershopId, userId } });
    return "Cliente desbloqueado.";
  });
}
