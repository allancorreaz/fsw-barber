"use server";

import { requirePlatformAdmin } from "@/app/_lib/access";
import { runAction, text } from "@/app/_lib/actions";
import { addMonths, ensureSaasSubscription } from "@/app/_lib/billing";
import { db } from "@/app/_lib/prisma";

/** Libera meses de uso manualmente (ex.: cliente pagou por fora, ou cortesia de lançamento). */
export async function grantMonths(form: FormData) {
  await requirePlatformAdmin();
  await runAction("/admin", async () => {
    const barbershopId = text(form, "barbershopId", 60);
    const months = Number(text(form, "months", 2));
    if (!Number.isInteger(months) || months < 1 || months > 24)
      throw new Error("Informe de 1 a 24 meses.");
    const sub = await ensureSaasSubscription(barbershopId);
    const now = new Date();
    const base =
      sub.currentPeriodEnd && sub.currentPeriodEnd > now
        ? sub.currentPeriodEnd
        : now;
    await db.$transaction([
      db.saasSubscription.update({
        where: { id: sub.id },
        data: {
          status: "ACTIVE",
          currentPeriodStart: now,
          currentPeriodEnd: addMonths(base, months),
        },
      }),
      ...(form.get("paid") === "on"
        ? [
            db.billingPayment.create({
              data: {
                purpose: "SAAS_SUBSCRIPTION",
                status: "CONFIRMED",
                amount: Number(sub.amount) * months,
                method: "manual",
                gateway: "manual",
                description: `Mensalidade registrada manualmente (${months} ${months === 1 ? "mês" : "meses"})`,
                saasSubscriptionId: sub.id,
                barbershopId,
                paidAt: now,
              },
            }),
          ]
        : []),
    ]);
    return `Liberado por ${months} ${months === 1 ? "mês" : "meses"}.`;
  });
}

export async function suspendNow(form: FormData) {
  await requirePlatformAdmin();
  await runAction("/admin", async () => {
    const sub = await ensureSaasSubscription(text(form, "barbershopId", 60));
    await db.saasSubscription.update({
      where: { id: sub.id },
      data: { status: "SUSPENDED" },
    });
    return "Barbearia suspensa.";
  });
}

export async function savePlan(form: FormData) {
  await requirePlatformAdmin();
  await runAction("/admin", async () => {
    const id = text(form, "planId", 60);
    const name = text(form, "name", 40).trim();
    const price = Number(text(form, "price", 12).replace(",", "."));
    const max = text(form, "maxProfessionals", 4);
    const maxProfessionals = max ? Number(max) : null;
    if (!name) throw new Error("Informe o nome do plano.");
    if (!Number.isFinite(price) || price < 5 || price > 10000)
      throw new Error("Informe um preço entre R$ 5 e R$ 10.000.");
    if (
      maxProfessionals !== null &&
      (!Number.isInteger(maxProfessionals) || maxProfessionals < 1)
    )
      throw new Error("Limite de profissionais inválido.");
    if (
      await db.saasPlan.findFirst({
        where: { name, ...(id && { id: { not: id } }) },
      })
    )
      throw new Error("Já existe um plano com esse nome.");
    const data = {
      name,
      description: text(form, "description", 120).trim() || null,
      price,
      maxProfessionals,
      active: form.get("active") === "on",
    };
    if (!id) {
      await db.saasPlan.create({
        data: { ...data, cycle: "MONTHLY", features: { all: true } },
      });
      return "Plano criado.";
    }
    await db.$transaction([
      db.saasPlan.update({ where: { id }, data }),
      // Novo preço vale para quem ainda está no teste; quem já paga mantém o valor.
      db.saasSubscription.updateMany({
        where: { planId: id, status: "PENDING", gatewaySubscriptionId: null },
        data: { amount: price },
      }),
    ]);
    return "Plano salvo.";
  });
}

export async function setShopPlan(form: FormData) {
  await requirePlatformAdmin();
  await runAction("/admin", async () => {
    const sub = await ensureSaasSubscription(text(form, "barbershopId", 60));
    const plan = await db.saasPlan.findUnique({
      where: { id: text(form, "planId", 60) },
    });
    if (!plan) throw new Error("Plano não encontrado.");
    if (sub.gatewaySubscriptionId && sub.gateway !== "manual")
      throw new Error(
        "Há uma assinatura no cartão. Cancele-a no provedor antes de trocar o plano.",
      );
    await db.saasSubscription.update({
      where: { id: sub.id },
      data: { planId: plan.id, amount: plan.price },
    });
    return `Plano alterado para ${plan.name}.`;
  });
}
